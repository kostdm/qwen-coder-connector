import assert from 'node:assert/strict';
import test from 'node:test';
import type { Config, PluginInput } from '@opencode-ai/plugin';
import { createPlugin, trusted } from '../src/connector.js';
import { authorize, BASE_URL, defaults, parseTokens, PROVIDER_ID, type Tokens } from '../src/oauth.js';
import module from '../src/index.js';

const json = (data: unknown, status = 200) => Response.json(data, { status });
const device = { device_code: 'device-secret', user_code: 'ABCD', verification_uri: 'https://chat.qwen.ai/device', verification_uri_complete: 'https://chat.qwen.ai/device?user_code=ABCD', expires_in: 60, interval: 1 };
const token = { access_token: 'access-secret', refresh_token: 'refresh-secret', token_type: 'Bearer', expires_in: 3600, scope: 'model:invoke profile:read' };
const valid: Tokens = { type: 'oauth', access: 'old-access', refresh: 'old-refresh', expires: 100_000 };

function flow(responses: Response[]) {
  let now = 0;
  const waits: number[] = [];
  const requests: { url: string; init?: RequestInit }[] = [];
  return {
    deps: { ...defaults, now: () => now,
      sleep: async (ms: number, signal: AbortSignal) => { signal.throwIfAborted(); waits.push(ms); now += ms; },
      fetch: (async (url, init) => { requests.push({ url: String(url), init }); assert.ok(responses.length); return responses.shift()!; }) as typeof fetch,
    }, waits, requests,
  };
}

test('entry exports only the default server module', async () => {
  assert.deepEqual(Object.keys(await import('../src/index.js')), ['default']);
  assert.equal(module.id, PROVIDER_ID);
  assert.equal(typeof module.server, 'function');
});

test('device form, pending, slowdown, token result and polling intervals', async () => {
  const f = flow([json(device), json({ error: 'authorization_pending' }, 400), json({ error: 'slow_down' }, 400), json(token)]);
  const result = await authorize(f.deps, new AbortController().signal);
  assert.equal(result.method, 'auto');
  assert.equal(result.url, 'https://chat.qwen.ai/authorize?user_code=ABCD&client=cli&entry=qwen_code&paywallScene=cli');
  const url = new URL(result.url);
  assert.equal(url.origin, 'https://chat.qwen.ai');
  assert.equal(url.pathname, '/authorize');
  assert.equal(url.hash, '');
  assert.deepEqual([...url.searchParams], [['user_code', 'ABCD'], ['client', 'cli'], ['entry', 'qwen_code'], ['paywallScene', 'cli']]);
  assert.equal(url.searchParams.has('device_code'), false);
  assert.ok(!result.url.includes(device.device_code));
  assert.ok(result.instructions.includes('ABCD'));
  assert.deepEqual(await result.callback(), { type: 'success', access: token.access_token, refresh: token.refresh_token, expires: 3_608_000 });
  assert.deepEqual(f.waits, [1000, 1000, 6000]);
  assert.deepEqual(Object.fromEntries(f.requests[0].init!.body as URLSearchParams), { client_id: 'qwen-code-cli', scope: 'model:invoke profile:read' });
  assert.deepEqual(Object.fromEntries(f.requests[1].init!.body as URLSearchParams), { client_id: 'qwen-code-cli', grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: device.device_code });
  for (const request of f.requests) {
    assert.equal(request.init!.redirect, 'error');
    assert.ok(request.init!.signal);
    assert.ok(request.url.startsWith('https://auth.qwen.ai/api/oauth/'));
    assert.equal(new Headers(request.init!.headers).get('Content-Type'), 'application/x-www-form-urlencoded');
  }
});

test('subscription URL uses response user_code rather than conflicting complete URI code', async () => {
  const f = flow([json({ ...device, verification_uri_complete: 'https://chat.qwen.ai/device?user_code=CONFLICT&device_code=untrusted#fragment' })]);
  const result = await authorize(f.deps, new AbortController().signal);
  assert.equal(result.url, 'https://chat.qwen.ai/authorize?user_code=ABCD&client=cli&entry=qwen_code&paywallScene=cli');
});

test('subscription URL safely encodes synthetic user_code characters', async () => {
  const code = 'A B+C&?#/=%雪';
  const f = flow([json({ ...device, user_code: code })]);
  const result = await authorize(f.deps, new AbortController().signal);
  assert.equal(result.url, 'https://chat.qwen.ai/authorize?user_code=A+B%2BC%26%3F%23%2F%3D%25%E9%9B%AA&client=cli&entry=qwen_code&paywallScene=cli');
  assert.equal(new URL(result.url).searchParams.get('user_code'), code);
});

