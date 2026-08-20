/**
 * 后台 Steam 元数据表单的字段编解码工具：
 *
 * 数据库里大量字段以 **HTML 字符串 / JSON 字符串** 落库（保留 Steam 原样数据），
 * 但管理员表单希望以**结构化输入框**展示，便于编辑与新增。
 *
 * 这里集中提供 parse/stringify，字段变化只动 UI 状态，提交前 / 加载后转换一次即可，
 * 不会改变数据库 schema。
 */

// ───────────────────────── screenshots ─────────────────────────

export interface ScreenshotRow {
  id?: number;
  path_thumbnail: string;
  path_full: string;
}

export function parseScreenshots(json: string | null | undefined): ScreenshotRow[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json);
    if (!Array.isArray(arr)) return [];
    return arr
      .map((x) => ({
        id: typeof x?.id === 'number' ? x.id : undefined,
        path_thumbnail: typeof x?.path_thumbnail === 'string' ? x.path_thumbnail : '',
        path_full: typeof x?.path_full === 'string' ? x.path_full : '',
      }))
      .filter((s) => s.path_thumbnail || s.path_full);
  } catch {
    return [];
  }
}

export function stringifyScreenshots(rows: ScreenshotRow[]): string | null {
  const cleaned = rows
    .map((s) => ({
      id: s.id,
      path_thumbnail: (s.path_thumbnail || s.path_full).trim(),
      path_full: (s.path_full || s.path_thumbnail).trim(),
    }))
    .filter((s) => s.path_thumbnail);
  if (cleaned.length === 0) return null;
  return JSON.stringify(
    cleaned.map((s, i) => ({
      id: s.id ?? i,
      path_thumbnail: s.path_thumbnail,
      path_full: s.path_full,
    })),
  );
}

// ───────────────────────── movies ─────────────────────────

export interface MovieRow {
  id?: number;
  name: string;
  thumbnail: string;
  /** 旧版直链：webm / mp4 各两档（480 / max）。2023 年前的游戏多见 */
  webm480: string;
  webmMax: string;
  mp4_480: string;
  mp4Max: string;
  /**
   * 新版流媒体清单（2024 年起 Steam 商店主推格式）。
   * 这些字段在很多新游戏里是「视频源的唯一形式」—— 老的 webm/mp4 直接缺失。
   * 必须把这些 URL 同样保留下来才能在前端播放。
   *   - dashAv1   : DASH + AV1 (.mpd)
   *   - dashH264  : DASH + H.264 (.mpd)
   *   - hlsH264   : HLS + H.264 (.m3u8)，Safari 原生支持，最通用
   */
  dashAv1: string;
  dashH264: string;
  hlsH264: string;
}

export function parseMovies(json: string | null | undefined): MovieRow[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json);
    if (!Array.isArray(arr)) return [];
    return arr.map((x) => ({
      id: typeof x?.id === 'number' ? x.id : undefined,
      name: typeof x?.name === 'string' ? x.name : '',
      thumbnail: typeof x?.thumbnail === 'string' ? x.thumbnail : '',
      webm480: typeof x?.webm?.['480'] === 'string' ? x.webm['480'] : '',
      webmMax: typeof x?.webm?.max === 'string' ? x.webm.max : '',
      mp4_480: typeof x?.mp4?.['480'] === 'string' ? x.mp4['480'] : '',
      mp4Max: typeof x?.mp4?.max === 'string' ? x.mp4.max : '',
      // 新版流媒体清单：兼容 snake_case（来自 Steam 原始数据）
      dashAv1: typeof x?.dash_av1 === 'string' ? x.dash_av1 : '',
      dashH264: typeof x?.dash_h264 === 'string' ? x.dash_h264 : '',
      hlsH264: typeof x?.hls_h264 === 'string' ? x.hls_h264 : '',
    }));
  } catch {
    return [];
  }
}

export function stringifyMovies(rows: MovieRow[]): string | null {
  const cleaned = rows.filter(
    (m) =>
      m.name.trim() ||
      m.thumbnail.trim() ||
      m.webm480 ||
      m.webmMax ||
      m.mp4_480 ||
      m.mp4Max ||
      m.dashAv1 ||
      m.dashH264 ||
      m.hlsH264,
  );
  if (cleaned.length === 0) return null;
  return JSON.stringify(
    cleaned.map((m, i) => ({
      id: m.id ?? i,
      name: m.name.trim(),
      thumbnail: m.thumbnail.trim(),
      webm: { '480': m.webm480.trim(), max: m.webmMax.trim() },
      mp4: { '480': m.mp4_480.trim(), max: m.mp4Max.trim() },
      // 用 snake_case 序列化，保持与 Steam 原始字段一致（前端读取时也按这个名字找）
      dash_av1: m.dashAv1.trim(),
      dash_h264: m.dashH264.trim(),
      hls_h264: m.hlsH264.trim(),
    })),
  );
}

// ───────────────────────── pc requirements ─────────────────────────

export type SpecKey =
  | 'os'
  | 'cpu'
  | 'memory'
  | 'gpu'
  | 'directx'
  | 'storage'
  | 'network'
  | 'sound'
  | 'addl';

export interface SpecRow {
  key: SpecKey;
  /** 中文标签（如「操作系统」「处理器」） */
  label: string;
  value: string;
}

