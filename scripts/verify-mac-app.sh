#!/bin/zsh

set -euo pipefail

APP_PATH="${1:-}"
if [[ -z "$APP_PATH" ]]; then
  APP_DIR="release/mac"
  if [[ "$(node -p process.arch)" == "arm64" ]]; then
    APP_DIR="release/mac-arm64"
  fi
  APP_PATH="$APP_DIR/$(node -p "require('./package.json').productName").app"
fi
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CODEX_VERSION="$(
  cd "$REPO_ROOT"
  node -e "process.stdout.write(require('./shared/runtime-versions.cjs').CODEX_RUNTIME_VERSION)"
)"
NPM_VERSION="$(
  cd "$REPO_ROOT"
  node -e "process.stdout.write(require('./shared/runtime-versions.cjs').NPM_RUNTIME_VERSION)"
)"

codesign -dv --verbose=4 "$APP_PATH"
for binary_path in \
  "$APP_PATH/Contents/Resources/bin/codex" \
  "$APP_PATH/Contents/Resources/bin/codex-claude-proxy" \
  "$APP_PATH/Contents/Resources/bin/codex-code-mode-host" \
  "$APP_PATH/Contents/Resources/bin/pdfcpu" \
  "$APP_PATH/Contents/Resources/toolchain/bin/node"
do
  if [[ ! -x "$binary_path" ]]; then
    echo "Missing executable: $binary_path" >&2
    exit 1
  fi

  codesign -dv --verbose=4 "$binary_path"
  codesign --verify --strict --verbose=4 "$binary_path"
done

PNPM_PATH="$APP_PATH/Contents/Resources/toolchain/bin/pnpm"
NPX_PATH="$APP_PATH/Contents/Resources/toolchain/bin/npx"
if [[ ! -x "$PNPM_PATH" ]]; then
  echo "Missing executable: $PNPM_PATH" >&2
  exit 1
fi
if [[ ! -x "$NPX_PATH" ]]; then
  echo "Missing executable: $NPX_PATH" >&2
  exit 1
fi
CODEX_OUTPUT="$("$APP_PATH/Contents/Resources/bin/codex" --version)"
if [[ "$CODEX_OUTPUT" != "codex-cli $CODEX_VERSION" ]]; then
  echo "Expected codex-cli $CODEX_VERSION, got: $CODEX_OUTPUT" >&2
  exit 1
fi
"$PNPM_PATH" --version >/dev/null
NPX_OUTPUT="$("$NPX_PATH" --version)"
if [[ "$NPX_OUTPUT" != "$NPM_VERSION" ]]; then
  echo "Expected npm/npx $NPM_VERSION, got: $NPX_OUTPUT" >&2
  exit 1
fi
"$APP_PATH/Contents/Resources/bin/pdfcpu" version >/dev/null

spctl -a -vvv "$APP_PATH"
xcrun stapler validate "$APP_PATH"