for (const error of ['access_denied', 'expired_token']) {
  test(`OAuth ${error} safely terminates`, async () => {
    const f = flow([json(device), json({ error, error_description: token.access_token }, 400)]);
    const auth = await authorize(f.deps, new AbortController().signal);
    assert.deepEqual(await auth.callback(), { type: 'failed' });
    assert.equal(f.requests.length, 2);
  });
}

test('device polling expires without a late exchange', async () => {
  const f = flow([json({ ...device, expires_in: 2 }), json({ error: 'authorization_pending' }, 400)]);
  const auth = await authorize(f.deps, new AbortController().signal);
  assert.deepEqual(await auth.callback(), { type: 'failed' });
  assert.deepEqual(f.waits, [1000, 1000]);
  assert.equal(f.requests.length, 2);
});

for (const data of [null, {}, { ...device, interval: 0 }, { ...device, verification_uri_complete: 'http://evil.test/' }, { ...device, expires_in: Infinity }]) {
  test(`invalid device response rejected: ${JSON.stringify(data)}`, async () => {
    const f = flow([json(data)]);
    await assert.rejects(authorize(f.deps, new AbortController().signal));
  });
}

test('invalid token responses are rejected without exposing response content', async () => {
  for (const data of [null, {}, { ...token, token_type: 'MAC' }, { ...token, refresh_token: '' }, { ...token, expires_in: -1 }, { ...token, access_token: 'bad\nheader' }]) {
    assert.throws(() => parseTokens(data, 0), /Invalid Qwen/);
  }
  const f = flow([json(device), json({ error: 'unexpected', error_description: token.access_token }, 500)]);
  const auth = await authorize(f.deps, new AbortController().signal);
  await assert.rejects(auth.callback(), error => error instanceof Error && !error.message.includes(token.access_token) && error.message.includes('/connect'));
});

function harness(fetcher: typeof fetch, initial: unknown = valid) {
  let auth = initial;
  const writes: unknown[] = [];
  const input = { client: { auth: { set: async (request: { path: { id: string }; body: Tokens }) => {
    assert.equal(request.path.id, PROVIDER_ID); writes.push(request.body); auth = request.body; return { data: true };
  } } } } as unknown as PluginInput;
  return { input, writes, setAuth: (value: unknown) => { auth = value; },
    start: async () => {
      const hooks = await createPlugin({ fetch: fetcher, now: () => 0 })(input);
      const loader = await hooks.auth!.loader!(async () => auth as never, {} as never);
      return { hooks, send: loader.fetch as typeof fetch };
    },
  };
}

test('config registers static defaults, raw model IDs, metadata and user overrides without network', async () => {
  const h = harness(async () => { throw new Error('must not fetch'); });
  const { hooks } = await h.start();
  const config: Config = { provider: { [PROVIDER_ID]: { name: 'Mine', options: { timeout: 123, custom: true }, models: { 'qwen3.8-max': { name: 'Preferred' }, 'custom-id': { limit: { context: 42_000, output: 1000 } } } } } };
  await hooks.config!(config);
  const p = config.provider![PROVIDER_ID];
  assert.equal(p.npm, '@ai-sdk/openai-compatible');
  assert.equal(p.api, BASE_URL);
  assert.deepEqual(p.env, []);
  assert.equal(p.options!.baseURL, BASE_URL);
  assert.equal(p.options!.timeout, 123);
  assert.equal(p.options!.custom, true);
  assert.equal(p.name, 'Mine');
  assert.deepEqual(Object.keys(p.models!), ['qwen4-max', 'qwen3.8-max', 'qwen3.8-flash', 'custom-id']);
  assert.equal(p.models!['qwen3.8-max'].name, 'Preferred');
  assert.equal(p.models!['qwen3.8-max'].id, 'qwen3.8-max');
  assert.deepEqual(p.models!['qwen4-max'].limit, { context: 1_000_000, output: 32_000 });
  assert.equal(p.models!['qwen4-max'].tool_call, true);
  assert.deepEqual(p.models!['qwen4-max'].modalities, { input: ['text', 'image'], output: ['text'] });
  assert.deepEqual(p.models!['qwen4-max'].cost, { input: 0, output: 0 });
});

