#!/usr/bin/env bash
# Create or refresh the Capacitor iOS and Android projects from the local web build.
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
    npx cap add ios
  fi
else
  echo "iOS is added on macOS. Skipping cap add ios on $(uname -s)."
  if [[ ! -d ios ]]; then
    echo "The committed ios/ project is used when present. Generate it on a Mac with this script."
  fi
fi

if [[ ! -d android ]]; then
  npx cap add android
fi

node "$root/scripts/apply-native-brand.mjs"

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

echo "Next: npm run native:sync"
echo "That builds the local web app with CAPACITOR=true and copies dist into the native projects."
echo "Do not commit a keystore, google-services.json, an API key, or .env."
