export const MAX_WEBHOOK_BYTES = 262_144; // 256 KB cap

const AUTH_FAIL_WINDOW_MS = 5 * 60_000; // 5 minutes
const AUTH_FAIL_MAX_LOGS_PER_IP = 10;

const authFailBuckets = new Map<string, { count: number; resetAt: number }>();

function getClientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  return (
    (fwd ? fwd.split(',')[0].trim() : '') ||
    request.headers.get('x-real-ip')?.trim() ||
    'unknown'
  );
}

/**
 * Limits how many unauthorized (401) webhook attempts per IP are persisted to
 * `webhook_logs` so invalid-token floods cannot exhaust Supabase storage.
 */
export function shouldLogWebhookAuthFailure(request: Request): boolean {
  const ip = getClientIp(request);
  const now = Date.now();

  if (authFailBuckets.size > 500) {
    for (const [key, bucket] of authFailBuckets) {
      if (bucket.resetAt <= now) {
        authFailBuckets.delete(key);
      }
    }
  }

  const cur = authFailBuckets.get(ip);
  if (!cur || cur.resetAt <= now) {
    authFailBuckets.set(ip, { count: 1, resetAt: now + AUTH_FAIL_WINDOW_MS });
    return true;
  }

  if (cur.count >= AUTH_FAIL_MAX_LOGS_PER_IP) {
    return false;
  }

  cur.count += 1;
  return true;
}

/**
 * Stores only minimal metadata for rejected webhook payloads (never the full attacker body).
 */
export function summarizeRejectedPayload(
  body: Record<string, unknown>,
  rawBytes: number
): Record<string, unknown> {
  return {
    rejected: true,
    sizeBytes: rawBytes,
    topKeys: Object.keys(body).slice(0, 12),
  };
}
