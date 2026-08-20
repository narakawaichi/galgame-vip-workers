import { getWorkerContext } from '@/lib/cloudflare/runtime';

export interface WorkerSealedSecret {
  cipher: string;
  iv: string;
  tag: string;
}

let keyPromise: Promise<CryptoKey> | null = null;

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Copy into a non-shared ArrayBuffer accepted by both DOM and Workers typings. */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function readKeyMaterial(): Promise<Uint8Array> {
  const env = (await getWorkerContext()).env as CloudflareEnv & {
    SHIORI_KMS_KEY?: string;
  };
  const raw = env.SHIORI_KMS_KEY?.trim();
  if (!raw) throw new Error('未配置 SHIORI_KMS_KEY，无法保存敏感配置');

  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Uint8Array.from(raw.match(/.{2}/g) ?? [], (part) => Number.parseInt(part, 16));
  }
  if (/^[A-Za-z0-9+/]{43}=$/.test(raw)) {
    const decoded = fromBase64(raw);
    if (decoded.byteLength === 32) return decoded;
  }
  const encoded = new TextEncoder().encode(raw);
  if (encoded.byteLength === 32) return encoded;
  throw new Error('SHIORI_KMS_KEY 必须是 32 字节 ASCII、64 位 hex 或 44 位 base64');
}

async function getKey(): Promise<CryptoKey> {
  if (!keyPromise) {
    keyPromise = readKeyMaterial().then((raw) =>
      crypto.subtle.importKey('raw', toArrayBuffer(raw), { name: 'AES-GCM' }, false, [
        'encrypt',
        'decrypt',
      ]),
    );
  }
  return keyPromise;
}

/** Encrypts a secret for D1 using the Worker Web Crypto API. */
export async function sealWorkerSecret(plainText: string): Promise<WorkerSealedSecret> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      await getKey(),
      toArrayBuffer(new TextEncoder().encode(plainText)),
    ),
  );
  const tagLength = 16;
  return {
    cipher: toBase64(encrypted.slice(0, -tagLength)),
    iv: toBase64(iv),
    tag: toBase64(encrypted.slice(-tagLength)),
  };
}

/** Decrypts a value produced by sealWorkerSecret. */
export async function openWorkerSecret(sealed: WorkerSealedSecret): Promise<string> {
  const cipher = fromBase64(sealed.cipher);
  const tag = fromBase64(sealed.tag);
  const combined = new Uint8Array(cipher.byteLength + tag.byteLength);
  combined.set(cipher);
  combined.set(tag, cipher.byteLength);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(fromBase64(sealed.iv)) },
    await getKey(),
    toArrayBuffer(combined),
  );
  return new TextDecoder().decode(plain);
}