/** 标准 9 槽：用于编辑器默认占位 + 标签解析 */
export const SPEC_SLOTS: Array<{ key: SpecKey; label: string; placeholder?: string }> = [
  { key: 'os', label: '操作系统', placeholder: 'Windows 10 64 位' },
  { key: 'cpu', label: '处理器', placeholder: 'Intel Core i5-9400F / AMD Ryzen 5' },
  { key: 'memory', label: '内存', placeholder: '8 GB RAM' },
  { key: 'gpu', label: '显卡', placeholder: 'NVIDIA GTX 1060 6GB / AMD RX 580' },
  { key: 'directx', label: 'DirectX', placeholder: '版本 11' },
  { key: 'storage', label: '存储空间', placeholder: '需要 30 GB 可用空间' },
  { key: 'network', label: '网络', placeholder: '宽带互联网连接' },
  { key: 'sound', label: '声卡', placeholder: '兼容 DirectX 9.0c' },
  { key: 'addl', label: '附加说明' },
];

function keyOf(label: string): SpecKey {
  const l = label.toLowerCase();
  if (/(操作系统|系统|os)/i.test(l)) return 'os';
  if (/(处理器|cpu)/i.test(l)) return 'cpu';
  if (/(内存|memory|ram)/i.test(l)) return 'memory';
  if (/(显卡|graphics|gpu|video card)/i.test(l)) return 'gpu';
  if (/directx/i.test(l)) return 'directx';
  if (/(存储|storage|hard drive|disk space)/i.test(l)) return 'storage';
  if (/(网络|network|internet|broadband)/i.test(l)) return 'network';
  if (/(声卡|sound|audio)/i.test(l)) return 'sound';
  return 'addl';
}

/** 解析 Steam 风格的 PC 需求 HTML 为 9 槽（缺失槽返回空 value） */
export function parsePcReq(html: string | null | undefined): SpecRow[] {
  const rows: SpecRow[] = SPEC_SLOTS.map((s) => ({ key: s.key, label: s.label, value: '' }));
  if (!html) return rows;

  let s = html.replace(/<strong>(?:最低|推荐|最低配置|推荐配置)[:：]?<\/strong>/gi, '');
  s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/li>/gi, '\n');
  const items: string[] = [];
  const liRe = /<li[^>]*>([\s\S]*?)(?=<li|$)/gi;
  let m: RegExpExecArray | null;
  while ((m = liRe.exec(s)) !== null) items.push(m[1]);
  const lines = (items.length > 0 ? items : s.split('\n')).map((x) =>
    x
      .replace(/<\/?[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
  );

  for (const line of lines) {
    if (!line) continue;
    const sp = line.split(/[:：]/);
    if (sp.length >= 2) {
      const label = sp.shift()!.trim();
      const value = sp.join(':').trim();
      if (!label || !value) continue;
      const k = keyOf(label);
      // 找到第一个空 value 的同 key 槽，写入；都满了则附加为 addl
      const slot = rows.find((r) => r.key === k && !r.value);
      if (slot) slot.value = value;
      else {
        const addl = rows.find((r) => r.key === 'addl' && !r.value);
        if (addl) addl.value = `${label}: ${value}`;
      }
    }
  }
  return rows;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 序列化为 Steam 风格 `<ul><li><strong>label:</strong> value</li>...</ul>` */
export function stringifyPcReq(rows: SpecRow[]): string | null {
  const filled = rows.filter((r) => r.value.trim());
  if (filled.length === 0) return null;
  const lis = filled
    .map(
      (r) =>
        `<li><strong>${escapeHtml(r.label.trim() || '配置')}:</strong> ${escapeHtml(r.value.trim())}</li>`,
    )
    .join('');
  return `<ul>${lis}</ul>`;
}

// ───────────────────────── supported languages ─────────────────────────

export interface LangRow {
  name: string;
  /** 是否完整音频支持 */
  fullAudio: boolean;
}

/**
 * 解析 Steam 的 supported_languages（HTML）。常见形态：
 * `简体中文<strong>*</strong>, 英语, 日语<br><strong>*</strong>带完整音频支持`
 */
export function parseSupportedLangs(html: string | null | undefined): LangRow[] {
  if (!html) return [];
  // 截取 <br> 前的语言列表（之后是「带完整音频支持」legend）
  let main = html.split(/<br\s*\/?>/i)[0] || '';
  // 把内联标签（除 <strong>*</strong>）当文本剥离
  // 先标记 fullAudio：每个 ", " 段里若含 <strong>*</strong> 则为 true
  const segments = main
    .replace(/&nbsp;/g, ' ')
    .split(/[,，]/)
    .map((x) => x.trim())
    .filter(Boolean);
  return segments
    .map((seg) => {
      const fullAudio = /<strong>\s*\*\s*<\/strong>/i.test(seg);
      const name = seg
        .replace(/<strong>\s*\*\s*<\/strong>/gi, '')
        .replace(/<\/?[^>]+>/g, '')
        .trim();
      return { name, fullAudio };
    })
    .filter((r) => r.name);
}

export function stringifySupportedLangs(rows: LangRow[]): string | null {
  const cleaned = rows.filter((r) => r.name.trim());
  if (cleaned.length === 0) return null;
  const list = cleaned
    .map((r) => (r.fullAudio ? `${escapeHtml(r.name)}<strong>*</strong>` : escapeHtml(r.name)))
    .join(', ');
  const hasAudio = cleaned.some((r) => r.fullAudio);
  return hasAudio ? `${list}<br><strong>*</strong>带完整音频支持` : list;
}

// ───────────────────────── tag-list (genres / categories) ─────────────────────────

/** 解析 `[{id, description}]` JSON 为 description 数组 */
export function parseTagList(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json) as Array<{ description?: string }>;
    if (!Array.isArray(arr)) return [];
    return arr.map((x) => x?.description ?? '').filter(Boolean);
  } catch {
    return [];
  }
}

export function stringifyTagList(items: string[]): string | null {
  const cleaned = items.map((s) => s.trim()).filter(Boolean);
  if (cleaned.length === 0) return null;
  return JSON.stringify(cleaned.map((d, i) => ({ id: String(i + 1), description: d })));
}
