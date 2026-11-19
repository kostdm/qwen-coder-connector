// Source-checkout utility only; intentionally excluded from the published package.
import { lstat, readFile, mkdir, open, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { parse, modify, applyEdits } from 'jsonc-parser';

const fail = message => { throw new Error(message); };
async function stat(file) {
  try { return await lstat(file); }
  catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
}
async function safePath(file) {
  for (let current = file; ; current = path.dirname(current)) {
    const info = await stat(current);
    if (info?.isSymbolicLink()) fail('Symlinks are not supported; use --config with a real path.');
    if (info && current !== file && !info.isDirectory()) fail('Config parent is not a directory.');
    if (path.dirname(current) === current) break;
  }
}
async function main() {
  let config, dryRun = false;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--dry-run') dryRun = true;
    else if (args[i] === '--config' && args[i + 1] && !args[i + 1].startsWith('--') && !config) config = path.resolve(args[++i]);
    else fail('Usage: npm run install:plugin -- [--config /path/config.jsonc] [--dry-run]');
  }
  if (!config) {
    // OpenCode uses xdg-basedir on all platforms, including Windows, not APPDATA.
    const xdg = process.env.XDG_CONFIG_HOME;
    const base = xdg && path.isAbsolute(xdg) ? xdg : path.join(homedir(), '.config');
    const dir = path.join(base, 'opencode');
    const candidates = await Promise.all(['opencode.json', 'opencode.jsonc', 'config.json'].map(async name => {
      const file = path.join(dir, name);
      return await stat(file) ? file : undefined;
    }));
    const existing = candidates.filter(Boolean);
    if (existing.length > 1) fail('Multiple global configs exist (OpenCode merges them); select one explicitly with --config.');
    config = existing[0] ?? path.join(dir, 'opencode.json');
  }
  await safePath(config);
  const before = await stat(config);
  if (before && !before.isFile()) fail('Config must be a regular file.');
  const text = before ? await readFile(config, 'utf8') : '{}\n';
  const errors = [];
  const data = parse(text, errors, { allowTrailingComma: true, disallowComments: false });
  if (errors.length) fail('Config is malformed JSON/JSONC; no changes made.');
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail('Config root must be an object.');
  if (data.plugin !== undefined && (!Array.isArray(data.plugin) || data.plugin.some(item =>
    typeof item !== 'string' && !(Array.isArray(item) && item.length === 2 && typeof item[0] === 'string' && item[1] !== null && typeof item[1] === 'object' && !Array.isArray(item[1]))))) {
    fail('Config plugin must be an array of strings or [string, options-object] tuples.');
  }
  const entry = fileURLToPath(new URL('../dist/index.js', import.meta.url));
  if (!(await stat(entry))?.isFile()) fail('Build missing; run npm run build first.');
  const uri = pathToFileURL(entry).href;
  if ((data.plugin ?? []).some(item => (typeof item === 'string' ? item : item[0]) === uri)) {
    console.log('Plugin already configured; no changes.');
    return;
  }
  const edits = modify(text, data.plugin ? ['plugin', -1] : ['plugin'], data.plugin ? uri : [uri], {
    formattingOptions: { insertSpaces: true, tabSize: 2, eol: text.includes('\r\n') ? '\r\n' : '\n' },
  });
  const updated = applyEdits(text, edits);
  if (dryRun) { console.log('Dry run: would add local checkout plugin; no files changed.'); return; }
  await mkdir(path.dirname(config), { recursive: true, mode: 0o700 });
  await safePath(config);
  const temporary = path.join(path.dirname(config), `.opencode-install-${randomUUID()}.tmp`);
  try {
    const handle = await open(temporary, 'wx', 0o600);
    try {
      await handle.writeFile(updated);
      if (before) await handle.chmod(before.mode & 0o777);
      await handle.sync();
    } finally { await handle.close(); }
    const now = await stat(config);
    if (before ? !now || now.ino !== before.ino || now.mtimeMs !== before.mtimeMs || now.size !== before.size : now) fail('Config changed during installation; retry.');
    await rename(temporary, config);
  } finally { await unlink(temporary).catch(() => {}); }
  console.log('Local checkout plugin configured. Keep this checkout and dist/index.js available.');
}
main().catch(error => {
  // Never print filesystem/parser errors: they can contain config contents or private paths.
  const safe = error instanceof Error && !('code' in error) ? error.message : 'Unable to access or replace config; check permissions and use --config.';
  console.error(safe);
  process.exitCode = 1;
});
