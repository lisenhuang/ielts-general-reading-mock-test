const attempts = new Map<string, { count: number; expires: number }>();
const WINDOW = 15 * 60 * 1000;

// Per-process limit; the upstream proxy must replace untrusted forwarded IP headers.
export function reserveLoginAttempt(ip: string, now = Date.now()): boolean {
  for (const [key, entry] of attempts) if (entry.expires <= now) attempts.delete(key);
  const entry = attempts.get(ip);
  if (entry && entry.count >= 5) return false;
  if (!entry && attempts.size >= 10000) return false;
  attempts.set(ip, { count: (entry?.count ?? 0) + 1, expires: entry?.expires ?? now + WINDOW });
  return true;
}

export function clearLoginAttempts(ip: string) { attempts.delete(ip); }
