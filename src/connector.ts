import type { Config, Plugin } from '@opencode-ai/plugin';
import { authorize, BASE_URL, defaults, formRequest, parseTokens, PROVIDER_ID, type Dependencies, type Tokens } from './oauth.js';

type Models = NonNullable<NonNullable<Config['provider']>[string]['models']>;
type ReadAuth = () => Promise<unknown>;
export interface Options extends Partial<Dependencies> {
}

function oauth(value: unknown): Tokens | undefined {
  if (!value || typeof value !== 'object') return;
  const data = value as Partial<Tokens>;
  if (data.type !== 'oauth' || typeof data.access !== 'string' || !data.access ||
      typeof data.refresh !== 'string' || !data.refresh || typeof data.expires !== 'number' ||
      !Number.isSafeInteger(data.expires) || data.expires < 0) return;
  return data as Tokens;
}

export function trusted(value: string): boolean {
  const url = new URL(value);
  return url.origin === 'https://api.qwen.ai' && !url.username && !url.password &&
    ['/compatible-mode/v1/models', '/compatible-mode/v1/chat/completions'].includes(url.pathname);
}

function catalog(): Models {
  const result: Models = Object.create(null);
  // Static CLI defaults, not an entitlement assertion. The gateway remains
  // authoritative for account access and quota; users may override metadata.
  // output: 32_000 is a conservative local cap matching Qwen CLI's
  // DEFAULT_CUSTOM_PROVIDER_MAX_OUTPUT_TOKENS, not a verified per-model maximum:
  // https://github.com/QwenLM/qwen-code/blob/v1.0.0-preview.1/packages/core/src/provider/custom/builtins.ts
  // The subscription model projection uses that default in:
  // https://github.com/QwenLM/qwen-code/blob/v1.0.0-preview.1/packages/core/src/qwen/subscription/models.ts
  for (const id of ['qwen4-max', 'qwen3.8-max', 'qwen3.8-flash']) {
    result[id] = {
      id, name: id, tool_call: true, attachment: true,
      modalities: { input: ['text', 'image'], output: ['text'] },
      limit: { context: 1_000_000, output: 32_000 }, cost: { input: 0, output: 0 },
    };
  }
  return result;
}

export function createPlugin(options: Options = {}): Plugin {
  return async input => {
    const deps = { ...defaults, ...options };
    const controller = new AbortController();
    let refreshing: Promise<Tokens> | undefined;
    async function access(getAuth: ReadAuth): Promise<string> {
      controller.signal.throwIfAborted();
      const current = oauth(await getAuth());
      if (!current) throw new Error('Qwen subscription disconnected. Reconnect with /connect.');
      if (current.expires > deps.now() + 30_000) return current.access;
      refreshing ??= (async () => {
        const tokens = parseTokens(await formRequest(deps, 'token', {
          grant_type: 'refresh_token', refresh_token: current.refresh,
        }, controller.signal), deps.now());
        const latest = oauth(await getAuth());
        if (!latest || latest.refresh !== current.refresh) {
          throw new Error('Qwen credentials changed during refresh. Reconnect with /connect.');
        }
        controller.signal.throwIfAborted();
        const result = await input.client.auth.set({ path: { id: PROVIDER_ID }, body: tokens });
        if (result.error) throw new Error('Could not persist rotated Qwen credentials. Reconnect with /connect.');
        return tokens;
      })().finally(() => { refreshing = undefined; });
      const tokens = await refreshing;
      const latest = oauth(await getAuth());
      if (!latest || latest.refresh !== tokens.refresh) throw new Error('Qwen subscription disconnected or credentials changed.');
      return tokens.access;
    }

    function transport(getAuth: ReadAuth): typeof globalThis.fetch {
      return async (resource, init) => {
        const url = resource instanceof Request ? resource.url : String(resource);
        if (!trusted(url)) throw new Error('Refusing to forward Qwen credentials outside the subscription API.');
        const request = new Request(resource, init);
        request.signal.throwIfAborted();
        const token = await access(getAuth);
        request.headers.set('Authorization', `Bearer ${token}`);
        // No automatic 401 retries: replaying tool/chat requests may double-charge.
        // Leave quota errors and streaming response bodies entirely untouched.
        return deps.fetch(new Request(request, { redirect: 'error' }));
      };
    }

    return {
      dispose: async () => { controller.abort(); },
      config: async config => {
        const existing = config.provider?.[PROVIDER_ID];
        config.provider ??= {};
        const models = catalog();
        for (const [id, model] of Object.entries(existing?.models ?? {})) {
          models[id] = { ...models[id], ...model };
        }
        config.provider[PROVIDER_ID] = {
          ...existing, name: existing?.name ?? 'Qwen Subscription',
          npm: '@ai-sdk/openai-compatible', api: BASE_URL, env: [],
          options: { ...existing?.options, baseURL: BASE_URL }, models,
        };
      },
      auth: {
        provider: PROVIDER_ID,
        loader: async getAuth => ({ apiKey: 'qwen-subscription-oauth', fetch: transport(getAuth) }),
        methods: [{ type: 'oauth', label: 'Qwen paid subscription (device login)',
          authorize: () => authorize(deps, controller.signal) }],
      },
    };
  };
}
