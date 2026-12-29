#!/usr/bin/env bash
# Add Capacitor native projects when they are missing, then write the operator brand.
# Committed android/ and ios/ trees are left in place. This script does not run cap add
# over an existing project, and it does not replace Fastlane files that are already there.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
web="$root/apps/web"
cd "$web"

if [[ ! -d node_modules/@capacitor/cli ]]; then
  npm ci
fi

if [[ ! -d android ]]; then
  npx cap add android
fi

if [[ "$(uname -s)" == "Darwin" ]]; then
  if [[ ! -d ios ]]; then
    npx cap add ios
  fi
else
  echo "Skipping iOS project generation on this host. Use a Mac with Xcode to add ios/."
fi

node "$root/scripts/apply-native-brand.mjs"

if [[ -d android ]]; then
  mkdir -p android/fastlane
  for name in Appfile Fastfile; do
    if [[ ! -f "android/fastlane/$name" ]]; then
      cp "$root/apps/setup/templates/android/$name" "android/fastlane/$name"
    fi
  done
fi
if [[ -d ios ]]; then
  mkdir -p ios/fastlane
  for name in Appfile Fastfile; do
    if [[ ! -f "ios/fastlane/$name" ]]; then
      cp "$root/apps/setup/templates/ios/$name" "ios/fastlane/$name"
    fi
  done
fi

echo "Native projects are ready. No store upload ran."
