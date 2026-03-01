#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."
echo "Cleaning node_modules..."
rm -rf node_modules
echo "Cleaning .expo..."
rm -rf .expo
echo "Cleaning caches..."
rm -rf "$(npm config get cache)"/.cache/expo 2>/dev/null || true
rm -rf /tmp/metro-* 2>/dev/null || true
echo "Reinstalling dependencies..."
npm install
echo "Done. Run 'npm start' to start the app."
