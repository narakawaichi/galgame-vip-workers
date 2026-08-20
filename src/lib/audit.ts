/**
 * Compatibility shim for legacy route modules.
 *
 * Operation logs are intentionally disabled in the Workers edition. Keeping
 * this no-op function lets older handlers remain small while ensuring that no
 * request details, credentials, or user activity are persisted.
 */
export async function audit(opts: {
  actorId?: string | null;
  action: string;
  target?: string | null;
  detail?: unknown;
  ip?: string | null;
  ua?: string | null;
}) {
  void opts;
}
