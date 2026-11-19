# Qwen Subscription for OpenCode

## 💸 Support development

If this connector is useful to you, you can support its development with a crypto donation. Donations are optional and do not unlock features or provide Qwen subscription credits.

<details>
<summary>Donation addresses and QR codes</summary>

**Check the asset and network before sending.** Each QR code contains only the receiving address; it does not select a network, token, or amount in your wallet.

### Bitcoin (BTC) — Bitcoin mainnet

<img src="https://raw.githubusercontent.com/kostdm/qwen-coder-connector/main/.github/qr-codes/btc.png" alt="QR code for the Bitcoin donation address" width="200" height="200">

```text
bc1qfnrnx0kkj8x8v95fhm9cuwg5yykteflgauy8kq
```

### Ethereum (ETH) — Ethereum mainnet

<img src="https://raw.githubusercontent.com/kostdm/qwen-coder-connector/main/.github/qr-codes/eth.png" alt="QR code for the Ethereum donation address" width="200" height="200">

```text
0x700685c497c85802B40f0aF083153834bC2e2E8B
```

### USD Coin (USDC) — Ethereum mainnet (ERC-20)

Use **USDC on Ethereum**, not USDC on Base, Arbitrum, Polygon, or another network. The receiving address is the same as for ETH above.

<img src="https://raw.githubusercontent.com/kostdm/qwen-coder-connector/main/.github/qr-codes/usdc.png" alt="QR code for the USDC donation address on Ethereum" width="200" height="200">

```text
0x700685c497c85802B40f0aF083153834bC2e2E8B
```

### Toncoin (TON) — TON mainnet

<img src="https://raw.githubusercontent.com/kostdm/qwen-coder-connector/main/.github/qr-codes/ton.png" alt="QR code for the Toncoin donation address" width="200" height="200">

```text
UQCOHpvKe6N04kkNf6af0gnEIjr0kdFUcPT1b-wx0imiQtYA
```

</details>

## Overview

Use your Qwen Account subscription in OpenCode with browser-based sign-in. No API key or copying credentials from the official CLI is required.

> **Unofficial integration.** This project is not affiliated with or endorsed by Qwen, Alibaba, or OpenCode. It uses the subscription OAuth flow implemented by the official Qwen Code CLI. You are responsible for complying with the provider's terms. It does not bypass plan restrictions, rate limits, or usage quotas.

## Features

- Sign in from OpenCode's `/connect` dialog using a Qwen Account with an eligible Plus or Pro plan.
- Approve access in your browser using the official Qwen authorization page.
- Store credentials in OpenCode's own authentication store, independently of the official `qwen` CLI.
- Refresh expiring access tokens and persist rotated credentials.
- Use OpenAI-compatible Chat Completions, streaming responses, and function tools.
- Restrict authenticated inference requests to the Qwen subscription API and reject redirects.

## Requirements and compatibility

| Component | Status |
| --- | --- |
| OpenCode | Tested with **1.17.7**; other versions are not yet verified |
| Qwen subscription protocol | Checked against official CLI **1.0.0-preview.2** |
| Node.js | **24 or later** for building and running the local installer |
| npm | Required for installation from source and development |
| Account | Qwen Account with access to the Qwen Code subscription API |

A subscription to a Qwen web product does not, by itself, guarantee access to every API model. The server decides eligibility and quota. QwenCloud Token Plans, Alibaba Cloud API keys, Qoder promotions, and the historical free Qwen OAuth flow are different authentication products and are not implemented here.

## Install from source

This is the immediately usable installation method. The package is prepared for npm publication, but **publication is a separate maintainer step**; do not assume an npm release exists yet.

1. Clone this repository using its GitHub **Code → Clone** URL, or download and extract a source archive.
2. Open a terminal in the project directory and run:

   ```sh
   npm ci
   npm run install:plugin
   ```

The command builds the connector and adds its local file URL to your OpenCode configuration. It preserves existing settings, plugins, and JSONC comments. It does not read your Qwen credentials or sign you in.

**Keep the checkout at the same location.** The configuration points to its `dist/index.js`; moving or deleting the directory breaks that reference. No global npm installation is needed.

### Preview or choose a configuration file

```sh
npm run install:plugin -- --dry-run
npm run install:plugin -- --config /path/to/opencode.jsonc
```

