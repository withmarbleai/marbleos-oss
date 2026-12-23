# Codex Claude Proxy

This proxy lets Codex talk to Anthropic models by exposing an OpenAI Responses-compatible surface and translating requests to Anthropic Messages.

## Build

```bash
npm run build:codex-claude-proxy
```

Cross-compile for packaging:

```bash
npm run build:codex-claude-proxy -- --goos darwin --goarch arm64
npm run build:codex-claude-proxy -- --goos windows --goarch amd64
```

The build output goes to `resources/bin/`, which Marble packages outside `asar`.

If `go` is installed outside your shell `PATH`, set `GO_BINARY=/absolute/path/to/go` before running the build script.

## Runtime overrides

- `MARBLEOS_CODEX_CLAUDE_PROXY_PATH`: use an explicit proxy executable.
- `MARBLEOS_CODEX_CLAUDE_MODEL`: default Claude model in Marble.

## Direct usage

```bash
go run ./tools/codex-claude-proxy --listen 127.0.0.1:9997 --default-model claude-sonnet-4-6
```
