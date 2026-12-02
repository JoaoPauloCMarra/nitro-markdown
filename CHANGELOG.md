# Changelog

All notable changes to the **`nitro-markdown` package** are documented in this file: API, behavior, types, and native or runtime changes that affect consumers. Repo tooling, examples, and docs-only changes are left out.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Breaking changes are listed first in each release section.

Releases before `0.1.0` were published as [`react-native-nitro-markdown`](https://github.com/JoaoPauloCMarra/react-native-nitro-markdown/blob/main/CHANGELOG.md). This package continues from `react-native-nitro-markdown` `0.18.0`.

## [0.1.0] - Unreleased

First release for [NitroUI](https://nitro-ui.com) apps. The md4c parser, AST, headless API, sessions and streaming are the same as in `react-native-nitro-markdown` `0.18.0`. The renderer is new.

### Breaking changes (from react-native-nitro-markdown 0.18.0)

- The package is now `nitro-markdown`. It needs `nitro-ui-renderer` `0.2.1`, `nitro-ui-core` `0.2.1`, `nitro-core` `1.0.0-alpha.nightly.137.gd4793c40b8b8` and React `19.3.0`. React Native, Expo and `react-native-nitro-modules` are no longer used. Replace the imports `react-native-nitro-markdown` and `react-native-nitro-markdown/headless` with `nitro-markdown` and `nitro-markdown/headless`.
- `styles.*` entries are `MarkdownNodeStyle` objects, not React Native styles. Text keys (`color`, `fontSize`, `fontWeight`, `fontStyle`, `fontFamily`, `lineHeight`, `textAlign`, `textDecorationLine`, `backgroundColor`) style the text. `layout` takes NitroUI Yoga layout, and `style` takes view styling (`background`, `borderColor`, `cornerRadius`). Move margins, padding and sizes into `layout`, and backgrounds and borders into `style`.
- `<Markdown style>` is now NitroUI view styling, and the new `layout` prop takes the container layout. Move React Native `ViewStyle` values into these two props.
- The `react-native-nitro-markdown/math` subpath and `mathRenderers` are removed. Math is built in: inline and display formulas are typeset by RaTeX (KaTeX-compatible) inside the native text view, so no extra package or renderer is needed. A custom `math_block` renderer can still replace display formulas.
- These exports are removed: `Heading`, `Paragraph`, `Link`, `InlineCode`, `List`, `HtmlBlock`, `HtmlInline`, `MathInline`, `MathBlock`, and the types `LatexMetrics`, `LatexMetricsReader`, `LatexViewComponent`, `LatexViewProps`. Use `NodeRenderer` and `TextBlockView` to draw default content in a custom renderer.
- Custom renderers for inline nodes (`text`, `bold`, `italic`, `strikethrough`, `link`, `code_inline`, `math_inline`, `line_break`, `soft_break`, `html_inline`) are no longer called inside a paragraph, heading, list item, table cell or block quote. Inline content in a block draws as runs of one native text view. Use `styles.link`, `styles.code_inline` and the other inline style keys instead.

### Added

- `MarkdownTextView`: a native view (TextKit on iOS, TextView on Android) that draws styled text runs, including links, with a fixed line height.
- `TextBlockView`, `NodeRenderer`, `useTextAttributes`, `pressLink`, `flattenInline`, `baseTextAttributes`, `applyTextStyle` and `plainTextBlock` for custom renderers that draw default text.
- Math typesetting with `options.math`: inline `$…$` and display `$$…$$` formulas draw with [RaTeX](https://github.com/erweixin/RaTeX) `0.1.16` and the KaTeX fonts, in headings, paragraphs, lists, links and table cells. A formula follows the text color and size (`styles.math_inline`, `styles.math_block`), sits on the text baseline, and scales down when it is wider than its line. TeX that does not parse shows as its source. RaTeX adds about 3.2 MB of native code per Android ABI and 0.5 MB of fonts.
- `MarkdownTextRun.math` (`"none"`, `"inline"`, `"display"`) and `displayMathBlock` for custom renderers that draw formulas.
- Style types `MarkdownNodeStyle`, `MarkdownTextStyle`, `MarkdownLayoutStyle` and `MarkdownFontWeight`.

### Changed

- `virtualize` renders top-level blocks in a native NitroUI `List` that fills its parent and scrolls.
- Tables fill the available width. Each column starts at the width of its longest word and on iOS never shrinks below it, so words do not break inside cells. The estimate counts the bold header text and custom `styles.table_cell.layout` padding. When the columns do not fit, the table scrolls horizontally on iOS. On Android the table fits its width and long words can break, because NitroUI `ScrollView` cannot scroll sideways yet.
- `MarkdownTextView` throws a JS error for a run with a non-finite `fontSize` or `fontWeight`, or a `color` that is not `0xRRGGBBAA`, on iOS and Android.
- On iOS the text draws in a plain view, not a `UITextView`. A `UITextView` is used only for selectable text and for text taller than 4096 points.
- A re-render with the same text does not set the native text again.
- Android: a very long text (100,000 characters) no longer blocks the UI for tens of seconds on its first layout.
- A formula larger than 2048 points on iOS or 16384 pixels on Android, and TeX that does not parse, show as source text. Source longer than 2000 characters is cut.
- Table column widths count a formula as one word of about its drawn symbols.
- Android: a formula wider than its line fits again after the width changes (rotation).
- Code blocks wrap long lines. The user can select and copy their text.
- Text follows the OS text size setting (Dynamic Type on iOS, font scale on Android), with the line height. A change of the setting while the app runs applies to text that is set after it.
- `MarkdownTextView` and `TextBlockView` take `selectable`.
- Links open through `Linking` from `nitro-ui-core`, with the same URL allowlist (`http:`, `https:`, `mailto:`, `tel:`, `sms:`).
