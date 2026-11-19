# Security Policy

## Supported versions

This project is in its initial 0.x development phase. Security fixes target the latest maintained release. Compatibility with a specific OpenCode version is stated in the README; older releases and untested host versions are not implicitly supported.

## Reporting a vulnerability

Do not disclose an exploitable vulnerability, access token, refresh token, device code, authorization link, or account detail in a public issue.

If GitHub private vulnerability reporting is enabled for this repository, use **Security → Report a vulnerability**. If it is not enabled and no private contact is provided, open a public issue that only asks the maintainers to enable a private reporting channel. Do not include vulnerability details until a private channel is available.

Provide a minimal reproduction using synthetic credentials, the affected package and OpenCode versions, the security boundary involved, and the potential impact. Remove personal paths, email addresses, account identifiers, prompt contents, and secrets from logs and screenshots.

If you exposed a token, remove the disclosure and revoke or rotate the credential promptly using the provider's controls. Deleting a file or rewriting Git history does not invalidate an exposed credential.

## Trust boundaries

- The plugin is a third-party OAuth client integration. Review the code before installing it.
- OpenCode owns persistent credential storage. This project must not commit or package that storage.
- Public OAuth client identifiers are not secrets. Access tokens, refresh tokens, and active device authorization values are secrets.
- Provider responses, including URLs and error bodies, are untrusted input.
- Authenticated inference requests must remain restricted to the intended Qwen subscription endpoints; redirects must not leak bearer credentials.
- CI runs must not require real Qwen accounts, saved user sessions, or production tokens.

Use of the provider's public client identifier does not make this project official or imply provider approval of third-party clients.
