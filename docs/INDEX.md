# Desktop architecture

The desktop runs without a Marble account, hosted database or Marble API.
The repository contains the Electron app and its local tools. It has no
deployment dependency on the hosted widgets platform.

## Startup and settings

- `electron/main.mjs` opens the saved workspace or creates the first
  workspace under the app's user data directory. The OSS application ID
  and data directory are separate from earlier Marble desktop builds.
  An optional Apify key prompt appears once over the workspace.
  Dismissal stays in local storage. The key goes into encrypted storage.
- `electron/ipc-contracts.mjs` defines the renderer API. Its generated
  declarations live in `src/generated/marble-renderer-api.d.ts`.
- `electron/provider-credentials.mjs` stores encrypted credentials with
  Electron safeStorage. The main process reports which keys are saved.
  The renderer cannot retrieve a saved key.

## Models and tools

- `electron/chatgpt-plan.mjs` owns ChatGPT authorization, refresh and
  revocation. The app has its own registration and local Codex home.
- `electron/main.mjs` starts the bundled Codex app-server. The bundled
  versions are pinned in `shared/runtime-versions.cjs`. The Claude
  adapter in `tools/codex-claude-proxy` translates requests locally.
- `electron/helper-provider.mjs` and `electron/helper-completion.mjs`
  handle short requests such as suggestions and titles. They use the
  selected provider directly.
- `electron/marble-api-gateway.mjs` listens on loopback for local MCP
  tools. `electron/local-tool-providers.mjs` calls Apify and OpenAI
  image endpoints. `electron/composio-local.mjs` forwards Composio MCP
  requests using the user's project. `electron/custom-mcp-web.mjs`
  handles public documentation and website icons for custom servers.

## Desktop distribution

- `scripts/prepare-libreoffice.mjs` packages the pinned LibreOffice
  distribution and license notices. `electron/libreoffice.mjs` runs
  local conversions with a separate temporary profile per job.
- `.github/workflows/release.yml` builds macOS and Windows installers
  on GitHub runners. The updater reads release metadata from GitHub.
  macOS ZIP metadata is separate for each CPU architecture.
