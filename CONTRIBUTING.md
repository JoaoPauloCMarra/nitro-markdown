# Contributing to nitro-markdown

This is a [Bun](https://bun.sh/) workspace. The library is in `packages/nitro-markdown` and the NitroUI example app is in `apps/example`.

## Repository layout

| Path | Contents |
| --- | --- |
| `packages/nitro-markdown/src` | The JS renderer, the hooks, the themes and the Nitro specs (`*.nitro.ts`). |
| `packages/nitro-markdown/cpp` | The C++ parser, the session and the stream filter. `cpp/nitromd` is the vendored md4c fork. |
| `packages/nitro-markdown/ios`, `android` | The native text view in Swift and Kotlin. |
| `packages/nitro-markdown/cpp-tests` | C++ tests. |
| `packages/nitro-markdown/nitrogen/generated` | Generated bindings. Committed. Do not edit. |
| `apps/example` | The example app and the on-device tests (`__tests__`). |
| `docs` | The guides and the API reference. `docs/README.md` is the index. |
| `scripts` | The release pipeline and its tests. |
| `.github` | CI, the publish workflow, and the issue and pull request templates. |

`AGENTS.md` holds the rules for the parser, the renderer and the streaming code. Read it before you change one of them.

## Prerequisites

- Bun, at the version in the `packageManager` field of the root `package.json`.
- iOS: Xcode with an iOS simulator.
- Android: Android Studio with the SDK, the NDK and an emulator.

## Setup

```bash
bun install
```

The md4c parser is vendored. Nothing is downloaded at build time.

## Commands

```bash
bun run check                  # lint, typecheck, unit, script and C++ tests
bun run check:ci               # generated-code check, check, package audit (the CI gate)
bun run codegen                # generate the Nitro bindings after a *.nitro.ts change
bun run example:ios            # run the example app on iOS
bun run example:android        # run the example app on Android
bun run example:test:ios       # on-device tests on an iOS simulator
bun run example:test:android   # on-device tests on an Android emulator
bun run release:preflight      # check:ci and both example builds. Local only.
```

CI runs `check:ci` on Linux. It does not build the example app; build and test on a simulator and an emulator before you open a pull request.

## Making a change

1. Create a branch.
2. Write a test that fails, then the change that makes it pass.
   - Parser behavior: add a case to `packages/nitro-markdown/src/__fixtures__/conformance-corpus.json`. `bun test` uses a mock parser, so only `bun run test:cpp` and the on-device tests prove parser behavior.
   - Rendering: add a unit test in `packages/nitro-markdown/src/__tests__`, and a case to a page of the Edge demo (`apps/example/src/edge-cases.ts`).
3. After a `*.nitro.ts` change, run `bun run codegen` and commit `nitrogen/generated`.
4. Run `bun run check:ci` and the on-device tests on both platforms.
5. Update `CHANGELOG.md` for a change that users can see, and the page in `docs` that describes it.

## Pull requests

Use the pull request template: one sentence, the breaking changes, and the changes that users can see.

## License

By contributing, you agree that your contributions are licensed under the MIT License.
