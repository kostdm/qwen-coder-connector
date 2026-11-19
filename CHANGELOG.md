# Changelog

Notable changes are documented here. Versions follow [Semantic Versioning](https://semver.org/).

## Unreleased

### Added

- Initial 0.1.0 package preparation for public distribution.
- Paid Qwen Account device authorization through OpenCode's `/connect` dialog.
- Official subscription browser authorization URL construction.
- Single-flight token refresh and persistence through OpenCode's authentication API.
- Static defaults for Qwen4-Max, Qwen3.8-Max, and Qwen3.8-Flash.
- Restricted authenticated transport with streaming and function-tool pass-through.
- Local installation tooling, mocked regression tests, isolated OpenCode smoke checks, and public release documentation.

### Known limitations

- OpenCode compatibility is verified against 1.17.7 only.
- The account-specific subscription model catalog is not automatically synchronized.
- Successful live generation and live refresh remain unverified; live verification reached an expected insufficient-credits response after successful sign-in.
