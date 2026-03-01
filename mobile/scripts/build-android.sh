#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."
PROFILE="${1:-preview}"
echo "Building Android (profile: $PROFILE)..."
eas build --platform android --profile "$PROFILE"
echo "Android build submitted. Check EAS dashboard for APK/AAB."
