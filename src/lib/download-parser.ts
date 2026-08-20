/**
 * 网盘分享文本解析
 *
 * 接收一段「乱七八糟」的复制文本（百度 / 迅雷 / 夸克 / 阿里 / 蓝奏 / 天翼 / 115 / 微云 /
 * MEGA / OneDrive / Google Drive 等），自动抽出每条下载的：
 *   - URL（已去除尾部中文标点）
 *   - provider（百度网盘 / 迅雷网盘 / …）
 *   - password（提取码 / 访问码 / pwd= 等多种命名）
 *
 * 一次粘贴可识别多条；支持「链接: …  提取码: xxxx」与「?pwd=xxxx」两种主流写法。
 *
 * 不做的事：
 *   - 不验证链接是否可用（仅做文本识别）
 *   - 不区分下载类型（GAME / DLC / MOD…），由调用方决定默认值
 */

export interface ParsedDownload {
  /** provider id，便于程序判断 */
  provider:
    | 'baidu'
    | 'xunlei'
    | 'aliyun'
    | 'quark'
    | 'lanzou'
    | 'cloud189'
    | '115'
    | 'weiyun'
    | 'mega'
    | 'onedrive'
    | 'gdrive'
    | 'magnet'
    | 'ed2k'
    | 'other';
  /** 中文展示名（写入 download.label 默认值） */
  providerLabel: string;
  /** 清洗后的 URL */
  url: string;
  /** 提取码 / 访问码；没有则为 null */
  password: string | null;
}

interface ProviderRule {
  id: ParsedDownload['provider'];
  label: string;
  /** 命中域名（包含子域名前缀的写法） */
  host: RegExp;
}

const PROVIDERS: ProviderRule[] = [
  { id: 'baidu', label: '百度网盘', host: /(?:^|\.)pan\.baidu\.com/i },
  { id: 'xunlei', label: '迅雷网盘', host: /(?:^|\.)pan\.xunlei\.com/i },
  { id: 'aliyun', label: '阿里云盘', host: /(?:^|\.)(?:aliyundrive|alipan)\.com/i },
  { id: 'quark', label: '夸克网盘', host: /(?:^|\.)pan\.quark\.cn/i },
  // 蓝奏云常用多个二级域名：lanzou(s|x|n|i|w|y|f|u|h|j|t|g|m|c|p)?
  { id: 'lanzou', label: '蓝奏云', host: /(?:^|\.)(?:lanzou[a-z]?|lanzn)\.com/i },
  { id: 'cloud189', label: '天翼云盘', host: /(?:^|\.)cloud\.189\.cn/i },
  { id: '115', label: '115 网盘', host: /(?:^|\.)115\.com|115cdn\.com|anxia\.com/i },
  { id: 'weiyun', label: '微云', host: /(?:^|\.)share\.weiyun\.com/i },
  { id: 'mega', label: 'MEGA', host: /(?:^|\.)mega\.(?:nz|io|co\.nz)/i },
  { id: 'onedrive', label: 'OneDrive', host: /(?:^|\.)(?:1drv\.ms|onedrive\.live\.com)/i },
  { id: 'gdrive', label: 'Google Drive', host: /(?:^|\.)drive\.google\.com/i },
];

/**
 * 提取码可能出现的写法（按优先级；越靠前越权威）。
 * 匹配组 1 即为密码本身。注意：
 *   - 蓝奏云提取码常常是字母数字 4-8 位
 *   - 百度多为 4 位
 *   - 阿里 / 迅雷的 ?pwd= 通常是 4-8 位
 */
const PWD_IN_URL = /[?&](?:pwd|password|access[_-]?code)=([0-9a-zA-Z]{2,16})/i;
const PWD_NEARBY_PATTERNS: RegExp[] = [
  /提\s*取\s*码[\s:：=]*([0-9a-zA-Z]{2,12})/,
  /访\s*问\s*码[\s:：=]*([0-9a-zA-Z]{2,12})/,
  /提\s*取\s*密\s*码[\s:：=]*([0-9a-zA-Z]{2,12})/,
  /密\s*码[\s:：=]*([0-9a-zA-Z]{2,12})/,
  /密\s*钥[\s:：=]*([0-9a-zA-Z]{2,12})/,
  /\bpwd[\s:：=]*([0-9a-zA-Z]{2,12})/i,
  // 蓝奏云常见尾缀 (xxxx) 单独成行
  /[(（]\s*([0-9a-zA-Z]{4,8})\s*[)）]\s*$/m,
];

