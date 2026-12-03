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
- NitroUI (`nitro-ui-core`, `nitro-ui-renderer`), `nitro-core` and React are peer dependencies of the package, so an app keeps one NitroUI runtime. The package `devDependencies` and `apps/example` pin the tested versions. Move them together, keep `nitro-core` at the version that NitroUI pins, and change the peer ranges only after the gates pass on the new version.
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

## Parser

- `cpp/core/NitroMD4CParser.cpp` is the only caller of the parser engine. It decodes entities (`cpp/core/Entities`, table in `cpp/nitromd/nitromd_entity.c`) and unescapes `\|` in code spans inside table cells.
- `options.latexDelimiters`: `cpp/core/MathDelimiters` rewrites matched `\( … \)` to `0x01 $ … $ 0x01` and `\[ … \]` to `$$ … $$` in a copy of the input before the parse. Each delimiter keeps its two bytes, so source offsets stay valid. The text callbacks undo the rewrite for code, TeX, HTML and for delimiters the engine did not read as math (`appendInputText`). Do not change the length of the input in a pre-pass.
- Without `options.html` the wrapper turns a `<br>` in text into a `line_break` node (`appendTextWithBreakTags`). With it, the tag is an `html_inline` node that `flattenInline` draws as a line break.
- `footnotes`, `highlight`, `insert`, `superscript` and `subscript` are engine flags, off by default. A `footnote_reference` is a leaf with the label in `content` and the number in `start`; a `footnote_definition` has the number in `start` and the label in `title`.
- Inline HTML tags that style text (`INLINE_TAGS` in `src/render/text-runs.ts`) are applied at the text leaves from a stack in the flatten context, so a nested span does not apply a tag twice.
- The engine fork has local changes for GFM tables after a paragraph, autolink ends, the math sentinel and scripts without whitespace. `cpp/nitromd/UPSTREAM.md` lists them; re-apply them on a sync.
- `cpp/core/StreamFilter.cpp` finds the head row of a table inside a paragraph (`tableStart`), so a stream shows a table that follows prose row by row.
- Parser behavior is tested with the real engine in `bun run test:cpp` (`src/__fixtures__/conformance-corpus.json`) and on devices (`apps/example/__tests__/edge-cases.harness.tsx`). `bun test` uses a mock parser: it cannot prove parser behavior.

## Rendering

