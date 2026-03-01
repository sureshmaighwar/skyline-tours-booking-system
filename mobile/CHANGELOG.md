# Changelog

All notable changes to the Skyline Tours Mobile app are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Development and build scripts (npm start, android, ios, web, build, lint, typecheck, test, clean).
- EAS build profiles: development, preview, production.
- ESLint and Prettier configuration for Expo/React Native and TypeScript.
- Jest configuration and setup with mocks for Expo modules, navigation, and secure store.
- Shell scripts: reset.sh, build-android.sh, build-ios.sh.

## [1.0.0] - Initial release

### Added

- Expo 50 React Native app with expo-router.
- Auth flows: login, register, forgot password.
- Room listing and booking flow.
- Integration with Skyline Tours backend API.
- Sentry error reporting.

[Unreleased]: https://github.com/your-org/skyline-tours-room-booking/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/your-org/skyline-tours-room-booking/releases/tag/v1.0.0
