# Contributing

## Local setup

Use Node.js 24 or later and npm:

```sh
npm ci
npm run check
```

Keep changes scoped to a concrete behavior. Add focused regression tests when fixing OAuth, refresh, installation, or transport behavior. Do not replace a real protocol assertion with a mock that merely repeats an implementation assumption.

## Optional OpenCode smoke check

```sh
npm run test:smoke
```

The smoke script requires `opencode` on PATH. You can also pass an executable path directly:

```sh
node scripts/smoke.mjs /path/to/opencode
```

It must isolate HOME, configuration, cache, data, and state. Never change a contributor's real OpenCode configuration or read their auth files as part of a test. Real browser approval is a manual check, not a CI prerequisite.

## Installation changes

Test installers using temporary directories and explicit configuration paths. Preserve unrelated fields, existing plugins, comments, and file permissions. Invalid configuration must fail without being overwritten. Do not run an installer against your real config merely to exercise its tests.

## Public-repository hygiene

- Use synthetic OAuth values and generic paths in examples and fixtures.
- Never add `.env` files, auth stores, session dumps, browser exports, screenshots containing account information, or raw request/response captures.
- Inspect the Git file list and npm package contents before publication. Ignore rules alone are insufficient, especially for already tracked files.
- Keep generated `dist/`, dependencies, archives, and coverage output out of Git. The npm tarball intentionally includes built runtime files.
- Do not add an npm token, GitHub token, personal email, home-directory path, or private registry URL to project metadata or workflows.
- Report security concerns through [SECURITY.md](SECURITY.md), not a public reproduction containing secrets.

## Pull requests

Describe the behavior change, its evidence, the checks run, and any limits of verification. Changes to upstream contracts should cite versioned official sources where possible. Keep subscription OAuth separate from legacy free OAuth and API-key products.

Contributions are distributed under the project's [MIT license](LICENSE). See [RELEASING.md](RELEASING.md) for maintainer release procedures.