test('refresh rotates and persists token pairs single-flight, every request gets current auth', async () => {
  const requests: Request[] = [];
  let refreshes = 0;
  const h = harness((async (resource, init) => {
    if (String(resource).startsWith('https://auth.qwen.ai/')) {
      refreshes++;
      assert.deepEqual(Object.fromEntries(init!.body as URLSearchParams), { client_id: 'qwen-code-cli', grant_type: 'refresh_token', refresh_token: 'old-refresh' });
      await new Promise(resolve => setTimeout(resolve, 5));
      return json(token);
    }
    requests.push(resource as Request); return json({});
  }) as typeof fetch, { ...valid, expires: 30_000 });
  const { send } = await h.start();
  await Promise.all([send(`${BASE_URL}/chat/completions`), send(`${BASE_URL}/chat/completions`)]);
  assert.equal(refreshes, 1);
  assert.deepEqual(h.writes, [{ type: 'oauth', access: token.access_token, refresh: token.refresh_token, expires: 3_600_000 }]);
  assert.ok(requests.every(r => r.headers.get('Authorization') === `Bearer ${token.access_token}`));
  h.setAuth({ ...valid, access: 'new-current' });
  await send(`${BASE_URL}/chat/completions`);
  assert.equal(requests[2].headers.get('Authorization'), 'Bearer new-current');
  h.setAuth(undefined);
  await assert.rejects(send(`${BASE_URL}/chat/completions`), /disconnected/);
});

test('disconnect during refresh prevents persistence and inference', async () => {
  let h: ReturnType<typeof harness>;
  h = harness((async () => { h.setAuth(undefined); return json(token); }) as typeof fetch, { ...valid, expires: 0 });
  const { send } = await h.start();
  await assert.rejects(send(`${BASE_URL}/chat/completions`), /credentials changed/i);
  assert.equal(h.writes.length, 0);
});

test('already-aborted Request or init signal skips refresh and all network requests', async () => {
  let calls = 0;
  const h = harness(async () => { calls++; return json(token); }, { ...valid, expires: 0 });
  const { send } = await h.start();
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(send(new Request(`${BASE_URL}/chat/completions`, {
    method: 'POST', body: '{}', signal: controller.signal,
  })), { name: 'AbortError' });
  await assert.rejects(send(`${BASE_URL}/chat/completions`, {
    method: 'POST', body: '{}', signal: controller.signal,
  }), { name: 'AbortError' });
  await assert.rejects(send(new Request(`${BASE_URL}/chat/completions`), {
    signal: controller.signal,
  }), { name: 'AbortError' });
  assert.equal(calls, 0);
  assert.equal(h.writes.length, 0);
});

test('failed refresh can be retried, invalid refresh response never persists', async () => {
  let calls = 0;
  const h = harness((async () => { calls++; return calls === 1 ? json({ error: 'invalid_grant', error_description: 'secret' }, 400) : json({ ...token, access_token: '' }); }) as typeof fetch, { ...valid, expires: 0 });
  const { send } = await h.start();
  await assert.rejects(send(`${BASE_URL}/chat/completions`), /reconnect/);
  await assert.rejects(send(`${BASE_URL}/chat/completions`), /Invalid Qwen/);
  assert.equal(calls, 2);
  assert.equal(h.writes.length, 0);
});

test('exact trusted HTTPS origin and paths only; no token forwarding elsewhere', async () => {
  let calls = 0;
  const h = harness(async () => { calls++; return json({}); });
  const { send } = await h.start();
  for (const url of ['http://api.qwen.ai/compatible-mode/v1/chat/completions', 'https://api.qwen.ai.evil.test/compatible-mode/v1/chat/completions', 'https://api.qwen.ai:444/compatible-mode/v1/models', 'https://api.qwen.ai/other', 'https://user:pass@api.qwen.ai/compatible-mode/v1/models', `${BASE_URL}/responses`]) {
    assert.equal(trusted(url), false);
    await assert.rejects(send(url), /Refusing/);
  }
  assert.equal(calls, 0);
});

