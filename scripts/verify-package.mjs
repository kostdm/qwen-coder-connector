import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

// Caller builds once beforehand; ignore prepack here to avoid duplicate builds.
const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { encoding: 'utf8' });
assert.equal(result.status, 0, 'npm pack dry-run failed');
const [manifest] = JSON.parse(result.stdout);
const names = manifest.files.map(file => file.path);
for (const required of ['package.json', 'dist/index.js', 'dist/index.d.ts', 'README.md', 'LICENSE']) assert.ok(names.includes(required), `Missing package file: ${required}`);
for (const name of names) {
  assert.ok(/^(package\.json|README(?:\.[\w-]+)?|LICENSE(?:\.[\w-]+)?|dist\/[\w./-]+\.(?:js|d\.ts|js\.map))$/i.test(name), `Unexpected package file: ${name}`);
  assert.ok(!name.split('/').some(part => part === '..' || /^(?:src|test|scripts|auth|\.env)$/i.test(part)), 'Unsafe package path');
  if (name.endsWith('.map')) {
    const map = JSON.parse(await readFile(name, 'utf8'));
    assert.ok(!map.sourceRoot || (!path.isAbsolute(map.sourceRoot) && !/^[a-z]+:/i.test(map.sourceRoot)), 'Absolute sourceRoot');
    assert.ok(map.sources.every(source => !path.isAbsolute(source) && !/^[a-z]+:/i.test(source) && !source.includes('\\')), 'Absolute source path');
    assert.ok(!map.sourcesContent, 'Embedded source is not allowed');
  }
}
console.log(`Package allowlist verified (${names.length} files).`);
