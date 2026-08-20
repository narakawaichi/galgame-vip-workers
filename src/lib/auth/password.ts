/**
 * Passwords are stored with the Web Crypto PBKDF2 implementation instead of
 * bcrypt.  bcrypt's native `crypto` dependency is not available in a Worker,
 * while PBKDF2 is implemented by both workerd and Node's Web Crypto API.
 *
 * Format: `pbkdf2-sha256$iterations$salt$digest` (base64url salt/digest).
 * The iteration count is kept in the record so it can be increased later.
 */
const ALGORITHM = 'pbkdf2-sha256';
// workerd rejects PBKDF2 requests above 100,000 iterations. Keep the value at
// the platform ceiling so password creation works on Cloudflare Workers.
const MAX_ITERATIONS = 100_000;
const ITERATIONS = MAX_ITERATIONS;
const KEY_BITS = 256;

function encode(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (const byte of view) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decode(value: string): Uint8Array {
  const padded =
    value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function derive(plain: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(plain),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations, hash: 'SHA-256' },
    key,
    KEY_BITS,
  );
  return new Uint8Array(bits);
}

/** Hash a password using only Worker Web Crypto primitives. */
export async function hashPassword(plain: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const digest = await derive(plain, salt, ITERATIONS);
  return `${ALGORITHM}$${ITERATIONS}$${encode(salt)}$${encode(digest)}`;
}

/** Verify a password with a constant-time byte comparison. */
export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  if (!plain || !hash) return false;
  try {
    const [algorithm, rawIterations, rawSalt, rawDigest] = hash.split('$');
    const iterations = Number(rawIterations);
    if (
      algorithm !== ALGORITHM ||
      !Number.isSafeInteger(iterations) ||
      iterations < 10_000 ||
      iterations > MAX_ITERATIONS
    ) {
      return false;
    }
    const expected = decode(rawDigest);
    const actual = await derive(plain, decode(rawSalt), iterations);
    if (actual.length !== expected.length) return false;
    let difference = 0;
    for (let i = 0; i < actual.length; i += 1) difference |= actual[i] ^ expected[i];
    return difference === 0;
  } catch {
    return false;
  }
}

/**
 * 简单密码强度校验
 *   - 长度 ≥ 6
 */
export function validatePasswordStrength(plain: string): { ok: boolean; reason?: string } {
  if (typeof plain !== 'string') return { ok: false, reason: '密码必须是字符串' };
  if (plain.length < 6) return { ok: false, reason: '密码长度至少 6 位' };
  if (plain.length > 128) return { ok: false, reason: '密码长度不能超过 128 位' };
  return { ok: true };
}