test('Request and init body, headers, method and abort signal preserved; redirect disabled', async () => {
  let received: Request | undefined;
  const h = harness(async resource => { received = resource as Request; return json({}); });
  const { send } = await h.start();
  const controller = new AbortController();
  const original = new Request(`${BASE_URL}/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Custom': 'original' }, body: '{"model":"qwen4-max"}', signal: controller.signal });
  await send(original);
  assert.equal(received!.method, 'POST');
  assert.equal(received!.headers.get('X-Custom'), 'original');
  assert.equal(received!.headers.get('Content-Type'), 'application/json');
  assert.equal(received!.headers.get('Authorization'), `Bearer ${valid.access}`);
  assert.equal(await received!.text(), '{"model":"qwen4-max"}');
  assert.equal(received!.redirect, 'error');
  controller.abort();
  assert.equal(received!.signal.aborted, true);
  await send(`${BASE_URL}/chat/completions`, { method: 'POST', headers: { 'X-Custom': 'init' }, body: 'init body' });
  assert.equal(await received!.text(), 'init body');
  assert.equal(received!.headers.get('X-Custom'), 'init');
});

test('quota and auth errors pass through unchanged without replay', async () => {
  for (const status of [401, 403, 429]) {
    const response = json({ error: { code: 'quota_exhausted', message: 'Membership quota exhausted; check your plan.' } }, status);
    let calls = 0;
    const { send } = await harness(async () => { calls++; return response; }).start();
    assert.equal(await send(`${BASE_URL}/chat/completions`, { method: 'POST', body: '{}' }), response);
    assert.equal(calls, 1);
    assert.ok((await response.text()).includes('Membership quota exhausted'));
  }
});

test('SSE response and tool-call bytes untouched', async () => {
  const body = 'data: {"choices":[{"delta":{"tool_calls":[{"function":{"name":"test","arguments":"{}"}}]}}]}\n\ndata: [DONE]\n\n';
  const response = new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(body)); c.close(); } }), { headers: { 'Content-Type': 'text/event-stream' } });
  const { send } = await harness(async () => response).start();
  const result = await send(`${BASE_URL}/chat/completions`, { method: 'POST', body: '{}' });
  assert.equal(result, response);
  assert.equal(result.bodyUsed, false);
  assert.equal(await result.text(), body);
});

test('dispose cancels device polling and rejects subsequent inference', async () => {
  const h = harness(async () => json(device));
  const { hooks, send } = await h.start();
  const method = hooks.auth!.methods[0];
  assert.equal(method.type, 'oauth');
  if (method.type !== 'oauth') return;
  const result = await method.authorize();
  await hooks.dispose!();
  if (result.method !== 'auto') assert.fail('expected automatic flow');
  await assert.rejects(result.callback());
  await assert.rejects(send(`${BASE_URL}/chat/completions`));
});

test('quota/access/401 responses pass through unchanged without retries', async () => {
  for (const status of [401, 403, 429]) {
    let calls = 0;
    const response = json({ error: { code: 'quota_exhausted', message: 'Membership quota exhausted. Check plan or wait for reset.' } }, status);
    const h = harness(async () => { calls++; return response; });
    const { send } = await h.start();
    assert.equal(await send(`${BASE_URL}/chat/completions`, { method: 'POST', body: '{}' }), response);
    assert.equal(calls, 1);
    assert.ok((await response.text()).includes('Membership quota exhausted'));
  }
});

test('SSE body is neither buffered nor transformed', async () => {
  const stream = new ReadableStream<Uint8Array>({ start(controller) {
    controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"tool_calls":[]}}]}\n\ndata: [DONE]\n\n'));
    controller.close();
  } });
  const response = new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } });
  const h = harness(async () => response);
  const { send } = await h.start();
  const received = await send(`${BASE_URL}/chat/completions`);
  assert.equal(received, response);
  assert.equal(received.body, stream);
  assert.equal(received.bodyUsed, false);
  assert.ok((await received.text()).includes('tool_calls'));
});

test('init overrides on Request follow standard fetch semantics', async () => {
  let received: Request | undefined;
  const h = harness(async resource => { received = resource as Request; return json({}); });
  const { send } = await h.start();
  await send(new Request(`${BASE_URL}/chat/completions`, { method: 'POST', body: 'old', headers: { 'X-Old': 'old' } }), {
    body: 'new', headers: { 'X-New': 'new', Authorization: 'Bearer placeholder' },
  });
  assert.equal(await received!.text(), 'new');
  assert.equal(received!.headers.get('X-New'), 'new');
  assert.equal(received!.headers.get('X-Old'), null);
  assert.equal(received!.headers.get('Authorization'), `Bearer ${valid.access}`);
});

test('persistence failure stops inference', async () => {
  const h = harness(async () => json(token), { ...valid, expires: 0 });
  h.input.client.auth.set = (async () => ({ error: {} })) as unknown as typeof h.input.client.auth.set;
  const { send } = await h.start();
  await assert.rejects(send(`${BASE_URL}/chat/completions`), /persist rotated/);
});
