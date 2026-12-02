# AGENTS

## Workspace Map

- Bun workspace: `packages/nitro-markdown` (library) and `apps/example` (NitroUI example app).
- Native code:
  - C++ parser, session and bindings: `packages/nitro-markdown/cpp`.
  - Native text view: `packages/nitro-markdown/ios/HybridMarkdownTextView.swift` and `packages/nitro-markdown/android/src/main/java/com/margelo/nitro/markdown/HybridMarkdownTextView.kt`.
  - C++ tests: `packages/nitro-markdown/cpp-tests`.
- The package ships TypeScript source (`src`); there is no build step.

## Tooling

- Package manager: `bun`. Run dependency updates from the repo root, one at a time.
- Lint: `typescript-eslint` via root `eslint.config.js`. The root `typescript` dependency is the TS 6 API (`npm:@typescript/typescript6`) because typescript-eslint does not support TS 7; the workspaces typecheck with TS 7 `tsc`.
- Unit tests run with `bun test` from `packages/nitro-markdown` (its `bunfig.toml` preloads `src/__tests__/setup.ts`, which mocks the native modules and `nitro-ui-renderer`). Use `--isolate`.
- Scripts under `packages/nitro-markdown/scripts` that use `require` end in `.cjs`, because the package is `"type": "module"`.

## Commands

- `bun run check`: lint, typecheck, unit tests, script tests, C++ tests.
- `bun run check:ci`: `codegen:check`, `check`, `audit:package`. This is the Linux CI gate.
- `bun run release:preflight`: `check:ci` plus the iOS and Android example builds. Local only.
- `bun run example:ios` / `example:android`: run the example app.
- `bun run example:test:ios` / `example:test:android`: nitro-ui-harness tests in `apps/example/__tests__` on a simulator or emulator. Pass `--device <id>`.

## Generated Code

- Do not edit `packages/nitro-markdown/nitrogen/generated`. After a `*.nitro.ts` change, run `bun run codegen` and commit the output.
- Nitrogen writes to the path that the package `#nitro/*` import map names, so `codegen:check` runs it in place and restores the tree afterwards.
- Keep vendored md4c and the streaming C++ JSON writer. See `docs/native-libraries.md`.

## Native Code Patterns

- `HybridObject(TAG)` must be called in the most-derived C++ class constructor.
- `HybridMarkdownSession` guards its buffer with a `std::mutex`. Listeners are notified outside the lock.
- Native-to-JS callbacks are asynchronous. Tests must await them.
- Guard `static_cast<int>` from float or double against NaN and Inf.
- `MarkdownTextView` uses a fixed line height on both platforms. On Android, a `LineHeightSpan` sets it, because `TextView` line spacing skips the last line.

## Rendering

- Each run of inline nodes in a block becomes one `MarkdownTextView` (`render/text-runs.ts` flattens the nodes into runs). Custom renderers for inline nodes are not called inside a text block.
- Block views use NitroUI `layout` (Yoga) and `style` props. `styles.*` entries are `MarkdownNodeStyle`: text keys plus `layout` and `style`.
- Tables: columns start at their longest word and never shrink below it (`estimateWordWidths`). The rows sit in a row-direction `ScrollView` whose `ScrollViewContent` has `minWidth` set to the sum of the column minimums; without it Yoga fits the content to the parent and nothing scrolls. Android `ScrollView` is vertical-only (margelo/nitro-ui#904), so on Android the rows sit in a plain view and columns keep only `minColumnWidth`.
- `virtualize` renders top-level blocks in a NitroUI `List` that fills its parent.
- The default `document` renderer groups top-level blocks in wrapper views of 32 (`BLOCK_GROUP_SIZE` in `src/node-renderer.tsx`). Group from the first block; never switch a growing document between the flat and the grouped tree.
- iOS text: `MarkdownTextCanvas` draws the text with the same TextKit 1 stack that measures it (`MarkdownTextLayout`). It adds a `UITextView` child only for selectable text or text taller than 4096 pt. Do not go back to one `UITextView` per text view: creating and filling 300 of them cost about 140 ms (iPhone 17 Pro simulator: first render of the sample document 244 ms with `UITextView`, 67 ms without; footprint 106 MB against 83 MB).
- Android text: `MarkdownLabel.onMeasure` gives formulas the line width. Text layout costs about 10 µs per character on the emulator, and NitroUI measures a view more than once per pass, and before the first frame it measures at width 0. `MarkdownLabel` skips that measure: `TextView` would put one character on each line (26 s for 100,000 characters).
- The example Bench screen times 10 runs to the next frame (`mount_p50`, `append_p50`) for the sample document and a formula document with math on and off. Use it before and after a change to the render path.
- Math: a formula is a `MarkdownTextRun` with `math` set and the TeX in `text`. `MarkdownMathAttachment.swift` and `MarkdownMathSpan.kt` draw it with RaTeX inside the text view; only those two files import RaTeX. A paragraph with a formula lets its lines grow past the fixed line height. Keep the `RaTeX` pin in `Package.swift` and `android/nitro-ui.gradle` on the same version.
- Text sizes and line heights follow the OS text size in the native view (`UIFontMetrics` on iOS, `sp` on Android). JS layout does not know the scale, and a native view cannot ask NitroUI for a layout pass, so a live change applies to text set after it.
- Pipeline order for `Markdown`: `beforeParse` plugins (by `priority`, descending) -> parse or `sourceAst` -> `afterParse` plugins -> `astTransform` -> render. `onError` receives `(error, phase, pluginName?)` and does not abort the pipeline.

## Streaming

- `MarkdownStream` batches updates via `updateStrategy` (`"raf"` or `"interval"`). Avoid per-token UI updates.
- `MarkdownSession` listeners are range-based (`from`, `to`). `reset(text)` replaces the buffer; `replace(from, to, text)` is partial.
- If any plugin uses `beforeParse`, incremental AST reuse is disabled.
- `streaming` routes stream parses through the native `parseStreamView`, which hides unfinished parts of the last block (`cpp/core/StreamBoundary`, `StreamFilter`, `StreamView`).
- `cpp/core/Stream{Text,Boundary,Filter}` are ported from enriched-markdown (MIT). Keep the attribution headers and `THIRD_PARTY_NOTICES.md` in sync.
- `cpp/repair` is copied from enriched-markdown (a C++ port of remend, Apache-2.0). Do not edit it. Put nitro-specific behavior in `cpp/core/StreamView.cpp`.

## Tests on Devices

- The harness API is `render`, `waitFor`, `spyOn`, `fn`; there are no module mocks. Spy on prototypes, for example `spyOn(ListDataSource.prototype, 'replaceData')`.
- The harness root clips children to the window height. Measure tall content inside `ScrollView` / `ScrollViewContent`.
- Keep `List` tests at a few thousand points of height. A very tall `List` binds every row on the UI thread and can drop the harness connection.

## Documentation

- Update `CHANGELOG.md` for consumer-visible changes. PR and release descriptions follow the workspace `AGENTS.md` section "PR And Release Descriptions".
- Keep `README.md` and `apps/example` in sync with API changes. Keep paths repo-relative.
- Web is not supported. Do not add a web entry without a real implementation.
