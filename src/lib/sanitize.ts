/**
 * 富文本白名单清洗（用于 announcement / about / friendApplyNotice 等管理员录入字段）
 *
 * 设计目标：
 *  1. SSR / 客户端均可运行，**零外部依赖**——避免 isomorphic-dompurify → jsdom
 *     拖入 ESM/CJS 不兼容（如 html-encoding-sniffer 的传递依赖）导致 Next 构建失败。
 *  2. 严格白名单：
 *     - 标签：只保留排版/语义/链接相关；
 *     - 属性：仅保留 href/title/target/rel/class；
 *     - href 协议：http(s) / mailto / tel / 锚点 / 站内相对路径；
 *     - 危险容器（script/style/iframe/object/embed/form/input/noscript/template）
 *       连同内部内容一并丢弃；
 *  3. 非白名单标签：丢弃标签本身，保留其内部文本与子节点（与 DOMPurify 行为一致）。
 *
 * 注意：本实现基于 token 扫描，不构建完整 DOM。对于「管理员可信输入 + 双保险」
 *      场景已经足够；不要把它当成对抗对抗性 XSS 的最后防线。
 */

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'em',
  'u',
  's',
  'code',
  'pre',
  'h1',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'blockquote',
  'a',
  'span',
]);

/** 用于博客文章正文的扩展白名单（含图片、表格、媒体） */
const POST_ALLOWED_TAGS = new Set<string>([
  ...ALLOWED_TAGS,
  'h5',
  'h6',
  'img',
  'figure',
  'figcaption',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'hr',
  'div',
  'small',
  'mark',
  'sup',
  'sub',
  'video',
  'source',
]);

const VOID_TAGS = new Set(['br', 'img', 'hr', 'source']);

const POST_ALLOWED_ATTRS = new Set([
  'href',
  'title',
  'target',
  'rel',
  'class',
  'src',
  'alt',
  'width',
  'height',
  'data-src',
  'data-original',
  'colspan',
  'rowspan',
  // <video> / <source> 相关：controls/poster/type 渲染基础；autoplay/loop/muted/playsinline
  // 让 Steam 抓取的「关于本作」视频保留原始播放行为
  'controls',
  'poster',
  'type',
  'autoplay',
  'loop',
  'muted',
  'playsinline',
  'preload',
  'data-extracted',
]);

/** 这些标签连同内部内容一起丢弃 */
const FORBID_TAGS_WITH_CONTENT = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'textarea',
  'select',
  'button',
  'noscript',
  'template',
]);

const ALLOWED_ATTRS = new Set(['href', 'title', 'target', 'rel', 'class']);

/** href 协议白名单：http(s) / mailto / tel / 锚点 / 站内相对路径 */
const URI_REGEXP = /^(?:(?:https?|mailto|tel):|#|\/)/i;

function escapeAttr(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

interface SanitizeProfile {
  tags: Set<string>;
  attrs: Set<string>;
}

const RICH_PROFILE: SanitizeProfile = { tags: ALLOWED_TAGS, attrs: ALLOWED_ATTRS };
const POST_PROFILE: SanitizeProfile = { tags: POST_ALLOWED_TAGS, attrs: POST_ALLOWED_ATTRS };

/** 解析单个 attrs 字符串 → 安全输出片段（前导带空格） */
function parseAttrs(attrsStr: string, profile: SanitizeProfile): string {
  let out = '';
  // 形如：name | name=value | name="value" | name='value'
  const re = /([a-zA-Z_:][a-zA-Z0-9_.\-:]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrsStr))) {
    const name = m[1].toLowerCase();
    if (!profile.attrs.has(name)) continue;
    // 任何 on* 事件即便意外进白名单也直接拒绝（防御纵深）
    if (name.startsWith('on')) continue;

    const raw = (m[2] ?? m[3] ?? m[4] ?? '').trim();

    if (name === 'href' || name === 'src' || name === 'poster') {
      // 显式拒绝 javascript: / vbscript: 等；img/video 允许 data:image/*
      if (!URI_REGEXP.test(raw) && !/^data:image\//i.test(raw)) continue;
    }
    if (name === 'target') {
      if (!/^(_blank|_self|_parent|_top)$/i.test(raw)) continue;
    }
    if (name === 'width' || name === 'height' || name === 'colspan' || name === 'rowspan') {
      if (!/^\d{1,5}$/.test(raw)) continue;
    }

    out += ` ${name}="${escapeAttr(raw)}"`;
  }
  return out;
}

function sanitizeWith(html: string, profile: SanitizeProfile): string {
  if (!html) return '';

  let out = '';
  let i = 0;
  const n = html.length;

  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt < 0) {
      out += html.slice(i);
      break;
    }
    if (lt > i) out += html.slice(i, lt);

    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end < 0 ? n : end + 3;
      continue;
    }
    if (html[lt + 1] === '!' || html[lt + 1] === '?') {
      const end = html.indexOf('>', lt + 1);
      i = end < 0 ? n : end + 1;
      continue;
    }

    const gt = html.indexOf('>', lt + 1);
    if (gt < 0) {
      out += '&lt;' + html.slice(lt + 1).replace(/&/g, '&amp;');
      break;
    }

    const inner = html.slice(lt + 1, gt);
    const isEnd = inner.charAt(0) === '/';
    const head = isEnd ? inner.slice(1) : inner;
    const nameMatch = /^([a-zA-Z][a-zA-Z0-9-]*)/.exec(head.trim());
    if (!nameMatch) {
      out += '&lt;' + head.replace(/&/g, '&amp;') + '&gt;';
      i = gt + 1;
      continue;
    }

    const tag = nameMatch[1].toLowerCase();

    if (FORBID_TAGS_WITH_CONTENT.has(tag)) {
      if (isEnd) {
        i = gt + 1;
        continue;
      }
      const closeRe = new RegExp(`</\\s*${tag}\\s*>`, 'i');
      const rest = html.slice(gt + 1);
      const cm = rest.match(closeRe);
      if (!cm || cm.index === undefined) {
        i = n;
        break;
      }
      i = gt + 1 + cm.index + cm[0].length;
      continue;
    }

    if (!profile.tags.has(tag)) {
      i = gt + 1;
      continue;
    }

    if (isEnd) {
      out += `</${tag}>`;
      i = gt + 1;
      continue;
    }

    const attrsRaw = head
      .slice(nameMatch[1].length)
      .replace(/\/\s*$/, '')
      .trim();
    const attrsOut = parseAttrs(attrsRaw, profile);

    if (VOID_TAGS.has(tag)) {
      out += `<${tag}${attrsOut} />`;
    } else {
      out += `<${tag}${attrsOut}>`;
    }
    i = gt + 1;
  }

  return out;
}

/** 紧白名单：用于公告 / 简介等管理员录入字段 */
export function sanitizeRichHtml(html: string): string {
  return sanitizeWith(html, RICH_PROFILE);
}

/** 宽白名单：用于博客文章正文（GAME / PHOTO / PAGE） */
export function sanitizePostHtml(html: string): string {
  return sanitizeWith(html, POST_PROFILE);
}
