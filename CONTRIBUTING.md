# Contributing to nitro-markdown

This is a [Bun](https://bun.sh/) workspace with the library in `packages/nitro-markdown` and the NitroUI example app in `apps/example`.

## Prerequisites

- Bun (version in the root `package.json` `packageManager` field)
- iOS: Xcode with an iOS simulator
- Android: Android Studio with the SDK, NDK and an emulator

## Setup

```bash
bun install
```

The md4c parser is vendored in `packages/nitro-markdown/cpp/nitromd`; nothing is downloaded.

## Example app

```bash
bun run example:ios
bun run example:android
```

## Making changes

- C++ parser and session: `packages/nitro-markdown/cpp`.
- Native text view: `packages/nitro-markdown/ios` (Swift) and `packages/nitro-markdown/android` (Kotlin).
- JS renderer: `packages/nitro-markdown/src`.
- Nitro specs: `*.nitro.ts`. Run `bun run codegen` after a spec change and commit `nitrogen/generated`.

## Tests

```bash
bun run check                  # lint, typecheck, unit, script and C++ tests
bun run example:test:ios       # on-device harness tests (iOS simulator)
bun run example:test:android   # on-device harness tests (Android emulator)
```

## Pull requests

1. Create a branch for your change.
2. Run `bun run check` and the harness tests on both platforms.
3. Add tests for new behavior and update the docs.

## License

By contributing, you agree that your contributions are licensed under the MIT License.
