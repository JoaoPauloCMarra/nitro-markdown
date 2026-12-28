# Changelog

All notable changes to the **`nitro-markdown` package** are documented in this file: API, behavior, types, and native or runtime changes that affect consumers. Repo tooling, examples, and docs-only changes are left out.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Breaking changes are listed first in each release section.

Releases before `0.1.0` were published as [`react-native-nitro-markdown`](https://github.com/JoaoPauloCMarra/react-native-nitro-markdown/blob/main/CHANGELOG.md). This package continues from `react-native-nitro-markdown` `0.18.0`.

## [0.2.1] - 2026-12-28

### Breaking changes

- None.

### Added

- Support NitroUI 0.8 alongside 0.7. Keep the NitroUI packages and `nitro-links` on the same minor version and rebuild your app when upgrading.

## [0.2.0] - 2026-12-21

### Breaking changes

- The `nitro-ui-core` and `nitro-ui-renderer` peer range is now `>=0.7.0 <0.8.0` (was `>=0.3.0 <0.4.0`). Upgrade the NitroUI SDK packages to 0.7 together and rebuild both native apps. `nitro-core` stays at `1.0.0-alpha.nightly.137.gd4793c40b8b8` and React at `19.3.0`.
- `nitro-links` `>=0.7.0 <0.8.0` is a new required peer dependency: the built-in link handler uses its `Linking` module, which moved there from `nitro-ui-core`. Add it to the `dependencies` of your app (`bun add nitro-links@0.7`). The NitroUI CLI does not link a native module that is only a peer dependency of another package.
- `MarkdownViewStyle` no longer has `scaleZ`, because NitroUI 0.6 removed that style prop. Delete it from your styles.

### Changed

- Security fixes now go to `0.2.x` only. `0.1.x` is no longer a supported line in `SECURITY.md`.

### Fixed

- A virtualized `<Markdown>` no longer throws `ListDataSource has been released.` when React `<Activity>` hides it and shows it again, or after Fast Refresh.

## [0.1.1] - 2026-12-04

Breaking changes: None.

### Added

- The type `MarkdownViewStyle`, the type of the `style` prop of `<Markdown>` and of `MarkdownNodeStyle.style`.

### Changed

- The guides in the package are corrected. `SECURITY.md` lists the peer dependency ranges, RaTeX and the Android `kotlinx-serialization-json` download. The headless guide gives the errors of the AST helpers and says that a development build logs a native extraction failure with `console.error`. The API reference lists every exported type.
- The package description and keywords name iOS, Android and math.

## [0.1.0] - 2026-12-04

First release for [NitroUI](https://nitro-ui.com) apps. The md4c parser, AST, headless API, sessions and streaming are the same as in `react-native-nitro-markdown` `0.18.0`. The renderer is new.

### Breaking changes (from react-native-nitro-markdown 0.18.0)

- The package is now `nitro-markdown`. It needs `nitro-ui-renderer` and `nitro-ui-core` `0.3.x`, `nitro-core` `1.0.0-alpha.nightly.137.gd4793c40b8b8` and React `19.3.0`, as peer dependencies. React Native, Expo and `react-native-nitro-modules` are no longer used. Replace the imports `react-native-nitro-markdown` and `react-native-nitro-markdown/headless` with `nitro-markdown` and `nitro-markdown/headless`.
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
- `options.latexDelimiters`: with `math`, `\( … \)` is inline math and `\[ … \]` is display math, as OpenAI models write them. It is off by default. Code keeps its backslashes, source offsets stay valid, and delimiters that do not close stay text.
- GitHub alerts: a quote that starts with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` gets a title and an accent color. `theme.colors.alerts` sets the colors.
- An image inside a link (a badge) is a tappable image. Images next to each other share a row that wraps.
- `options.footnotes`: `[^1]` is a `footnote_reference` node and the notes that the text refers to come at the end in a `footnote_section` of `footnote_definition` nodes. The renderer draws a raised number and a numbered list of notes. A press on a reference gives `#footnote-<label>` (`FOOTNOTE_HREF_PREFIX`) to `onLinkPress`.
- `options.highlight`, `options.insert`, `options.superscript` and `options.subscript`: `==text==`, `++text++`, `^text^` and `~text~` are `highlight`, `insert`, `superscript` and `subscript` nodes. `theme.colors.highlight` sets the highlight color. All are off by default.
- `MarkdownTextRun.baseline` (`"normal"`, `"superscript"`, `"subscript"`) raises or lowers a run on its line.
- With `options.html`, the inline tags `<sub>`, `<sup>`, `<mark>`, `<kbd>`, `<code>`, `<b>`, `<strong>`, `<i>`, `<em>`, `<u>`, `<ins>`, `<s>` and `<del>` style the text between them.
- `definitionLists` prop: a line, then lines that start with `: `, draw as a bold term and indented definitions. Off by default.
- `emojiShortcodes(extra?)`: a plugin that draws `:rocket:` as its emoji. `DEFAULT_EMOJI_SHORTCODES` is its table.
- A trailing `{#id}` in a heading does not show.
- A right-to-left list item has its marker at the right, and a list inside it indents from the right.
- With `options.html`, a block of HTML draws as the Markdown it stands for: headings, paragraphs, lists, tables, quotes, code, rules, images and `<p align>`. Before, it showed as source. Scripts, styles and comments show nothing.
- With `options.html`, `<details>` is a summary line that shows and hides its content on a tap, with Markdown between the tags. New node types `details` and `details_summary`, and a `Details` renderer.
- With `options.html`, inline `<a href>` is a link, inline `<img>` shows its alt text, and an inline tag with no meaning shows its text and not its source.
- A press on a footnote reference opens the note under the text, after `onLinkPress`; return `false` to keep it closed.
- `alertTitles` prop: the titles of GitHub alerts in another language.
- Plain-text extraction leaves out a trailing `{#id}` of a heading.
- iOS: a tap within 10 points of a link counts as a tap on it, so a short link such as a footnote number can be pressed.
- Android: raised and lowered text in a text view with the natural line height is not clipped.
- `virtualization.followEnd`: a virtualized document keeps its end in view while it grows, as a chat does, until the user drags the list.
- The package holds its guides: `docs/` (API reference, Markdown support, theming, streaming, headless) and `llms.txt`, an index for AI assistants.

### Changed

- `defaultMarkdownTheme`, `darkMarkdownTheme` and `minimalMarkdownTheme` use one indigo palette. The light theme has text `#151735`, and links and accent `#3b3f8c`. The dark theme has a surface of `#151735`, text `#e4e6fa`, and links and accent `#a8aef0`. Text, links, list markers, alert titles and code have a contrast of 4.5:1 or more in both themes. To keep the earlier colors, pass them in `theme.colors`. Alert and code token colors did not change.
- `virtualize` renders top-level blocks in a native NitroUI `List` that fills its parent and scrolls.
- Tables fill the available width. Each column starts at the width of its longest word and on iOS never shrinks below it, so words do not break inside cells. The estimate adds the width of each letter of the system font, so a word with wide letters such as `m` or `W` fits too. It counts bold text and header text at the width of their wider letters, inline code at the width of the monospaced font, words joined by a no-break space as one word, and custom `styles.table_cell.layout` padding. When the columns do not fit, the table scrolls horizontally on iOS. On Android the table fits its width and long words can break, because NitroUI `ScrollView` cannot scroll sideways yet.
- `MarkdownTextView` throws a JS error for a run with a non-finite `fontSize` or `fontWeight`, or a `color` that is not `0xRRGGBBAA`, on iOS and Android.
- On iOS the text draws in a plain view, not a `UITextView`. A `UITextView` is used only for selectable text and for text taller than 4096 points.
- When text is added at the end of `Markdown`, only the blocks that changed render again (except with `astTransform`, `afterParse` plugins or `freezeAst`). An edit before the end can also render the blocks after it again. Before, every block rendered again.
- iOS: new text is laid out one time, at the width of its view. Before, it was also laid out at the width of the old text.
- iOS: text draws when it comes within one screen of the visible part of its scroll view. Text further away draws when a scroll or a layout change brings it near. Text that has drawn stays drawn when it scrolls away. A transform does not make far text draw: text that is more than one screen away when it first draws, and that a transform then moves near, stays blank until a scroll or a layout change. A snapshot of the whole content of a scroll view, for example with `layer.render(in:)`, shows that text blank.
- iOS: a formula image has the size of its bounds in whole device pixels and draws without resampling, so fraction bars and roots are sharp. Before, the text view scaled each image by a part of a pixel, which blurred it.
- An app that compiles `node_modules` with the React Compiler runs the package as published: each module with a component or a hook opts out with `"use no memo"`, because the package is memoized by hand.
- A re-render with the same text does not set the native text again.
- Android: a very long text (100,000 characters) no longer blocks the UI for tens of seconds on its first layout.
- Android: text keeps its lines when the layout makes a `MarkdownTextView` 1 pixel narrower than the text it measured. Before, a word that ended at the right edge moved to a line below the view and was cut off, for example the last word of a short label in a row, or of a line in a chat bubble with a `maxWidth`.
- A formula larger than 2048 points on iOS or 16384 pixels on Android, and TeX that does not parse, show as source text. Source longer than 2000 characters is cut.
- Table column widths count a formula as one word of about its drawn symbols.
- A display formula has space above it (`theme.spacing.m`), so it does not sit against a table above it.
- Android: a formula wider than its line fits again after the width changes (rotation).
- The parser decodes entities (`&amp;`, `&#169;`, `&#x1F600;`) in text, link URLs, titles and image alt text. Before, they came through as written. Code is not decoded, and an unknown name stays as written.
- A table can start on the line after a paragraph, with no blank line between them, when that line has as many cells as the delimiter row. A stream shows such a table row by row, like any other table.
- A bare URL ends before a dot that ends the sentence, keeps balanced parentheses in its path (`…/Markdown_(disambiguation)`), and may have `:` or a quote after it.
- `\|` inside inline code in a table cell is a pipe, as in GFM.
- `<br>` is a line break, with or without `options.html`. Without it the parser gives a `line_break` node, so headless users see the break too; `\<br>` and `<br>` in code stay text. With `options.html`, an HTML comment renders nothing.
- An image draws at its own size and shrinks to the width of its parent. Before, every image filled the width, so a small image was blurred. Inside a heading or a table cell an image shows as its alt text. Text next to an image in the same paragraph has no stray space.
- A block of text that starts with a Hebrew or Arabic letter starts at the right edge on iOS and Android. `textAlign: "left"` and `"right"` now mean the edges of the view on Android for right-to-left text too.
- Lists: the paragraphs of a loose item have space between them, the numbers of an ordered list end at one edge in a column sized to the widest number, and nesting stops indenting after five levels. Before, the text of a list 10 levels deep had no width left and did not show.
- Inline code in a heading scales with the heading. Before, it kept the body code size.
- Code blocks wrap long lines. The user can select and copy their text.
- Text follows the OS text size setting (Dynamic Type on iOS, font scale on Android), with the line height. A change of the setting while the app runs applies to text that is set after it.
- `MarkdownTextView` and `TextBlockView` take `selectable`.
- Links open through `Linking` from `nitro-ui-core`, with the same URL allowlist (`http:`, `https:`, `mailto:`, `tel:`, `sms:`).

[Unreleased]: https://github.com/JoaoPauloCMarra/nitro-markdown/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/JoaoPauloCMarra/nitro-markdown/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/JoaoPauloCMarra/nitro-markdown/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/JoaoPauloCMarra/nitro-markdown/releases/tag/v0.1.0
