#!/bin/zsh
set -euo pipefail

if [[ "${1:-}" == "--notarize" ]]; then
  for name in APPLE_ID APPLE_APP_SPECIFIC_PASSWORD APPLE_TEAM_ID; do
    if [[ -z "${(P)name:-}" ]]; then
      echo "Missing required env var: $name" >&2
      exit 1
    fi
  done
  xcrun notarytool --help >/dev/null
fi

./node_modules/.bin/electron-builder --mac --publish never

# Both CPU builds share a GitHub release. Each app needs its own ZIP metadata.
feed=$(node --input-type=module -e "
  import { getAppUpdateFeedFileName } from './electron/app-update-state.mjs'
  console.log(getAppUpdateFeedFileName(process.platform, process.arch))
")
mv release/latest-mac.yml "release/$feed"

if [[ "${1:-}" == "--notarize" ]]; then
  scripts/verify-mac-app.sh
fi
