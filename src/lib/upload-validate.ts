type MimeChecker = (bytes: Uint8Array) => boolean;

const latin1 = new TextDecoder('latin1');
const utf8 = new TextDecoder('utf-8');

function text(bytes: Uint8Array, start: number, end: number): string {
  return latin1.decode(bytes.slice(start, end));
}

function isIsoBmffType(bytes: Uint8Array, brands: string[]): boolean {
  return bytes.length >= 12 && text(bytes, 4, 8) === 'ftyp' && brands.includes(text(bytes, 8, 12));
}

function isZipLike(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
      (bytes[2] === 0x05 && bytes[3] === 0x06) ||
      (bytes[2] === 0x07 && bytes[3] === 0x08))
  );
}

const IMAGE_SIGNATURES: Record<string, MimeChecker> = {
  'image/png': (bytes) =>
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a,
  'image/jpeg': (bytes) =>
    bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  'image/webp': (bytes) =>
    bytes.length >= 12 && text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 12) === 'WEBP',
  'image/gif': (bytes) => ['GIF87a', 'GIF89a'].includes(text(bytes, 0, 6)),
  'image/avif': (bytes) => isIsoBmffType(bytes, ['avif', 'avis']),
  'image/heic': (bytes) => isIsoBmffType(bytes, ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1']),
  'image/heif': (bytes) => isIsoBmffType(bytes, ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1']),
  'image/bmp': (bytes) => bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d,
  'image/tiff': (bytes) =>
    bytes.length >= 4 &&
    ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
      (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a)),
  'image/x-icon': (bytes) =>
    bytes.length >= 4 && bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1 && bytes[3] === 0,
  'image/vnd.microsoft.icon': (bytes) =>
    bytes.length >= 4 && bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1 && bytes[3] === 0,
};

const MEDIA_SIGNATURES: Record<string, MimeChecker> = {
  ...IMAGE_SIGNATURES,
  'application/pdf': (bytes) => text(bytes, 0, 5) === '%PDF-',
  'video/mp4': (bytes) => isIsoBmffType(bytes, ['isom', 'iso2', 'mp41', 'mp42', 'avc1', 'M4V ']),
  'video/quicktime': (bytes) =>
    isIsoBmffType(bytes, ['qt  ', 'mov ', 'isom', 'iso2', 'mp41', 'mp42', 'M4V ']),
  'video/webm': (bytes) =>
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3,
  'video/x-matroska': (bytes) =>
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3,
  'video/x-msvideo': (bytes) =>
    bytes.length >= 12 && text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 12) === 'AVI ',
  'audio/mpeg': (bytes) =>
    text(bytes, 0, 3) === 'ID3' ||
    (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0),
  'audio/wav': (bytes) =>
    bytes.length >= 12 && text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 12) === 'WAVE',
  'audio/ogg': (bytes) => text(bytes, 0, 4) === 'OggS',
  'audio/flac': (bytes) => text(bytes, 0, 4) === 'fLaC',
  'audio/mp4': (bytes) => isIsoBmffType(bytes, ['M4A ', 'mp42', 'isom', 'iso2']),
  'audio/x-m4a': (bytes) => isIsoBmffType(bytes, ['M4A ', 'mp42', 'isom', 'iso2']),
  'audio/aac': (bytes) =>
    text(bytes, 0, 3) === 'ID3' ||
    (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xf0) === 0xf0),
  'application/zip': isZipLike,
  'application/x-rar-compressed': (bytes) =>
    bytes.length >= 7 && text(bytes, 0, 6) === 'Rar!\u001a\u0007',
  'application/vnd.rar': (bytes) => bytes.length >= 7 && text(bytes, 0, 6) === 'Rar!\u001a\u0007',
  'application/x-7z-compressed': (bytes) =>
    bytes.length >= 6 &&
    [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c].every((byte, index) => bytes[index] === byte),
  'application/gzip': (bytes) =>
    bytes.length >= 3 && bytes[0] === 0x1f && bytes[1] === 0x8b && bytes[2] === 0x08,
  'application/x-tar': (bytes) => bytes.length >= 265 && text(bytes, 257, 262) === 'ustar',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': isZipLike,
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': isZipLike,
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': isZipLike,
};

function looksLikeSafeSvg(bytes: Uint8Array): boolean {
  const value = utf8.decode(bytes).trimStart();
  if (!value.startsWith('<svg') && !value.startsWith('<?xml')) return false;
  if (!/<svg[\s>]/i.test(value.slice(0, 1024))) return false;
  return ![
    /<script\b/i,
    /\bon\w+\s*=/i,
    /javascript\s*:/i,
    /data\s*:\s*text\/html/i,
    /<foreignObject\b/i,
    /<!ENTITY\b/i,
    /<!DOCTYPE\b/i,
    /<iframe\b/i,
    /<object\b/i,
    /<embed\b/i,
    /<link\b/i,
    /<style\b[\s\S]*@import/i,
  ].some((pattern) => pattern.test(value));
}

function sniffMime(bytes: Uint8Array): string | null {
  for (const [mime, checker] of Object.entries(MEDIA_SIGNATURES)) {
    try {
      if (checker(bytes)) return mime;
    } catch {
      // A malformed input must not break remaining signature checks.
    }
  }
  return null;
}

export function verifyUploadMime(opts: {
  bytes: Uint8Array;
  declaredMime: string;
  allowed: Set<string>;
  allowSvg?: boolean;
}): { ok: true; mime: string } | { ok: false; message: string } {
  const declared = opts.declaredMime || 'application/octet-stream';
  if (declared === 'image/svg+xml') {
    if (!opts.allowed.has(declared)) return { ok: false, message: `不支持的文件类型: ${declared}` };
    if (!opts.allowSvg) return { ok: false, message: '不支持 SVG 上传' };
    return looksLikeSafeSvg(opts.bytes)
      ? { ok: true, mime: declared }
      : { ok: false, message: 'SVG 内容不安全或格式不正确' };
  }

  if (opts.allowed.has(declared) && MEDIA_SIGNATURES[declared]?.(opts.bytes)) {
    return { ok: true, mime: declared };
  }
  const sniffed = sniffMime(opts.bytes);
  if (sniffed && opts.allowed.has(sniffed)) return { ok: true, mime: sniffed };
  if (!opts.allowed.has(declared) && !sniffed)
    return { ok: false, message: `不支持的文件类型: ${declared}` };
  if (sniffed && !opts.allowed.has(sniffed))
    return { ok: false, message: `不支持的文件类型: ${sniffed}` };
  return { ok: false, message: `文件内容与声明类型不匹配: ${declared}` };
}