// 全局 URL 抽取：到下一个空白 / 引号 / 括号 / 中文标点 / 反引号为止
const URL_REGEX = /https?:\/\/[^\s<>"'`，。、）)]+/g;

// 磁力链：magnet:?xt=urn:btih:<40 hex 或 32 base32>[&参数]。
// SHA-1 哈希 40 hex；v2 SHA-256 是 64 hex；部分老资源是 base32 32 字符。都报含。
const MAGNET_REGEX =
  /magnet:\?xt=urn:btih:(?:[A-Fa-f0-9]{40}|[A-Fa-f0-9]{64}|[A-Z2-7]{32})(?:[&][^\s<>"'`，。、）)]*)?/gi;

// ed2k 链接：ed2k://|file|<name>|<size>|<hash>|/  。名字中可能包含中文，但为避免
// 贪婪到后续文本，限定遇到空白 / 引号 / 中文标点则停止。
const ED2K_REGEX =
  /ed2k:\/\/\|file\|[^|\s<>"'`，。、）)]+\|\d+\|[A-Fa-f0-9]{32}\|[^\s<>"'`，。、）)]*/g;

/** 把 URL 末尾的多余标点 / 空格 去掉（剪掉常见复制噪音） */
function trimUrlTail(u: string): string {
  return u.replace(/[）)，。、；;！!?？\]>]+$/u, '').replace(/\s+$/, '');
}

/** 在 URL 后面 200 个字符的窗口里找提取码 */
function findPasswordNear(text: string, start: number, urlLen: number): string | null {
  // 先看 URL 末尾是否带 #pwd=xxxx 注释（迅雷常见 `?pwd=xxxx#`）
  const urlSlice = text.slice(start, start + urlLen);
  const inUrl = urlSlice.match(PWD_IN_URL);
  if (inUrl) return inUrl[1];

  const window = text.slice(start + urlLen, start + urlLen + 220);
  for (const re of PWD_NEARBY_PATTERNS) {
    const pm = window.match(re);
    if (pm) return pm[1];
  }
  // 兜底：URL 之前 80 字符也扫一遍（少数人写「提取码: xxxx 链接: …」）
  const before = text.slice(Math.max(0, start - 80), start);
  for (const re of PWD_NEARBY_PATTERNS) {
    const pm = before.match(re);
    if (pm) return pm[1];
  }
  return null;
}

function classifyProvider(url: string): ProviderRule | null {
  try {
    const host = new URL(url).hostname;
    return PROVIDERS.find((p) => p.host.test(host)) ?? null;
  } catch {
    return null;
  }
}

/** 从磁力链提取 dn 参数作为 label；没有则用 hash 前 8 位 */
function magnetLabel(url: string): string {
  // dn = display name；可能是 URL 编码过的
  const dn = /[?&]dn=([^&]+)/i.exec(url)?.[1];
  if (dn) {
    try {
      const decoded = decodeURIComponent(dn.replace(/\+/g, ' '));
      if (decoded.trim()) return `磁力 · ${decoded.slice(0, 80)}`;
    } catch {
      /* ignore */
    }
  }
  const hash = /urn:btih:([A-Fa-f0-9]{40}|[A-Fa-f0-9]{64}|[A-Z2-7]{32})/i.exec(url)?.[1];
  if (hash) return `磁力 · ${hash.slice(0, 8)}`;
  return '磁力链接';
}

/** 从 ed2k 链中提取文件名作为 label */
function ed2kLabel(url: string): string {
  // 格式：ed2k://|file|<name>|<size>|<hash>|/
  const m = /^ed2k:\/\/\|file\|([^|]+)\|/i.exec(url);
  if (m) return `eMule · ${decodeURIComponent(m[1]).slice(0, 80)}`;
  return 'eMule 链接';
}

/**
 * 解析一段网盘分享文本，返回所有识别到的下载条目。
 * 同一 URL 只保留一次（去重）。
 *
 * 识别顺序：磁力链 → ed2k → http/https 网盘分享。
 */
export function parseDownloadShare(text: string): ParsedDownload[] {
  if (!text || typeof text !== 'string') return [];

  const out: ParsedDownload[] = [];
  const seen = new Set<string>();

  // 1) 磁力链
  MAGNET_REGEX.lastIndex = 0;
  let mm: RegExpExecArray | null;
  while ((mm = MAGNET_REGEX.exec(text)) !== null) {
    const url = trimUrlTail(mm[0]);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({
      provider: 'magnet',
      providerLabel: magnetLabel(url),
      url,
      password: null,
    });
  }

  // 2) ed2k
  ED2K_REGEX.lastIndex = 0;
  let em: RegExpExecArray | null;
  while ((em = ED2K_REGEX.exec(text)) !== null) {
    const url = trimUrlTail(em[0]);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({
      provider: 'ed2k',
      providerLabel: ed2kLabel(url),
      url,
      password: null,
    });
  }

  // 3) http / https
  URL_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = URL_REGEX.exec(text)) !== null) {
    const raw = m[0];
    const url = trimUrlTail(raw);
    if (!url) continue;
    if (seen.has(url)) continue;
    seen.add(url);

    const provider = classifyProvider(url);
    const password = findPasswordNear(text, m.index, raw.length);

    if (provider) {
      out.push({
        provider: provider.id,
        providerLabel: provider.label,
        url,
        password,
      });
    } else {
      out.push({
        provider: 'other',
        providerLabel: '直链/其他',
        url,
        password,
      });
    }
  }

  return out;
}
