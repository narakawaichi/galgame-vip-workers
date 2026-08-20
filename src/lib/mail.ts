import { getD1Database } from '@/lib/cloudflare/runtime';
import { openWorkerSecret, sealWorkerSecret } from '@/lib/kms-worker';

export type MailPurpose = 'LOGIN' | 'REGISTER' | 'RESET' | 'CHANGE_PWD' | 'CHANGE_EMAIL';

/** A user-actionable delivery/configuration failure (returned as 503 by APIs). */
export class MailDeliveryError extends Error {
  readonly name = 'MailDeliveryError';
}

export interface MailConfigPlain {
  enabled: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  hasPassword: boolean;
  fromName: string;
  fromEmail: string;
  notifyEmail: string;
}

/**
 * Configuration returned only to the authenticated admin mail settings page.
 * The regular `MailConfigPlain` intentionally never contains the SMTP secret.
 */
export interface MailConfigAdmin extends MailConfigPlain {
  /** Empty when no password is configured or when the stored secret cannot be decrypted. */
  smtpPass: string;
}

interface MailConfigRow {
  enabled: number;
  smtp_host: string;
  smtp_port: number;
  smtp_secure: number;
  smtp_user: string;
  smtp_pass_cipher: string | null;
  smtp_pass_iv: string | null;
  smtp_pass_tag: string | null;
  from_name: string;
  from_email: string;
  notify_email: string;
}

interface SendMailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

const CODE_TTL_SECONDS = 5 * 60;
const RESEND_COOLDOWN_SECONDS = 60;
const HOURLY_LIMIT_PER_EMAIL = 8;
const MAX_CODE_ATTEMPTS = 5;

function toPlain(row: MailConfigRow): MailConfigPlain {
  return {
    enabled: row.enabled === 1,
    smtpHost: row.smtp_host,
    smtpPort: Number(row.smtp_port) || 465,
    smtpSecure: row.smtp_secure === 1,
    smtpUser: row.smtp_user,
    hasPassword: Boolean(row.smtp_pass_cipher && row.smtp_pass_iv && row.smtp_pass_tag),
    fromName: row.from_name,
    fromEmail: row.from_email,
    notifyEmail: row.notify_email,
  };
}

async function getConfigRow(): Promise<MailConfigRow> {
  const db = await getD1Database();
  await db.prepare('INSERT OR IGNORE INTO mail_config (id) VALUES (1)').run();
  const row = await db
    .prepare(
      `SELECT enabled, smtp_host, smtp_port, smtp_secure, smtp_user,
              smtp_pass_cipher, smtp_pass_iv, smtp_pass_tag,
              from_name, from_email, notify_email
       FROM mail_config WHERE id = 1`,
    )
    .first<MailConfigRow>();
  if (!row) throw new Error('无法读取邮件配置');
  return row;
}

export async function getMailConfig(): Promise<MailConfigPlain> {
  return toPlain(await getConfigRow());
}

/**
 * Read the SMTP secret for the admin settings UI. Callers must enforce admin
 * authorization before invoking this function; it is deliberately separate
 * from getMailConfig so notification and mail delivery code cannot accidentally
 * serialize the plaintext credential.
 */
export async function getMailConfigForAdmin(): Promise<MailConfigAdmin> {
  const row = await getConfigRow();
  const plain = toPlain(row);
  let smtpPass = '';
  if (plain.hasPassword) {
    try {
      smtpPass = await openWorkerSecret({
        cipher: row.smtp_pass_cipher as string,
        iv: row.smtp_pass_iv as string,
        tag: row.smtp_pass_tag as string,
      });
    } catch {
      // Keep the settings page usable if the encryption key was rotated or is
      // unavailable. Sending already reports the actionable re-save error.
      smtpPass = '';
    }
  }
  return { ...plain, smtpPass };
}

