#!/usr/bin/env bash
# Create the Capacitor iOS and Android projects and copy Fastlane.
# Does not upload to the App Store or Google Play, and does not write a keystore.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
web="$root/apps/web"
templates="$root/apps/setup/templates"

cd "$web"
if [[ ! -d node_modules ]]; then
  npm install
fi

if [[ "$(uname -s)" == "Darwin" ]]; then
  if [[ ! -d ios ]]; then
    npx --yes @capacitor/cli@7 add ios
  fi
else
  echo "iOS is added on macOS. Skipping cap add ios on $(uname -s)."
fi

if [[ ! -d android ]]; then
  npx --yes @capacitor/cli@7 add android
fi

if [[ -d ios ]]; then
  mkdir -p ios/fastlane
  cp "$templates/ios/Fastfile" ios/fastlane/Fastfile
  cp "$templates/ios/Appfile" ios/fastlane/Appfile
  cp "$templates/Gemfile" ios/Gemfile
fi

if [[ -d android ]]; then
  mkdir -p android/fastlane
  cp "$templates/android/Fastfile" android/fastlane/Fastfile
  cp "$templates/android/Appfile" android/fastlane/Appfile
  cp "$templates/Gemfile" android/Gemfile
fi

echo "Native projects are local. Commit them only if GitHub Actions should build them."
echo "Do not commit a keystore, an API key, or .env."