- Each run of inline nodes in a block becomes one `MarkdownTextView` (`render/text-runs.ts` flattens the nodes into runs). Custom renderers for inline nodes are not called inside a text block.
- Block views use NitroUI `layout` (Yoga) and `style` props. `styles.*` entries are `MarkdownNodeStyle`: text keys plus `layout` and `style`.
- Tables: columns start at their longest word and never shrink below it (`estimateWordWidths`). A word is as wide as the sum of its glyphs (`GLYPH_EM`: SF Pro and Roboto widths in a few classes); a glyph of inline code is 0.61 em, the system monospaced fonts. A bold glyph counts 1.1 times its class (`BOLD_GLYPH_SCALE`: SF Pro bold at 14 pt is up to 1.094 times; Roboto bold is not measured), and bold text in a header cell takes the larger of that scale and the header scale, not both. One width of 0.6 em for every glyph broke "gamma" on an iPhone, which is 0.68 em per glyph. Words joined by a no-break space are one word. A formula is a piece of its own: a line can break before and after it, as at any inline object. The rows sit in a row-direction `ScrollView` whose `ScrollViewContent` has `minWidth` set to the sum of the column minimums; without it Yoga fits the content to the parent and nothing scrolls. Android `ScrollView` is vertical-only (margelo/nitro-ui#904), so on Android the rows sit in a plain view and columns keep only `minColumnWidth`.
- `virtualize` renders top-level blocks in a NitroUI `List` that fills its parent. With `virtualization.followEnd` the list gets one more row of type `end` and anchors it at the trailing edge (`anchorItem`). The key of that row never changes: an anchor on the last block would change with every new block and pull a user who scrolled up back down.
- The default `document` renderer groups top-level blocks in wrapper views of 32 (`BLOCK_GROUP_SIZE` in `src/node-renderer.tsx`). Group from the first block; never switch a growing document between the flat and the grouped tree.
- iOS text: `MarkdownTextCanvas` draws the text with the same TextKit 1 stack that measures it (`MarkdownTextLayout`). It adds a `UITextView` child only for selectable text or text taller than 4096 pt. Do not go back to one `UITextView` per text view: creating and filling 300 of them cost about 140 ms (iPhone 17 Pro simulator: first render of the sample document 244 ms with `UITextView`, 67 ms without; footprint 106 MB against 83 MB).
- iOS text layout runs one time per text: `MarkdownTextLayout.text` takes the layout manager off the storage while it sets new text, because an attached manager lays the text out at once, at the old width. `MarkdownTextLayer` (`ios/MarkdownLazyDisplay.swift`) draws a canvas only when it is within one screen of the visible part of its scroll views. Only the layer decides near or far (`displayRequested`), and the canvas keeps the result in one closed state (`DisplayState`). A waiting canvas decides again on a scroll, on a change of bounds or content size of one of its scroll views (`MarkdownScrollWatcher`), and on a move to another window or superview. The layout engine sets the frame of a view before the frames of its children, so the content size changes before the canvases move: the watcher queues one test for the next task of the main queue (its closed state `Test`: `done` or `queued`). NitroUI sets all frames of a commit in one main-queue task, and a `List` moves its cells in the layout pass that changes its content size, so that task sees the canvases where they end. The scroll view owns its watcher; a canvas holds its watchers weakly. NitroUI resizes a view through `bounds`, so the bounds observer sees every resize. A check skips a canvas out of the window: a `List` keeps the cells it takes out, and their canvases ask again when they move back in. Not watched: a move of an ancestor to another parent, a transform of an ancestor, and content that moves inside its scroll view with no change of content size (a block shrinks and another grows by the same height in one pass). A snapshot of the whole content (`layer.render(in:)`, `drawHierarchy`) shows far text blank. `prepareToDraw` keeps the measured layout when the frame differs from the measured width by less than 1 pt, so a centered or right-aligned line can sit up to 1 pt off.
- `Markdown` keeps the unchanged nodes of its last parse (`reuseStableAstNodes`), so when text is added at the end of `children` only the blocks that changed render again. It matches nodes by position and, when the parse keeps source offsets, by offset, so an edit before the end can render the blocks after it again. It does not do this with `sourceAst` (that path has its own reuse), `astTransform`, `afterParse` plugins or `freezeAst`, because those paths copy the AST.
- Every package module with a component or a hook starts with `"use no memo"`. Apps do not compile `node_modules` with the React Compiler, but the example compiles the workspace source, so without the directive the example would run other code than apps do. The package is memoized by hand.
- Android text: `MarkdownLabel.onMeasure` gives formulas the line width. Text layout costs about 10 µs per character on the emulator, and NitroUI measures a view more than once per pass, and before the first frame it measures at width 0. `MarkdownLabel` skips that measure: `TextView` would put one character on each line (26 s for 100,000 characters). In the view pass NitroUI measures each label again at its frame width, which is whole pixels and can be 1 px more than the measured width, so `TextView` makes a second layout: in the Bench doc case 130 of 328 layouts per run, 1.8 ms per run on the emulator (2026-12-02). Keeping the first layout can save no more than that, so the package does not do it. A measure without the padding change made almost the same number of layouts in the same time.
- The example Bench screen runs each case 20 times: it mounts the document on an empty screen, then appends a paragraph. It shows the first mount, and p50 and p90 of the other mounts and of the appends, each as `commit` (time until the views exist) and `frame` (time until the next frame). The cases are the sample document, a formula document with math on and off, and the 10 Edge pages that use the default parser options (`ALL_EDGE_CASES`). During a run the backdrop stops and hides its forms (`HoldBackdrop`): they move on the UI thread, and drawing them costs time even when they stand still (Galaxy S24 Ultra, Android 17, 2026-12-03, forms drawn as box shadows: a doc append took 38 ms with the still forms drawn and 6 ms without them). After each step the screen waits one more frame (`settle`): on iOS, Core Animation draws a commit after the frame callback, so without the wait that drawing counts in the next step. Use the screen before and after a change to the render path, on a Release build.
- Math: a formula is a `MarkdownTextRun` with `math` set and the TeX in `text`. `MarkdownMathAttachment.swift` and `MarkdownMathSpan.kt` draw it with RaTeX inside the text view; only those two files import RaTeX. A paragraph with a formula lets its lines grow past the fixed line height. On iOS the bounds and the bitmap of a formula are whole device pixels from one scale, and `MarkdownTextCanvas.draw` turns image interpolation off; without both, Core Graphics resamples every formula and blurs it. Keep the `RaTeX` pin in `Package.swift` and `android/nitro-ui.gradle` on the same version.
- Text sizes and line heights follow the OS text size in the native view (`UIFontMetrics` on iOS, `sp` on Android). JS layout does not know the scale, and a native view cannot ask NitroUI for a layout pass, so a live change applies to text set after it.
- Images: an `image` node is a block. `renderChildren` in `src/node-renderer.tsx` puts images next to each other, and links that hold only images, in one wrapping row (`MediaRow`); `MediaContext` gives an image its link. In a text block (a heading, a table cell, a link with text) `flattenInline` draws an image as its alt text. An image draws at its pixel size as points with `maxWidth: "100%"`.
- Text direction: `TextBlockView` sets `textAlign` to `"right"` when the first letter of the block is Hebrew or Arabic (`isRtlText`). `"left"` and `"right"` are edges of the view on both platforms: Android uses `Gravity.LEFT` and `Gravity.RIGHT`, because `START` and `END` follow the direction of each paragraph.
- Lists: `ListLevelContext` and `ListMarkerColumnContext` are contexts of numbers, so an unchanged value re-renders no item. Past `MAX_LIST_INDENT_LEVELS` a nested list has a negative left margin of its parent's marker column. Do not replace them with one object context.
- HTML (`options.html`): `src/utils/html-to-ast.ts` turns an `html_block` into Markdown nodes, which draw through `renderChildren`. It never throws, reads nesting deeper than 32 as flat, and drops scripts and styles. `src/utils/html-details.ts` joins a `<details>` that spans sibling blocks into one `details` node; `renderChildren` and the `document` case call it, and it keeps its result per children array. Do not move it into the parse pipeline: incremental AST reuse depends on the parser's node identity.
- Footnote notes: the `document` case gives `FootnoteNoteContext` a function that draws a note by label. `TextBlockView` opens the note under its text on a press of a reference, because NitroUI has no scroll command.
- iOS link taps test the tap point and 8 points 10 pt around it (`tapOffsets`). A raised footnote number is about 6 pt wide.
- `src/render/block-model.ts` holds the pure rules of the block renderers (image links, GitHub alerts, marker width, loose items, HTML comments, definition lists, heading ids). Keep new rules there, with unit tests.
- Pipeline order for `Markdown`: `beforeParse` plugins (by `priority`, descending) -> parse or `sourceAst` -> `afterParse` plugins -> `astTransform` -> render. `onError` receives `(error, phase, pluginName?)` and does not abort the pipeline.

## Streaming

- `MarkdownStream` batches updates via `updateStrategy` (`"raf"` or `"interval"`). Avoid per-token UI updates.
- `MarkdownSession` listeners are range-based (`from`, `to`). `reset(text)` replaces the buffer; `replace(from, to, text)` is partial.
- If any plugin uses `beforeParse`, incremental AST reuse is disabled.
- `streaming` routes stream parses through the native `parseStreamView`, which hides unfinished parts of the last block (`cpp/core/StreamBoundary`, `StreamFilter`, `StreamView`).
- `cpp/core/Stream{Text,Boundary,Filter}` are ported from enriched-markdown (MIT). Keep the attribution headers and `THIRD_PARTY_NOTICES.md` in sync.
- `cpp/repair` is copied from enriched-markdown (a C++ port of remend, Apache-2.0). Do not edit it. Put nitro-specific behavior in `cpp/core/StreamView.cpp`.

## Tests on Devices

- The Edge demo of the example (`apps/example/src/edge-cases.ts`) has one page per group of edge cases, and each page can stream in 7-character chunks. `edge-cases.harness.tsx` parses, renders and streams every page. Add a new case to a page there, and to the conformance corpus when the parser decides it.
- Do not poll the app (`wait` for a text, a snapshot) while the Bench screen runs: reading the accessibility tree of 300 text views blocks the UI thread and adds 200 ms outliers to `mount_p90`.
- The harness API is `render`, `waitFor`, `spyOn`, `fn`; there are no module mocks. Spy on prototypes, for example `spyOn(ListDataSource.prototype, 'replaceData')`.
- The harness root clips children to the window height. Measure tall content inside `ScrollView` / `ScrollViewContent`.
- Keep `List` tests at a few thousand points of height. A very tall `List` binds every row on the UI thread and can drop the harness connection.

## Documentation

- Update `CHANGELOG.md` for consumer-visible changes.
- A PR body and a GitHub release description use the same short text, in the format of `.github/pull_request_template.md`: one sentence of 25 words or fewer, `### Breaking changes` (each with its migration, or `- None.`), `### Changes` (8 bullets or fewer, one user-visible change per line), and a link to the CHANGELOG. Keep it under 25 lines, in plain words, with no file paths, internal function names or test details.
- Keep `README.md` and `apps/example` in sync with API changes. Keep paths repo-relative.
- `docs/README.md` is the index of the guides. `docs/api.md` follows the exported types: update it with every change to a prop, an option, a node type or an export. `docs/markdown-support.md` lists what each construct does; `docs/theming.md` lists the theme tokens and the palette.
- `llms.txt` is the index for AI assistants. Add a new page to it, to `docs/README.md` and to the README table.
- `scripts/audit-doc-contracts.test.ts` checks every relative link and heading anchor of the pages in its `DOC_PAGES` list. Add a new page to that list.
- The package ships `llms.txt` and `docs/`. A new page needs an entry in `packages/nitro-markdown/scripts/sync-package-docs.cjs` and in `expectedFiles` of `scripts/publish.js`.
- Built-in themes use the indigo ramp at the top of `src/theme.ts`. `theme.test.ts` holds text, links and code at a contrast of 4.5:1 or more; do not lower it.
- The example app opens on an index of tiles, one per demo, and shows one demo at a time (`Route` in `apps/example/src/App.tsx`). It has one dark indigo theme (`apps/example/src/ui.tsx`): pass `darkMarkdownTheme` to every `Markdown` there. `Enter`, `usePress` and the forms of `Backdrop` set transforms and opacity on the native view and never through `style`, because a later render would apply a `style` value again. The backdrop draws each light and form as one tinted image of a blurred shape (`apps/example/src/assets/glow-*.png`). `apps/example/scripts/glow-images.ts` draws these images from `apps/example/src/glow-geometry.ts`; run it after a change there. Do not go back to NitroUI box shadows for the backdrop. On an API 37 emulator at 1440 × 3120 (2026-12-03), the box shadows of the backdrop were gone after the app came back from the background: Android drops the display lists of the shadows, and NitroUI `BoxShadowRenderer.update` does not record them again while their geometry stays the same (margelo/nitro-ui#1038, fix in margelo/nitro-ui#1046). On the same emulator the index drew frames in 32 ms at p50 with 464 MB of GPU render targets with shadows, and in 21 ms with 271 MB with the images; the GPU time per frame was about the same (17 and 18 ms). `Type` and `Label` draw with `MarkdownTextView`, because NitroUI `Text` has no font family and no weight above bold.
- Web is not supported. Do not add a web entry without a real implementation.