export async function updateMailConfig(input: {
  enabled?: boolean;
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpUser?: string;
  smtpPass?: string | null;
  fromName?: string;
  fromEmail?: string;
  notifyEmail?: string;
}): Promise<MailConfigPlain> {
  const fields: string[] = [];
  const values: (string | number | null)[] = [];
  const assign = (column: string, value: string | number | null) => {
    fields.push(`${column} = ?`);
    values.push(value);
  };

  if (input.enabled !== undefined) assign('enabled', input.enabled ? 1 : 0);
  if (input.smtpHost !== undefined) {
    const host = cleanSmtpHost(input.smtpHost);
    assign('smtp_host', host);
  }
  if (input.smtpPort !== undefined) {
    if (!Number.isInteger(input.smtpPort) || input.smtpPort < 1 || input.smtpPort > 65535) {
      throw new Error('SMTP 端口必须是 1-65535 的整数');
    }
    if (input.smtpPort === 25) {
      throw new Error('Cloudflare Workers 禁止连接 SMTP 端口 25，请使用 465 或 587');
    }
    assign('smtp_port', input.smtpPort);
  }
  if (input.smtpSecure !== undefined) assign('smtp_secure', input.smtpSecure ? 1 : 0);
  if (input.smtpUser !== undefined) {
    const user = cleanHeaderText(input.smtpUser, 'SMTP 用户名');
    assign('smtp_user', user);
  }
  if (input.smtpPass !== undefined) {
    if (input.smtpPass === null || input.smtpPass === '') {
      assign('smtp_pass_cipher', null);
      assign('smtp_pass_iv', null);
      assign('smtp_pass_tag', null);
    } else {
      const sealed = await sealWorkerSecret(input.smtpPass);
      assign('smtp_pass_cipher', sealed.cipher);
      assign('smtp_pass_iv', sealed.iv);
      assign('smtp_pass_tag', sealed.tag);
    }
  }
  if (input.fromName !== undefined)
    assign('from_name', cleanHeaderText(input.fromName, '发件人名称'));
  if (input.fromEmail !== undefined) {
    assign('from_email', cleanEmailAddress(input.fromEmail, '发件人邮箱'));
  }
  if (input.notifyEmail !== undefined) {
    const notifyEmail = input.notifyEmail.trim().toLowerCase();
    if (notifyEmail && !isValidEmail(notifyEmail)) throw new Error('运营通知邮箱格式不正确');
    assign('notify_email', notifyEmail);
  }

  const db = await getD1Database();
  await db.prepare('INSERT OR IGNORE INTO mail_config (id) VALUES (1)').run();
  if (fields.length) {
    assign('updated_at', new Date().toISOString());
    await db
      .prepare(`UPDATE mail_config SET ${fields.join(', ')} WHERE id = 1`)
      .bind(...values)
      .run();
  }
  return getMailConfig();
}

