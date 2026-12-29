#!/usr/bin/env bash
# Build the bundled web app and sync it into the Capacitor projects.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
bash "$root/scripts/setup-native.sh"
cd "$root/apps/web"
npm run native:sync
node "$root/scripts/apply-native-brand.mjs"
echo "Native projects now contain the local web build. No remote server URL is configured."
