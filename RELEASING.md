# Releasing

Publishing is intentionally separate from installing or building this project. Normal development commands must not create commits, tags, GitHub releases, or npm publications.

## Initial public repository checklist

Before the first push:

1. Review every file that will be tracked. Do not add dependencies, `dist/`, logs, credentials, local OpenCode configuration, environment files, screenshots, or release archives to Git.
2. Inspect the entire prospective first commit, not just filenames. Check for personal home paths, email addresses, active device codes, token values, and private registry URLs. Synthetic fixtures and the public `qwen-code-cli` identifier are intentional.
3. Check the author/committer identity that Git will attach to commits. Use an appropriate public identity, such as a GitHub-provided no-reply address, if you do not want a personal address in public history. Sanitizing source files does not sanitize commit metadata.
4. Create the GitHub repository only when ready to make the reviewed files public. No GitHub owner, repository URL, or account identity is hard-coded in this source tree.
5. After choosing the real repository location, add accurate `repository`, `homepage`, and `bugs` URLs to `package.json`. Do not publish placeholder or someone else's repository URLs.
6. Enable GitHub private vulnerability reporting and secret scanning/push protection where available. Configure branch protection and require CI before merging changes.

The local Git repository can be initialized without making any content public. A first commit, remote, and push remain deliberate maintainer actions.

## Version policy

Use Semantic Versioning in `package.json`, the lockfile, and Git tags:

- Initial prepared version: `0.1.0`.
- Before 1.0.0: use a new minor version for breaking changes and patches for backward-compatible fixes.
- From 1.0.0 onward: major for breaking changes, minor for backward-compatible features, patch for backward-compatible fixes.
- Prereleases use identifiers such as `0.2.0-beta.1`. They are not stable releases and should not become npm's `latest` tag.
- Git tags use a `v` prefix, for example `v0.1.0`. The tag's version must exactly match the package version.
- Never reuse an already published version or move a published release tag.

For a subsequent release, update both package files without automatically committing or tagging:

```sh
npm version patch --no-git-tag-version
# Or choose minor, major, or an explicit prerelease version as appropriate.
```

For the initial 0.1.0 release, no version bump is necessary. Move the applicable changelog entries out of `Unreleased` into a section with the release version and actual release date before tagging.

## Pre-release verification

From a clean checkout:

```sh
npm ci
npm run check
npm run verify:package
npm run test:smoke
npm audit --omit=dev
npm pack --dry-run --json
```

The smoke check requires OpenCode; use the version listed as tested in the README. It checks loading, not a live account. Review development dependency advisories separately: a clean production audit does not imply the development toolchain has no advisories.

Inspect the proposed archive inventory. Only the package manifest, public README/license, and intended built runtime artifacts should ship. The repository's tests, installer, workflows, source credentials, caches, and local settings must not be in the npm package. Check source maps, if included, for absolute paths or embedded private data.

Create the actual tarball with:

```sh
npm pack
```

Inspect the resulting archive before uploading it. The package's `files` allowlist and Git's ignore rules are independent: an ignored file can still be included by npm. A dependency audit is not a secret scan.

## GitHub release

After reviewing and committing the release files, deliberately create and push a tag matching the package version. The included tag-triggered workflow validates the version, runs checks, packs the distribution, and attaches the archive to a GitHub Release. Prerelease versions must be marked as prereleases.

Do not push a release tag until you intend that workflow to publish the release. Ordinary pull-request CI has no need for Qwen credentials or a write-capable repository token. Review workflow changes carefully before merging them.

GitHub release automation does **not** publish the npm package. A GitHub source archive also does not contain the ignored build directory: source installers build it themselves, while the npm-format release archive contains the runtime artifacts. No GitHub Actions run is established by local checks; verify the workflows on GitHub after the first reviewed push.

## npm publication

The proposed name is `opencode-qwen-subscription`. Absence from the public registry is not a reservation or a guarantee that npm will allow your account to publish it.

Before the first publication:

1. Confirm package ownership/name availability and fill in the real repository metadata.
2. Enable npm account security protections. Prefer trusted publishing if you later automate publication; otherwise use npm's interactive authentication and required second factor. Never commit a token or a credential-bearing `.npmrc`.
3. Publish the inspected release tarball rather than an unrelated working-directory snapshot.

For a stable release, publish the actual inspected archive using npm's public-access option. For a prerelease, explicitly choose a non-`latest` distribution tag such as `beta`. Follow npm's current authentication instructions; this project does not require a permanent token in its files.

After publication, independently verify the registry's version and package contents and test the pinned package specification in an isolated OpenCode configuration. Only then advertise npm installation as available. Update the README's publication-status wording at that point.

## Evidence to record

Record the package version, source commit, check results, supported OpenCode version, inspected archive contents, and any live-test limitations. Do not claim that mocked token rotation proves live refresh, or that a quota rejection proves successful generation.

If a secret is discovered after publication, revoke or rotate it first and follow [SECURITY.md](SECURITY.md). Removing it from the latest branch or archive does not remove it from existing clones, caches, or package versions.
