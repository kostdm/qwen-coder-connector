// Optional installed-CLI check. Run after npm run build:
// node scripts/smoke.mjs [/absolute/path/to/opencode]
// This only checks local registration, not login, entitlement, or inference.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = await mkdtemp(path.join(tmpdir(), 'qwen-opencode-smoke-'));
try {
  const dirs = Object.fromEntries(['home', 'config', 'data', 'cache', 'state', 'project'].map(key => [key, path.join(root, key)]));
  await Promise.all(Object.values(dirs).map(dir => mkdir(dir, { recursive: true })));
  const packageRoot = fileURLToPath(new URL('../', import.meta.url));
  const env = {
    PATH: process.env.PATH ?? '/usr/bin:/bin',
    HOME: dirs.home, XDG_CONFIG_HOME: dirs.config, XDG_DATA_HOME: dirs.data,
    XDG_CACHE_HOME: dirs.cache, XDG_STATE_HOME: dirs.state,
    TMPDIR: root, OPENCODE_TEST_HOME: dirs.home, OPENCODE_CONFIG_DIR: dirs.config,
    OPENCODE_DB: path.join(root, 'opencode.db'),
    OPENCODE_DISABLE_DEFAULT_PLUGINS: '1', OPENCODE_DISABLE_PROJECT_CONFIG: '1',
    OPENCODE_DISABLE_AUTOUPDATE: '1', OPENCODE_DISABLE_MODELS_FETCH: '1',
  };
  // Deliberate env allowlist: no inherited tokens, auth-content overrides,
  // proxy/config variables, or OPENCODE_PURE (which would skip this plugin).
  // Test the documented file URI as well as package entrypoint resolution.
  // A directory-only check would miss regressions loading a standalone PluginModule.
  for (const [label, target] of [['README file URI', path.join(packageRoot, 'dist/index.js')], ['package directory URI', packageRoot]]) {
    await writeFile(path.join(dirs.config, 'opencode.json'), JSON.stringify({
      plugin: [pathToFileURL(target).href],
      enabled_providers: ['qwen-subscription'],
    }));
    const result = spawnSync(process.argv[2] ?? 'opencode', ['models', 'qwen-subscription'], {
      cwd: dirs.project, env, encoding: 'utf8', timeout: 60_000,
    });
    console.log(`${label}: CLI exit ${result.status}${result.signal ? `, signal ${result.signal}` : ''}`);
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.stderr);
    for (const id of ['qwen4-max', 'qwen3.8-max', 'qwen3.8-flash']) {
      assert.ok(result.stdout.split(/\r?\n/).includes(`qwen-subscription/${id}`), `${label}: missing model ${id}: ${result.stdout}`);
    }
  }
  console.log('Isolated installed CLI model registration passed (no authentication attempted).');
} finally {
  await rm(root, { recursive: true, force: true });
}
