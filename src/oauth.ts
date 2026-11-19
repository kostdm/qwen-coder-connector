export const PROVIDER_ID = 'qwen-subscription';
export const BASE_URL = 'https://api.qwen.ai/compatible-mode/v1';
const AUTH_URL = 'https://auth.qwen.ai/api/oauth/';
const CLIENT_ID = 'qwen-code-cli';

export interface Tokens { type: 'oauth'; access: string; refresh: string; expires: number }
export interface Dependencies {
  fetch: typeof globalThis.fetch;
  now: () => number;
  sleep: (ms: number, signal: AbortSignal) => Promise<void>;
}
export const defaults: Dependencies = {
  fetch: (...args) => globalThis.fetch(...args),
  now: Date.now,
  sleep: (ms, signal) => new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const done = () => { signal.removeEventListener('abort', abort); resolve(); };
    const timer = setTimeout(done, ms);
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    signal.addEventListener('abort', abort, { once: true });
  }),
};

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid Qwen response');
  return value as Record<string, unknown>;
}
export function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || /[\r\n]/.test(value)) throw new Error('Invalid Qwen response');
  return value;
}
export function positive(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) throw new Error('Invalid Qwen response');
  return value;
}
export function parseTokens(value: unknown, now: number): Tokens {
  const data = object(value);
  if (data.token_type !== 'Bearer' || typeof data.scope !== 'string') throw new Error('Invalid Qwen token response');
  const expires = now + positive(data.expires_in) * 1000;
  if (!Number.isSafeInteger(expires)) throw new Error('Invalid Qwen token expiry');
  return { type: 'oauth', access: text(data.access_token), refresh: text(data.refresh_token), expires };
}

export class OAuthError extends Error {
  constructor(readonly code: string, readonly status: number) {
    // Never include untrusted error descriptions or response bodies (which may contain credentials).
    super(`Qwen OAuth failed (HTTP ${status}); reconnect with /connect.`);
  }
}

export async function formRequest(
  deps: Dependencies, endpoint: 'device/code' | 'token', form: Record<string, string>, signal: AbortSignal,
): Promise<unknown> {
  const response = await deps.fetch(AUTH_URL + endpoint, {
    method: 'POST', redirect: 'error',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...form }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  });
  const data: unknown = await response.json().catch(() => { throw new Error('Invalid Qwen JSON response'); });
  if (!response.ok) {
    const code = object(data).error;
    const allowed = ['authorization_pending', 'slow_down', 'access_denied', 'expired_token', 'invalid_grant'];
    throw new OAuthError(typeof code === 'string' && allowed.includes(code) ? code : 'request_failed', response.status);
  }
  return data;
}

function browserURL(value: unknown): string {
  const url = new URL(text(value));
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid Qwen authorization URL');
  return url.href;
}

function subscriptionURL(code: string): string {
  // Match Qwen Code's subscription helper, not the service's legacy /device URL:
  // https://github.com/QwenLM/qwen-code/blob/3612b404209349875171e089263a6d57cbceca86/packages/core/src/qwen/oauth-config.ts#L51-L59
  const url = new URL('https://chat.qwen.ai/authorize');
  url.searchParams.set('user_code', code);
  url.searchParams.set('client', 'cli');
  url.searchParams.set('entry', 'qwen_code');
  url.searchParams.set('paywallScene', 'cli');
  return url.href;
}

export async function authorize(deps: Dependencies, signal: AbortSignal) {
  const issuedAt = deps.now();
  const data = object(await formRequest(deps, 'device/code', { scope: 'model:invoke profile:read' }, signal));
  const device = text(data.device_code);
  const code = text(data.user_code);
  browserURL(data.verification_uri);
  browserURL(data.verification_uri_complete);
  const url = subscriptionURL(code);
  const deadline = issuedAt + Math.min(positive(data.expires_in) * 1000, 30 * 60_000);
  let interval = Math.max(1000, positive(data.interval) * 1000);
  return {
    url, instructions: `Authorize your paid Qwen subscription in the browser. Code: ${code}`,
    method: 'auto' as const,
    callback: async () => {
      while (deps.now() < deadline) {
        await deps.sleep(Math.min(interval, deadline - deps.now()), signal);
        if (deps.now() >= deadline) break;
        try {
          const tokens = parseTokens(await formRequest(deps, 'token', {
            grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: device,
          }, AbortSignal.any([signal, AbortSignal.timeout(Math.max(1, deadline - deps.now()))])), deps.now());
          return { type: 'success' as const, access: tokens.access, refresh: tokens.refresh, expires: tokens.expires };
        } catch (error) {
          if (error instanceof OAuthError && error.status === 400) {
            if (error.code === 'authorization_pending') continue;
            if (error.code === 'slow_down') { interval += 5000; continue; }
            if (error.code === 'access_denied' || error.code === 'expired_token') return { type: 'failed' as const };
          }
          throw error;
        }
      }
      return { type: 'failed' as const };
    },
  };
}
