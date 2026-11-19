import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const tag = process.env.GITHUB_REF_NAME;
// SemVer 2.0: no leading zeros in numeric core or numeric prerelease identifiers.
const numeric = '(?:0|[1-9][0-9]*)';
const pre = '(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)';
assert.match(version, new RegExp(`^${numeric}\\.${numeric}\\.${numeric}(?:-${pre}(?:\\.${pre})*)?(?:\\+[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?$`));
assert.equal(tag, `v${version}`, 'Release tag must match package version exactly');
console.log(`prerelease=${version.split('+')[0].includes('-')}`);
