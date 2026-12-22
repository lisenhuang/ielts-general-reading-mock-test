const encoder = new TextEncoder();
export const SESSION_COOKIE = 'reading-room-session';
export const SESSION_SECONDS = 30 * 24 * 60 * 60;

function configured() {
  return Boolean(process.env.SITE_PASSWORD && process.env.SESSION_SECRET);
}

async function sessionKey() {
  return crypto.subtle.importKey('raw', encoder.encode(process.env.SESSION_SECRET!),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function passwordMatches(submitted: string): Promise<boolean> {
  if (!configured()) return false;
  const [actual, expected] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(submitted)),
    crypto.subtle.digest('SHA-256', encoder.encode(process.env.SITE_PASSWORD!)),
  ]);
  const a = new Uint8Array(actual), b = new Uint8Array(expected);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

export async function createSession(now = Date.now()): Promise<string | null> {
  if (!configured()) return null;
  const payload = `v1.${Math.floor(now / 1000) + SESSION_SECONDS}`;
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', await sessionKey(), encoder.encode(payload)));
  return `${payload}.${Array.from(signature, byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

export async function verifySession(token: string | undefined, now = Date.now()): Promise<boolean> {
  if (!configured() || !token) return false;
  const match = /^v1\.(\d{1,12})\.([a-f0-9]{64})$/.exec(token);
  if (!match || Number(match[1]) <= Math.floor(now / 1000)) return false;
  try {
    const signature = Uint8Array.from(match[2].match(/../g)!, byte => parseInt(byte, 16));
    return await crypto.subtle.verify('HMAC', await sessionKey(), signature, encoder.encode(`v1.${match[1]}`));
  } catch { return false; }
}

export function safeDestination(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\s\x00-\x1f\x7f]/.test(value)) return '/';
  try {
    const url = new URL(value, 'https://local.invalid');
    if (url.origin !== 'https://local.invalid' || url.pathname === '/login' || url.pathname.startsWith('/api/')) return '/';
    return url.pathname + url.search + url.hash;
  } catch { return '/'; }
}

export function secureCookie(request: Request): boolean {
  return process.env.NODE_ENV === 'production' || new URL(request.url).protocol === 'https:' ||
    request.headers.get('x-forwarded-proto')?.split(',')[0].trim().toLowerCase() === 'https';
}
