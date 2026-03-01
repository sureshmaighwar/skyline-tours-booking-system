#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."
PROFILE="${1:-preview}"
echo "Building iOS (profile: $PROFILE)..."
eas build --platform ios --profile "$PROFILE"
echo "iOS build submitted. Check EAS dashboard for IPA."