Use `--config` if you manage multiple OpenCode configurations. When conflicting default configuration files exist, resolve the conflict or explicitly select the intended file rather than creating another configuration.

The installer uses `$XDG_CONFIG_HOME/opencode` when `XDG_CONFIG_HOME` is an absolute path, otherwise `~/.config/opencode`. It refuses symbolic-link configuration paths rather than silently replacing their targets. `--dry-run` previews configuration changes; the npm command still rebuilds the local `dist/` directory first.

### Manual local installation

Build the plugin:

```sh
npm ci
npm run build
```

Add the absolute file URL for `dist/index.js` to the existing `plugin` array in your OpenCode configuration. For example:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": [
    "file:///path/to/opencode-qwen-subscription/dist/index.js"
  ]
}
```

Replace the example with your actual file URL. Paths containing spaces or special characters must be URL-encoded; the installer handles this automatically. Preserve existing plugins and other configuration fields. Do not create an `opencode.json` next to an existing `opencode.jsonc` just to install this plugin.

### npm installation after publication

Once a maintainer has published this package and you have verified that the release belongs to this project, OpenCode can install it directly from an npm package specification:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["opencode-qwen-subscription@0.1.0"]
}
```

Use an actually published version. Do not register both the npm package and a local checkout at the same time. Pinning a version makes upgrades explicit.

**Completely quit and restart OpenCode after installing, updating, or removing the plugin.** Existing sessions do not reload plugin code automatically.

## Connect your account

1. Run `/connect` in OpenCode.
2. Select **Qwen Subscription**, then **Qwen paid subscription (device login)**.
3. Open the generated URL if your browser does not open automatically.
4. Sign in to Qwen and approve the request. The approval page identifies the public OAuth client as **Qwen Code**, not as this third-party plugin.
5. Keep OpenCode open until its authorization dialog finishes.
6. Run `/models` and select a model under **Qwen Subscription**.

Always use a fresh link generated by the OpenCode login attempt you intend to authorize. A link generated by the official CLI authorizes that CLI attempt, not OpenCode. Do not share device codes, authorization links, or token files in issues or chat logs.

The browser link uses `https://chat.qwen.ai/authorize` with the official CLI's client parameters. The subscription service can return an obsolete `/device` URL; the connector constructs the browser link the same way as the official subscription CLI instead of opening that legacy route.

## Models

The following defaults match the known subscription models in the official CLI:

| Model | API identifier | Configured context | Input |
| --- | --- | --- | --- |
| Qwen4-Max | `qwen4-max` | 1,000,000 tokens | Text, images |
| Qwen3.8-Max | `qwen3.8-max` | 1,000,000 tokens | Text, images |
| Qwen3.8-Flash | `qwen3.8-flash` | 1,000,000 tokens | Text, images |

The configured output limit is a conservative **32,000-token local cap**, following the CLI's custom-provider default, not a verified maximum for every model. Costs are set to zero in OpenCode's token-cost display because this connector uses subscription access; that does not mean the service has no usage limits or billing implications.

**This is a static list, not your account's entitlement catalog.** In OpenCode 1.17.7, the public plugin lifecycle does not provide a supported way for a new custom provider to read persisted OAuth credentials while registering models. This connector does not work around that by reading private authentication files. The authenticated subscription `/models` endpoint is therefore not synchronized into the picker.

You can override model metadata or add an API identifier you have independently verified using OpenCode's `provider.qwen-subscription.models` configuration. The subscription gateway remains authoritative. Qwen Chat's settings catalog is a separate product surface; in particular, `qwen3.8-flash` and `qwen3.8-omni-flash` are not aliases.

## Update or uninstall

For a source installation, update the checkout and rerun:

```sh
npm ci
npm run install:plugin
```

For an npm installation, change the pinned version in `plugin` to the desired published release. Restart OpenCode in either case.

To uninstall, remove this connector's entry from your configuration's `plugin` array and restart OpenCode. If desired, disconnect the provider using your OpenCode version's authentication controls as well. Removing the plugin entry does not itself erase stored credentials or revoke access at Qwen. Never delete your entire OpenCode authentication file just to remove one provider.

## Troubleshooting

### Qwen Subscription is not listed

Check that the plugin is registered in the configuration OpenCode actually loads, that the local `dist/index.js` exists if using a checkout, and that you fully restarted OpenCode. A successful build alone does not install a plugin. Avoid duplicate or competing JSON/JSONC configuration files.

