import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm, mkdir, symlink, stat, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'jsonc-parser';

const script = fileURLToPath(new URL('../scripts/install-plugin.mjs', import.meta.url));
const uri = pathToFileURL(fileURLToPath(new URL('../dist/index.js', import.meta.url))).href;
async function temporary(run: (root: string) => Promise<void>) {
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'qwen-install-')));
  try { await run(root); } finally { await rm(root, { recursive: true, force: true }); }
}
function install(config: string, ...args: string[]) {
  return spawnSync(process.execPath, [script, '--config', config, ...args], { encoding: 'utf8' });
}
test('installer preserves JSONC comments/schema/tuples and is idempotent', () => temporary(async root => {
  const config = path.join(root, 'space # ü.jsonc');
  await writeFile(config, '{\n // retain comment\n "$schema": "https://opencode.ai/config.json",\n "plugin": ["other", ["tuple", {"secret": "never-print"}]],\n "model": "existing",\n}\n', { mode: 0o640 });
  assert.equal(install(config).status, 0);
  const first = await readFile(config, 'utf8');
  assert.ok(first.includes('// retain comment'));
  assert.deepEqual(parse(first), { $schema: 'https://opencode.ai/config.json', plugin: ['other', ['tuple', { secret: 'never-print' }], uri], model: 'existing' });
  assert.equal(install(config).status, 0);
  assert.equal(await readFile(config, 'utf8'), first);
  if (process.platform !== 'win32') assert.equal((await stat(config)).mode & 0o777, 0o640);
}));
test('dry run creates no files or directories', () => temporary(async root => {
  const config = path.join(root, 'missing', 'config.json');
  assert.equal(install(config, '--dry-run').status, 0);
  await assert.rejects(stat(path.dirname(config)));
}));
test('rejects malformed and incompatible configs without exposing contents', () => temporary(async root => {
  const config = path.join(root, 'config.json');
  for (const input of ['{"secret":"never-print",', 'null', '[]', '{"plugin":{}}', '{"plugin":[1]}', '{"plugin":[["x",null]]}']) {
    await writeFile(config, input);
    const result = install(config);
    assert.notEqual(result.status, 0);
    assert.ok(!`${result.stdout}${result.stderr}`.includes('never-print'));
    assert.equal(await readFile(config, 'utf8'), input);
  }
}));
test('refuses directories, symlinks, and invalid parent paths', () => temporary(async root => {
  const target = path.join(root, 'target.json');
  await writeFile(target, '{}');
  assert.notEqual(install(root).status, 0);
  assert.notEqual(install(path.join(target, 'config.json')).status, 0);
  if (process.platform !== 'win32') {
    const link = path.join(root, 'link.json');
    await symlink(target, link);
    assert.notEqual(install(link).status, 0);
  }
  assert.equal(await readFile(target, 'utf8'), '{}');
}));
test('global selection honors XDG and refuses ambiguous JSON/JSONC', () => temporary(async root => {
  const dir = path.join(root, 'opencode');
  await mkdir(dir);
  const config = path.join(dir, 'opencode.jsonc');
  await writeFile(config, '{/*existing*/}');
  const run = () => spawnSync(process.execPath, [script], { encoding: 'utf8', env: { ...process.env, XDG_CONFIG_HOME: root } });
  assert.equal(run().status, 0);
  assert.deepEqual(parse(await readFile(config, 'utf8')).plugin, [uri]);
  await writeFile(path.join(dir, 'opencode.json'), '{}');
  const result = run();
  assert.notEqual(result.status, 0);
  assert.ok(result.stderr.includes('--config'));
}));
test('file URLs encode spaces, unicode, reserved characters, and Windows drive paths', () => {
  const encoded = pathToFileURL(path.resolve('space # ü', 'index.js')).href;
  assert.ok(encoded.includes('space%20%23%20%C3%BC'));
  assert.equal(fileURLToPath(encoded), path.resolve('space # ü', 'index.js'));
  if (process.platform === 'win32') assert.match(pathToFileURL('C:\\space #\\index.js').href, /^file:\/\/\/C:\/space%20%23\/index.js$/);
});
