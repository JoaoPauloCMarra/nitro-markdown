# nitro-markdown

[![CI](https://github.com/JoaoPauloCMarra/nitro-markdown/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/JoaoPauloCMarra/nitro-markdown/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-3b3f8c.svg)](LICENSE)
![Platforms: iOS and Android](https://img.shields.io/badge/platforms-iOS%20%7C%20Android-6b6fd0.svg)

Native Markdown parsing and rendering for [NitroUI](https://nitro-ui.com) apps on iOS and Android.

<p align="center">
  <img src="docs/assets/ios-index.png" alt="The index of the example app on an iPhone 17e, with its eight demos" width="300" />
  &nbsp;&nbsp;
  <img src="docs/assets/android-index.png" alt="The index of the example app on a Galaxy S24 Ultra" width="300" />
</p>

<p align="center"><sub>The example app in <code>apps/example</code>, Release builds on an iPhone 17e (left) and a Galaxy S24 Ultra (right).</sub></p>

A C++ parser (a vendored [md4c](https://github.com/mity/md4c) fork) builds the AST. Each paragraph, heading and table cell draws as one native text view: TextKit on iOS, `TextView` on Android.

- **CommonMark and GitHub Flavored Markdown**: tables, task lists, strikethrough, autolinks, alerts.
- **Math**: inline and display formulas, typeset in the native text view. No extra package.
- **Streaming** for LLM and chat output: a native session buffer, stable AST node reuse, and unfinished blocks held back.
- **Extensions**, off by default: footnotes, highlight, insert, superscript, subscript and safe HTML are parser options. Definition lists use the `definitionLists` prop. Emoji shortcodes use the `emojiShortcodes` plugin.
- **Headless API**: the AST and plain text without the renderer.
- **Themes, per-node styles and custom block renderers.**
- **Large documents** render in a native `List`.

> Status: Starting with `0.2.1`, you can use NitroUI `0.7.x` or `0.8.x`. Expect breaking changes on minor versions.

## Contents

- [Install](#install)
- [Quick start](#quick-start)
- [Performance](#performance)
- [Streaming](#streaming)
- [Headless parsing](#headless-parsing)
- [Parser options](#parser-options)
- [Theming and styles](#theming-and-styles)
- [Custom renderers](#custom-renderers)
- [Links and images](#links-and-images)
- [Large documents](#large-documents)
- [Errors](#errors)
- [Known gaps](#known-gaps)
- [Documentation](#documentation)
- [Migrating from react-native-nitro-markdown](#migrating-from-react-native-nitro-markdown)
- [Development](#development)

## Install

```bash
bun add nitro-markdown nitro-links@0.8
```

For a NitroUI 0.7 app, use `nitro-links@0.7` instead. Keep all NitroUI packages on the same minor version. Then build the native app again (`nitro-ui ios`, `nitro-ui android`), so that the native module links.

NitroUI, `nitro-links`, `nitro-core` and React are peer dependencies. The package uses the copies in your app, so the app keeps one NitroUI runtime.

| Requirement | Version |
| --- | --- |
| `nitro-ui-renderer`, `nitro-ui-core` | `0.7.x` or `0.8.x` |
| `nitro-links` | `0.7.x` or `0.8.x` |
| `nitro-core` | `1.0.0-alpha.nightly.137.gd4793c40b8b8` |
| `react` | `19.3.0` |
| Platforms | iOS and Android. Web is not supported. |

Each NitroUI release depends on one exact `nitro-core` build, and the native code of this package is generated against that build. NitroUI 0.7.0 and 0.8.0 use the build in the table. If a later release moves to another build, use a release of this package that lists that build.

## Quick start

```tsx
import { Markdown } from "nitro-markdown";

export function Article() {
  return (
    <Markdown options={{ gfm: true, math: true }} onError={(error) => console.error(error)}>
      {"# Hello\n\nThis is **native** markdown."}
    </Markdown>
  );
}
```

`<Markdown>` has the height of its content. Put it in a NitroUI `ScrollView`, or pass `virtualize` for a long document (see [Large documents](#large-documents)).

The props you will use most:

| Prop | Use |
| --- | --- |
| `children` | The Markdown string. |
| `options` | [Parser options](#parser-options): `gfm`, `math`, `html`, `footnotes` and others. |
| `theme`, `styles`, `stylingStrategy` | [Colors, spacing and per-node styles](#theming-and-styles). |
| `renderers` | [Custom block renderers](#custom-renderers). |
| `onLinkPress` | Handle a press on a link. Return `false` for a link that you handle. |
| `onError` | Receives `(error, phase, pluginName?)`. The document shows `errorText`. |
| `highlightCode` | `true` for the built-in code highlighter, or your own function. |
| `virtualize` | Render the blocks in a native `List`. |

All props are in the [API reference](docs/api.md#markdown).

## Performance

The Bench screen of the example app times the render path on a device. Each case mounts the document on an empty screen 20 times and appends one paragraph after each mount. The numbers come from Release builds.

| iPhone 17e | Galaxy S24 Ultra |
| :---: | :---: |
| <img src="docs/assets/ios-bench-doc.png" alt="Bench results for the doc case on an iPhone 17e" width="360" /> | <img src="docs/assets/android-bench-doc.png" alt="Bench results for the doc case on a Galaxy S24 Ultra" width="360" /> |

| Case | Document |
| --- | --- |
| doc | The sample document: 6,542 characters of headings, lists, tables, code, images and formulas. |
| math | 100 formulas in 4,292 characters: 40 paragraphs with 2 inline formulas each, and 20 display formulas. |
| math&nbsp;off | The same text with `math: false`, so the formulas show as TeX source. |
| edge | The 10 pages of the Edge demo that use the default parser options: 6,976 characters. |

Each cell is `commit / frame` in milliseconds. Both times start at the frame callback that starts the mount or the append:

- **commit**: until React commits and the native views exist.
- **frame**: until the first frame callback after the commit.
- **first** is the first mount. **p50** and **p90** are over the other 19 mounts, and over the 20 appends.
- **parse**: the mean time of one `parseMarkdownWithOptions` call on the document.

**iPhone 17e**, iOS 27.2.1, 60 Hz:

| Case | Mount first | Mount p50 | Mount p90 | Append p50 | Append p90 | Parse |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| doc | 62.0 / 83.5 | 26.9 / 33.6 | 28.6 / 37.1 | 1.5 / 16.7 | 1.6 / 16.8 | 1.34 |
| math | 37.0 / 83.4 | 28.2 / 34.1 | 29.8 / 36.8 | 3.2 / 16.7 | 3.6 / 16.8 | 0.54 |
| math off | 25.3 / 33.3 | 25.7 / 33.4 | 27.1 / 33.4 | 2.7 / 16.7 | 3.2 / 16.7 | 0.27 |
| edge | 71.5 / 83.4 | 28.5 / 50.0 | 29.6 / 50.1 | 1.6 / 16.7 | 1.7 / 16.7 | 1.07 |

**Galaxy S24 Ultra**, Android 17, 120 Hz:

| Case | Mount first | Mount p50 | Mount p90 | Append p50 | Append p90 | Parse |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| doc | 191.1 / 192.7 | 41.7 / 41.8 | 51.7 / 51.8 | 14.3 / 16.7 | 17.9 / 25.1 | 1.20 |
| math | 95.7 / 96.3 | 32.1 / 33.6 | 37.0 / 37.3 | 12.9 / 16.5 | 16.4 / 16.9 | 0.37 |
| math off | 30.8 / 31.0 | 31.1 / 33.2 | 36.6 / 36.9 | 11.2 / 12.4 | 16.8 / 20.4 | 0.20 |
| edge | 146.9 / 147.6 | 72.8 / 73.0 | 79.3 / 79.5 | 16.0 / 19.0 | 18.2 / 22.0 | 1.52 |

- Without `astTransform`, `afterParse` plugins or `freezeAst`, an append renders only the new paragraph. The other blocks keep their native views.
- On iOS, Core Animation draws the text after the frame callback, so the draw time is in neither column.
- The example app hides the moving shapes of its background during a run.
- On the Galaxy S24 Ultra the times change from run to run. A second doc run gave a mount p50 of 37.9 / 39.7 and an append p50 of 10.3 / 15.2.

<details>
<summary>Screenshots of the math, math off and edge cases</summary>

| iPhone 17e | Galaxy S24 Ultra |
| :---: | :---: |
| <img src="docs/assets/ios-bench-math.png" alt="Bench results for the math case on an iPhone 17e" width="360" /> | <img src="docs/assets/android-bench-math.png" alt="Bench results for the math case on a Galaxy S24 Ultra" width="360" /> |
| <img src="docs/assets/ios-bench-math-off.png" alt="Bench results for the math off case on an iPhone 17e" width="360" /> | <img src="docs/assets/android-bench-math-off.png" alt="Bench results for the math off case on a Galaxy S24 Ultra" width="360" /> |
| <img src="docs/assets/ios-bench-edge.png" alt="Bench results for the edge case on an iPhone 17e" width="360" /> | <img src="docs/assets/android-bench-edge.png" alt="Bench results for the edge case on a Galaxy S24 Ultra" width="360" /> |

</details>

To measure a change, run a Release build and open Bench:

```bash
bun run example:android --device <adb-serial> --release
```

`bun run example:ios --device <UDID> --release` runs on a simulator only. For an iPhone, build the `NitroUI` scheme of `apps/example/ios/NitroUI.xcodeproj` in the Release configuration with your signing team.

## Streaming

```tsx
import { useEffect } from "react";
import { MarkdownStream, useMarkdownSession } from "nitro-markdown";

type Props = { subscribe: (onToken: (token: string) => void) => () => void };

export function StreamingMessage({ subscribe }: Props) {
  const session = useMarkdownSession();
  useEffect(() => subscribe((token) => session.getSession().append(token)), [session, subscribe]);
  return <MarkdownStream session={session} streaming updateStrategy="raf" />;
}
```

- `MarkdownStream` collects the updates of one frame and renders them together.
- With `streaming`, a last block that has not finished arriving (a table row, an image line, an open `$$` block) is held back. Open inline syntax such as `**bold` shows as the finished text will.
- Set `streaming` to `false` when the stream ends.
- `virtualize virtualization={{ followEnd: true }}` keeps the newest text in view, as a chat does, until the user drags the list.
- A failed update calls `onError(error, "parse")` and keeps the last valid render.
- Session ranges are JavaScript UTF-16 units. An index inside a surrogate pair fails with `invalid_range`.

See the [streaming guide](docs/streaming.md).

## Headless parsing

```ts
import { extractPlainText, parseMarkdown, parseMarkdownWithOptions } from "nitro-markdown/headless";

const ast = parseMarkdown("# Title");
const lean = parseMarkdownWithOptions("Inline $x^2$", { math: true, sourceOffsets: false });
const text = extractPlainText("Hello **world**"); // "Hello world"
```

The headless entry does not import the renderer. It still needs the native module, so it does not run on Node.js or on the web. Parser functions throw `MarkdownError`.

To parse one time and render many times, give the AST to the component:

```tsx
<Markdown sourceAst={ast}>{"# Title"}</Markdown>
```

With `sourceAst`, `beforeParse` plugins do not run, because the parse is done. `afterParse` plugins and `astTransform` still run. `<Markdown>` also keeps its own parse cache by input and options; `parseCache={false}` turns it off.

See the [headless guide](docs/headless.md).

## Parser options

Pass these in `options`. All are `false` by default, except where the table shows a default.

| Option | Effect |
| --- | --- |
| `gfm` | Tables, task lists, strikethrough and autolinks. |
| `math` | `$…$` is inline math and `$$…$$` is display math. |
| `latexDelimiters` | With `math`: also `\( … \)` and `\[ … \]`, as OpenAI models write math. |
| `html` | A safe subset of HTML draws as the Markdown it stands for. Nothing in it runs. |
| `footnotes` | `[^1]` references and `[^1]: note` definitions. |
| `highlight`, `insert` | `==text==` and `++text++`. |
| `superscript`, `subscript` | `^text^` and `~text~`. |
| `sourceOffsets` | Default `true`. Each node has `beg` and `end` positions in the source. |
| `maxInputLength` | Default and upper limit: 10,485,760 UTF-8 bytes. |
| `freezeAst` | Freeze the nodes of the AST. |

What each Markdown construct does, with the edge cases, is in [Markdown support](docs/markdown-support.md).

## Theming and styles

```tsx
import { Markdown, darkMarkdownTheme, type NodeStyleOverrides } from "nitro-markdown";

const styles: NodeStyleOverrides = {
  heading: { color: "#a8aef0", fontWeight: 800, layout: { marginTop: 12 } },
  paragraph: { lineHeight: 26 },
  link: { color: "#f4f5ff", textDecorationLine: "underline" },
  code_inline: { color: "#151735", backgroundColor: "#a8aef0" },
  code_block: { style: { cornerRadius: 0, background: "#0e1028" } },
};

<Markdown theme={darkMarkdownTheme} styles={styles} highlightCode>
  {content}
</Markdown>;
```

- `theme` sets colors, spacing, font sizes, font families and radii. You pass only the keys that you change.
- `defaultMarkdownTheme` (light) and `darkMarkdownTheme` use one indigo palette. `minimalMarkdownTheme` has no spacing and no surfaces.
- `styles` sets one node type. Text keys style the text. `layout` (NitroUI layout) and `style` (background, border color, corner radius) go to the view of the block.
- `stylingStrategy="minimal"` starts from the minimal theme.

See the [theming guide](docs/theming.md) for every token and the palette.

## Custom renderers

```tsx
import { Text, View } from "nitro-ui-renderer";
import { Markdown, type CustomRenderers } from "nitro-markdown";

const renderers: CustomRenderers = {
  heading: ({ children, level }) => (
    <View layout={{ marginVertical: 8, padding: 12 }} style={{ background: "#f1f2fd", cornerRadius: 12 }}>
      <Text color="#5a5e96" fontSize={11}>{`H${level}`}</Text>
      {children}
    </View>
  ),
};

<Markdown renderers={renderers}>{content}</Markdown>;
```

A renderer receives `node`, `children`, `Renderer` and the fields of its node type (`level`, `href`, `url`, `alt`, `language`, `ordered`, `checked`). Return `undefined` to use the default renderer for that node.

Custom renderers apply to block nodes: `document`, `heading`, `paragraph`, `blockquote`, `list`, `list_item`, `task_list_item`, `code_block`, `table`, `image`, `horizontal_rule`, `math_block`, `html_block`, `details`, `footnote_section` and `footnote_definition`.

Inline nodes inside a block of text (`text`, `bold`, `italic`, `link`, `code_inline`, `math_inline` and the others) draw as runs of one native text view. Their renderers are not called there. Style them with `styles`.

## Links and images

- The built-in link handler opens only `http:`, `https:`, `mailto:`, `tel:` and `sms:` URLs, through `Linking` from `nitro-links`.
- `onLinkPress` receives the original href, which is not validated. Return `false` for a link that you handle. Return `true` or nothing, and the validated handler opens it.
- Remote images load by default. For content that you do not trust, set `imageOptions={{ remoteImages: "deny" }}` or `imageOptions={{ allowedHosts: ["example.com"] }}`.
- An image draws at its own size and shrinks to the width of its parent. It shows its alt text while it loads and when it fails.
- Raw HTML becomes AST nodes only with `options.html`. It never runs.

See the [security policy](SECURITY.md).

## Large documents

```tsx
<View layout={{ flex: 1 }}>
  <Markdown virtualize>{longDocument}</Markdown>
</View>
```

`virtualize` renders the top-level blocks in a native `List` that fills its parent and scrolls. Use it when the Markdown is the main scroll container. `virtualize="auto"` turns it on only for a document of `virtualizationMinBlocks` (default 40) or more top-level blocks.

## Errors

Parser, session and render failures throw or report a `MarkdownError` with stable `code` and `source` fields. `<Markdown>` calls `onError(error, phase, pluginName?)` and shows `errorText`, not an empty document. Input above `options.maxInputLength` fails with `input_too_large`. The codes are in the [API reference](docs/api.md#errors).

## Known gaps

- Text follows the OS text size setting. A change of the setting while the app runs applies only to text that is set after it.
- Custom renderers for inline nodes are not called inside a block of text (see [Custom renderers](#custom-renderers)).
- HTML is a subset. CSS (`style`, `class`), forms, `colspan`, `rowspan` and embedded media (`<video>`, `<iframe>`, `<svg>`) are not drawn. Their text shows.
- A press on a footnote reference opens the note under the text. It does not scroll to the notes at the end, because NitroUI has no scroll command.
- On Android a table does not scroll sideways yet. The table fits its width and long words can break.
- Display math that shares its lines with text follows the Markdown block rules. Put `$$ … $$` on its own lines.

## Documentation

| Page | Contents |
| --- | --- |
| [API reference](docs/api.md) | Every component, hook, function, prop and type. |
| [Markdown support](docs/markdown-support.md) | What each construct does, with options and edge cases. |
| [Theming](docs/theming.md) | Theme tokens, the built-in themes, per-node styles. |
| [Streaming](docs/streaming.md) | Sessions, `MarkdownStream`, unfinished blocks, incremental parsing. |
| [Headless](docs/headless.md) | The parser and the AST without the renderer. |
| [Security policy](SECURITY.md) | Supported versions, URL and HTML rules, how to report. |
| [Changelog](CHANGELOG.md) | Changes per release. |
| [llms.txt](llms.txt) | A short index of these pages for AI assistants. |

The `docs` folder and `llms.txt` are also in the installed package, at `node_modules/nitro-markdown`.

## Migrating from react-native-nitro-markdown

`nitro-markdown` is the NitroUI version of [`react-native-nitro-markdown`](https://github.com/JoaoPauloCMarra/react-native-nitro-markdown). The parser, AST, headless API, sessions and streaming behave the same. The rendering layer changed:

| react-native-nitro-markdown | nitro-markdown |
| --- | --- |
| `import … from "react-native-nitro-markdown"` | `import … from "nitro-markdown"` |
| React Native `style` props on `styles.*` | Text keys plus `layout` and `style` on `styles.*` (`MarkdownNodeStyle`) |
| `style` as a React Native `ViewStyle` | `layout` (NitroUI layout) and `style` (view styling) on `<Markdown>` |
| `react-native-nitro-markdown/math` (`mathRenderers`) | Removed. Math is built in; set `options={{ math: true }}`. |
| Exports `Heading`, `Paragraph`, `Link`, `InlineCode`, `List`, `HtmlBlock`, `HtmlInline`, `MathInline`, `MathBlock` | Removed. Use `NodeRenderer`, `TextBlockView`, `CodeBlock`, `ListItem` and the others in the [API reference](docs/api.md#building-blocks-for-custom-renderers). |
| Inline custom renderers inside paragraphs | Not called. Use `styles`. |

## Development

```bash
bun install
bun run check                 # lint, typecheck, unit, script and C++ tests
bun run check:ci              # generated-code check, check, package audit
bun run example:ios           # run the example app
bun run example:test:ios      # on-device tests
bun run example:test:android
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the repository layout and the release gate. That file is in the repository only.

## License

MIT. Vendored code and its licenses are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