### The link opens ordinary Qwen Chat

Update and rebuild the plugin, restart OpenCode, and start a new `/connect` attempt. The fresh URL should use `/authorize`, not `/device`, and include the official client parameters. Do not reuse an expired code or a URL from another login attempt.

### The browser says sign-in succeeded, but OpenCode is still waiting

Confirm that the link came from the current OpenCode attempt rather than another terminal or the official CLI. If the attempt was interrupted or expired, close it and start a new one. A browser success screen alone does not prove OpenCode received and stored the tokens.

### `insufficient credits: top up and retry`

This is a service-side credits or quota response, not something the connector can bypass. Check your plan's usage page and reset schedule. Successful authorization and a visible model do not establish that generation quota remains.

### `AbortError` during restart or an abandoned login

The plugin cancels pending work when its OpenCode instance is disposed. An interrupted attempt can therefore log an abort. If a fresh login succeeds, do not treat an old abort log as a quota or account failure. If a fresh, uninterrupted attempt repeatedly aborts, report a sanitized reproduction.

### Refresh or authorization failed

Reconnect through `/connect`. The connector intentionally avoids exposing raw OAuth response bodies and does not automatically replay inference requests after an HTTP 401. This avoids unintended duplicate requests. Report status codes and sanitized error messages, never token values.

## Security and privacy

- Credentials are saved through OpenCode's authentication API, not in this repository.
- The plugin does not import, modify, or depend on the official CLI's saved session.
- OAuth requests go to `auth.qwen.ai`; authenticated inference goes to the explicitly allowed subscription endpoints on `api.qwen.ai`.
- Inference redirects are rejected to avoid forwarding bearer credentials to another destination.
- There is no plugin telemetry or token logging. Your model prompts and attachments are still sent to Qwen for inference; Qwen's policies apply.
- Example tokens in tests are synthetic fixtures. The OAuth client ID is a public client identifier, not a client secret.

See [SECURITY.md](SECURITY.md) for vulnerability-reporting guidance. Ignore rules and automated checks reduce accidental disclosure; they are not a substitute for inspecting what you publish.

## Development and verification

```sh
npm ci
npm run check
npm run verify:package
npm run test:smoke
```

`check` runs type checking, a clean distribution build, and mocked tests. `verify:package` checks the proposed npm archive's file allowlist and source-map safety without publishing it. The optional smoke check requires an installed `opencode` executable and uses temporary HOME/configuration/storage directories. It verifies registration with both a direct file URL and a package-directory URL without signing in or making inference requests.

Live verification has established browser approval, successful login in OpenCode, model selection, and an inference request reaching a service-side insufficient-credits response. **Successful live generation and live token refresh have not yet been verified.** Mocked tests cover token rotation, errors, cancellation, URL construction, and streaming pass-through; they do not establish provider availability or account entitlements.

See [CONTRIBUTING.md](CONTRIBUTING.md) for local checks and [RELEASING.md](RELEASING.md) for versioning, package inspection, and release steps.

## Versioning

The package follows [Semantic Versioning](https://semver.org/). The initial prepared version is **0.1.0**. Before 1.0.0, minor releases may introduce breaking changes; patch releases are for backward-compatible fixes. Pin your plugin version and review the [changelog](CHANGELOG.md) before updating.

## Protocol references and acknowledgements

- [OpenCode plugin API, v1.17.7](https://github.com/anomalyco/opencode/blob/v1.17.7/packages/plugin/src/index.ts)
- [Official Qwen Code authentication documentation](https://qwenlm.github.io/qwen-code-docs/en/users/configuration/auth/)
- [Official subscription implementation](https://github.com/QwenLM/qwen-code/tree/v1.0.0-preview.1/packages/core/src/qwen/subscription)
- [Official browser authorization URL construction](https://github.com/QwenLM/qwen-code/blob/3612b404209349875171e089263a6d57cbceca86/packages/core/src/qwen/oauth-config.ts)
- [foxswat/opencode-qwen-auth](https://github.com/foxswat/opencode-qwen-auth), a reference for public OpenCode auth-plugin distribution. This project implements the paid subscription flow, not that plugin's historical free OAuth flow.

## License

[MIT](LICENSE). Product names and trademarks belong to their respective owners.