export async function sendMail(input: SendMailInput): Promise<string> {
  const config = await getConfigRow();
  if (config.enabled !== 1)
    throw new MailDeliveryError('站点邮件功能未启用，请在后台系统设置中开启邮件发送');

  const to = input.to.trim().toLowerCase();
  if (!isValidEmail(to)) throw new Error('收件人邮箱格式不正确');

  if (!config.smtp_host || !config.smtp_port)
    throw new MailDeliveryError('SMTP 主机和端口未配置，请在后台邮件配置中填写');
  if (!config.smtp_user) throw new MailDeliveryError('SMTP 用户名未配置，请在后台邮件配置中填写');
  if (!config.smtp_pass_cipher || !config.smtp_pass_iv || !config.smtp_pass_tag) {
    throw new MailDeliveryError('SMTP 授权码未配置，请在后台邮件配置中填写');
  }
  const fromEmail = cleanEmailAddress(config.from_email, '发件人邮箱');

  let password: string;
  try {
    password = await openWorkerSecret({
      cipher: config.smtp_pass_cipher,
      iv: config.smtp_pass_iv,
      tag: config.smtp_pass_tag,
    });
  } catch {
    throw new MailDeliveryError('SMTP 授权码解密失败，请重新保存 SMTP 配置');
  }

  try {
    return await sendSmtpMail({
      host: config.smtp_host,
      port: Number(config.smtp_port),
      secure: config.smtp_secure === 1,
      user: config.smtp_user,
      password,
      fromName: cleanHeaderText(config.from_name || 'Galgame VIP', '发件人名称'),
      fromEmail,
      to,
      subject: cleanHeaderText(input.subject, '邮件主题'),
      html: input.html,
      text: input.text ?? stripHtml(input.html),
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new MailDeliveryError(`SMTP 邮件发送失败：${detail}`);
  }
}

interface SmtpMailInput {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  fromName: string;
  fromEmail: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

interface SmtpResponse {
  code: number;
  lines: string[];
}

const SMTP_TIMEOUT_MS = 12_000;

/** Minimal SMTP client for Workers: implicit TLS on 465 or STARTTLS on 587. */
async function sendSmtpMail(input: SmtpMailInput): Promise<string> {
  if (input.port === 25)
    throw new Error('SMTP 端口 25 被 Cloudflare Workers 禁止，请使用 465 或 587');
  const clientDomain = smtpClientDomain(input.fromEmail);
  // `cloudflare:sockets` is a Worker-only builtin. Keep it out of Next's
  // regular webpack graph and resolve it only inside the deployed Worker.
  const socketsModuleName =
    (globalThis as { __galgameSocketsModule?: string }).__galgameSocketsModule ||
    'cloudflare:sockets';
  const sockets = (await import(
    /* webpackIgnore: true */ socketsModuleName
  )) as typeof import('cloudflare:sockets');
  const { connect } = sockets;
  const socket = connect(
    { hostname: input.host, port: input.port },
    { secureTransport: input.secure ? 'on' : 'starttls', allowHalfOpen: false },
  );
  let client: SmtpClient | null = null;
  try {
    await withTimeout(socket.opened, SMTP_TIMEOUT_MS, '连接 SMTP 服务器超时');
    client = new SmtpClient(socket);
    assertSmtp(await client.readResponse(), 220);
    await client.command(`EHLO ${clientDomain}`, 250);

    if (!input.secure) {
      await client.command('STARTTLS', 220);
      const tlsSocket = socket.startTls();
      await withTimeout(tlsSocket.opened, SMTP_TIMEOUT_MS, '建立 SMTP TLS 连接超时');
      client.replaceSocket(tlsSocket);
      await client.command(`EHLO ${clientDomain}`, 250);
    }

    await authenticateSmtp(client, input.user, input.password);
    await client.command(`MAIL FROM:<${input.fromEmail}>`, 250);
    await client.command(`RCPT TO:<${input.to}>`, 250, 251);
    await client.command('DATA', 354);
    await client.write(buildMimeMessage(input));
    assertSmtp(await client.readResponse(), 250);
    await client.command('QUIT', 221, 250);
    return `<${crypto.randomUUID()}@${clientDomain}>`;
  } finally {
    await client?.close();
    if (!client) await socket.close().catch(() => undefined);
  }
}

async function authenticateSmtp(client: SmtpClient, user: string, password: string): Promise<void> {
  const plain = btoa(`\u0000${user}\u0000${password}`);
  await client.write(`AUTH PLAIN ${plain}\r\n`);
  const plainResponse = await client.readResponse();
  if (plainResponse.code === 235) return;
  if (plainResponse.code === 334) {
    await client.command(plain, 235);
    return;
  }
  await client.command('AUTH LOGIN', 334);
  await client.command(btoa(user), 334);
  await client.command(btoa(password), 235);
}

function buildMimeMessage(input: SmtpMailInput): string {
  const boundary = `=_galgame_${crypto.randomUUID().replaceAll('-', '')}`;
  const fromName = encodeMimeHeader(input.fromName);
  const subject = encodeMimeHeader(input.subject);
  const text = normalizeMimeBody(input.text);
  const html = normalizeMimeBody(input.html);
  return [
    `From: ${fromName} <${input.fromEmail}>`,
    `To: <${input.to}>`,
    `Subject: ${subject}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${smtpClientDomain(input.fromEmail)}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    text,
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    html,
    `--${boundary}--`,
    '',
    '.',
    '',
  ].join('\r\n');
}

/** Use the configured sender's domain for SMTP identity and Message-ID. */
function smtpClientDomain(fromEmail: string): string {
  const domain = fromEmail.trim().toLowerCase().split('@').at(-1) ?? '';
  return /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(domain) ? domain : 'localhost';
}

function encodeMimeHeader(value: string): string {
  if (/^[\x20-\x7e]*$/.test(value)) return value;
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function normalizeMimeBody(value: string): string {
  return value
    .replace(/\r?\n/g, '\r\n')
    .split('\r\n')
    .map((line) => (line.startsWith('.') ? `.${line}` : line))
    .join('\r\n');
}

function assertSmtp(response: SmtpResponse, ...expected: number[]): void {
  if (!expected.includes(response.code)) {
    throw new Error(`SMTP ${response.code}: ${response.lines.join(' ')}`);
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

class SmtpClient {
  private reader: ReadableStreamDefaultReader<Uint8Array>;
  private writer: WritableStreamDefaultWriter<Uint8Array>;
  private buffer = '';
  private readonly decoder = new TextDecoder();
  private readonly encoder = new TextEncoder();

  constructor(private socket: Socket) {
    this.reader = socket.readable.getReader();
    this.writer = socket.writable.getWriter();
  }

  replaceSocket(socket: Socket): void {
    this.reader.releaseLock();
    this.writer.releaseLock();
    this.socket = socket;
    this.reader = socket.readable.getReader();
    this.writer = socket.writable.getWriter();
    this.buffer = '';
  }

  async readResponse(): Promise<SmtpResponse> {
    const lines: string[] = [];
    let code: number | null = null;
    for (;;) {
      const line = await this.readLine();
      const match = /^(\d{3})([ -])(.*)$/.exec(line);
      if (!match) continue;
      const lineCode = Number(match[1]);
      code ??= lineCode;
      lines.push(match[3]);
      if (lineCode === code && match[2] === ' ') return { code, lines };
    }
  }

  async command(command: string, ...expected: Array<number | false>): Promise<SmtpResponse> {
    const allowUnexpected = expected.at(-1) === false;
    const codes = (allowUnexpected ? expected.slice(0, -1) : expected).filter(
      (value): value is number => typeof value === 'number',
    );
    await this.write(`${command}\r\n`);
    const response = await this.readResponse();
    if (!allowUnexpected) assertSmtp(response, ...codes);
    return response;
  }

  async write(value: string): Promise<void> {
    await withTimeout(
      this.writer.write(this.encoder.encode(value)),
      SMTP_TIMEOUT_MS,
      'SMTP 写入超时',
    );
  }

  async close(): Promise<void> {
    await this.reader.cancel().catch(() => undefined);
    this.reader.releaseLock();
    await this.writer.close().catch(() => undefined);
    this.writer.releaseLock();
    await this.socket.close().catch(() => undefined);
  }

  private async readLine(): Promise<string> {
    for (;;) {
      const match = /^(.*?)(?:\r\n|\n)/.exec(this.buffer);
      if (match) {
        this.buffer = this.buffer.slice(match[0].length);
        return match[1];
      }
      const chunk = await withTimeout(this.reader.read(), SMTP_TIMEOUT_MS, '等待 SMTP 响应超时');
      if (chunk.done) throw new Error('SMTP 服务器提前关闭连接');
      this.buffer += this.decoder.decode(chunk.value, { stream: true });
      if (this.buffer.length > 64 * 1024) throw new Error('SMTP 响应过大');
    }
  }
}

function hashCode(value: string): Promise<string> {
  return crypto.subtle
    .digest('SHA-256', new TextEncoder().encode(value))
    .then((digest) =>
      Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(''),
    );
}

function generateCode(): string {
  const bytes = crypto.getRandomValues(new Uint32Array(1));
  return String(bytes[0] % 1_000_000).padStart(6, '0');
}

export async function issueMailCode(input: {
  email: string;
  purpose: MailPurpose;
  ip?: string;
  subject?: string;
  htmlBuilder?: (code: string) => string;
}): Promise<{ expiresIn: number }> {
  const email = input.email.trim().toLowerCase();
  if (!isValidEmail(email)) throw new Error('邮箱格式不正确');

  const db = await getD1Database();
  const now = new Date();
  const previous = await db
    .prepare(
      `SELECT created_at
       FROM auth_codes
       WHERE email = ? AND purpose = ?
       ORDER BY julianday(created_at) DESC
       LIMIT 1`,
    )
    .bind(email, input.purpose)
    .first<{ created_at: string }>();
  if (previous) {
    const elapsed = now.getTime() - new Date(previous.created_at).getTime();
    if (elapsed < RESEND_COOLDOWN_SECONDS * 1000) {
      throw new Error(
        `请求过于频繁，请 ${Math.ceil((RESEND_COOLDOWN_SECONDS * 1000 - elapsed) / 1000)} 秒后再试`,
      );
    }
  }

  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  const sent = await db
    .prepare(
      `SELECT COUNT(*) AS count FROM auth_codes
       WHERE email = ? AND purpose = ? AND julianday(created_at) >= julianday(?)`,
    )
    .bind(email, input.purpose, hourAgo)
    .first<{ count: number }>();
  if ((sent?.count ?? 0) >= HOURLY_LIMIT_PER_EMAIL) {
    throw new Error('当前邮箱 1 小时内请求次数过多，请稍后再试');
  }

  const code = generateCode();
  const id = crypto.randomUUID();
  const createdAt = now.toISOString();
  await db
    .prepare(
      `INSERT INTO auth_codes (id, email, purpose, code_hash, expires_at, ip, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      email,
      input.purpose,
      await hashCode(code),
      new Date(now.getTime() + CODE_TTL_SECONDS * 1000).toISOString(),
      input.ip ?? null,
      createdAt,
    )
    .run();

  try {
    const purposeNames: Record<MailPurpose, string> = {
      LOGIN: '邮箱登录',
      REGISTER: '账号注册',
      RESET: '重置密码',
      CHANGE_PWD: '修改密码',
      CHANGE_EMAIL: '修改邮箱',
    };
    await sendMail({
      to: email,
      subject: input.subject ?? '【Galgame VIP】验证码',
      html: input.htmlBuilder?.(code) ?? defaultCodeMail(code, purposeNames[input.purpose]),
    });
  } catch (error) {
    await db
      .prepare('DELETE FROM auth_codes WHERE id = ?')
      .bind(id)
      .run()
      .catch(() => undefined);
    throw error;
  }
  return { expiresIn: CODE_TTL_SECONDS };
}

export async function consumeMailCode(input: {
  email: string;
  purpose: MailPurpose;
  code: string;
}): Promise<{ ok: true } | { ok: false; reason: 'NOT_FOUND' | 'EXPIRED' | 'WRONG' }> {
  const email = input.email.trim().toLowerCase();
  const code = input.code.trim();
  if (!email || !code) return { ok: false, reason: 'WRONG' };

  const db = await getD1Database();
  const row = await db
    .prepare(
      `SELECT id, code_hash, expires_at, attempts
       FROM auth_codes
       WHERE email = ? AND purpose = ? AND consumed_at IS NULL
       ORDER BY julianday(created_at) DESC
       LIMIT 1`,
    )
    .bind(email, input.purpose)
    .first<{ id: string; code_hash: string; expires_at: string; attempts: number }>();
  if (!row) return { ok: false, reason: 'NOT_FOUND' };
  if (row.attempts >= MAX_CODE_ATTEMPTS || new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false, reason: 'EXPIRED' };
  }
  if (!constantTimeEqual(await hashCode(code), row.code_hash)) {
    await db
      .prepare('UPDATE auth_codes SET attempts = attempts + 1 WHERE id = ? AND consumed_at IS NULL')
      .bind(row.id)
      .run();
    return { ok: false, reason: 'WRONG' };
  }

  const result = await db
    .prepare('UPDATE auth_codes SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL')
    .bind(new Date().toISOString(), row.id)
    .run();
  return result.meta.changes === 1 ? { ok: true } : { ok: false, reason: 'NOT_FOUND' };
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function mailLayout(input: {
  title: string;
  intro?: string;
  body: string;
  cta?: { label: string; href: string };
  footer?: string;
}): string {
  return `<!doctype html><html lang="zh"><body style="margin:0;background:#f7f6f1;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;color:#2b2a33"><main style="max-width:560px;margin:32px auto;background:#fff;border-radius:16px;overflow:hidden"><header style="padding:18px 24px;background:#7D66BE;color:#fff;font-size:16px;font-weight:600">Galgame VIP</header><section style="padding:24px;line-height:1.75;font-size:14px"><h2 style="margin:0 0 8px;font-size:18px">${escapeHtml(input.title)}</h2>${input.intro ? `<p>${escapeHtml(input.intro)}</p>` : ''}<div>${input.body}</div>${input.cta ? `<p><a href="${escapeAttr(input.cta.href)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#7D66BE;color:#fff;text-decoration:none">${escapeHtml(input.cta.label)}</a></p>` : ''}</section><footer style="padding:12px 24px;background:#fafaf6;color:#9a98a3;font-size:12px;text-align:center">${escapeHtml(input.footer ?? '此邮件由 Galgame VIP 自动发送，请勿回复。')}</footer></main></body></html>`;
}

function defaultCodeMail(code: string, purpose: string): string {
  return mailLayout({
    title: `${purpose}验证码`,
    intro: '请在 5 分钟内输入下方验证码。如非本人操作，请忽略此邮件。',
    body: `<div style="font-size:30px;font-weight:700;letter-spacing:.2em;color:#7D66BE;background:#f3effb;padding:14px 18px;border-radius:12px;text-align:center">${escapeHtml(code)}</div>`,
  });
}

function commentQuote(content: string): string {
  const clipped = content.length > 280 ? `${content.slice(0, 280)}...` : content;
  return `<blockquote style="margin:8px 0;padding:10px 14px;border-left:3px solid #7D66BE;background:#f3effb;white-space:pre-wrap">${escapeHtml(clipped)}</blockquote>`;
}

export function commentNotifyAuthorMail(input: {
  authorName: string;
  postTitle: string;
  commenterName: string;
  content: string;
  postUrl: string;
}): string {
  return mailLayout({
    title: `《${input.postTitle}》收到了新评论`,
    intro: `${input.commenterName} 在你的文章下发表了评论：`,
    body: commentQuote(input.content),
    cta: { label: '查看评论', href: input.postUrl },
  });
}

export function commentNotifyReplyMail(input: {
  parentAuthorName: string;
  postTitle: string;
  replierName: string;
  content: string;
  postUrl: string;
}): string {
  return mailLayout({
    title: '你收到一条新回复',
    intro: `${input.replierName} 在《${input.postTitle}》中回复了你：`,
    body: commentQuote(input.content),
    cta: { label: '查看回复', href: input.postUrl },
  });
}

export function commentPendingForAdminMail(input: {
  postTitle: string;
  commenterName: string;
  content: string;
  reviewUrl: string;
}): string {
  return mailLayout({
    title: '收到一条待审评论',
    intro: `${input.commenterName} 在《${input.postTitle}》中提交了评论：`,
    body: commentQuote(input.content),
    cta: { label: '前往审核', href: input.reviewUrl },
  });
}

function constantTimeEqual(left: string, right: string): boolean {
  const encoder = new TextEncoder();
  const leftBytes = encoder.encode(left);
  const rightBytes = encoder.encode(right);
  const maxLength = Math.max(leftBytes.byteLength, rightBytes.byteLength);
  let difference = leftBytes.byteLength ^ rightBytes.byteLength;
  for (let index = 0; index < maxLength; index += 1) {
    difference |= (leftBytes[index] ?? 0) ^ (rightBytes[index] ?? 0);
  }
  return difference === 0;
}

function cleanHeaderText(value: string, label: string): string {
  const clean = value.trim();
  if (!clean) throw new Error(`${label}不能为空`);
  if (/[\r\n]/.test(clean)) throw new Error(`${label}不能包含换行符`);
  return clean.slice(0, 200);
}

function cleanEmailAddress(value: string, label: string): string {
  const email = value.trim().toLowerCase();
  if (!email || email.length > 200 || /[\r\n]/.test(email) || !isValidEmail(email)) {
    throw new Error(`${label}格式不正确`);
  }
  return email;
}

function cleanSmtpHost(value: string): string {
  const host = value.trim();
  if (!host) throw new Error('SMTP 主机不能为空');
  if (/[\s\r\n]/.test(host) || host.length > 200) throw new Error('SMTP 主机格式不正确');
  return host;
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(value: string): string {
  return escapeHtml(value);
}
