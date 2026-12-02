# nitro-markdown

Native Markdown parsing and rendering for [NitroUI](https://nitro-ui.com) apps. A vendored C++ [md4c](https://github.com/mity/md4c) parser builds the AST; each paragraph renders as one native text view (`UITextView` on iOS, `TextView` on Android).

- CommonMark and GitHub Flavored Markdown: tables, task lists, strikethrough, autolinks.
- Streaming for LLM and chat output, with a native session buffer and stable AST node reuse.
- Headless AST and plain-text extraction.
- Themes, per-node styles and custom block renderers.
- Large documents can render in a native `List`.

> Status: `0.1.x` targets NitroUI `0.2.1`, which is itself pre-1.0. Expect breaking changes on minor versions.

## Compatibility

| Dependency | Version |
| --- | --- |
| `nitro-ui-renderer`, `nitro-ui-core` | `0.2.1` |
| `nitro-core` | `1.0.0-alpha.nightly.137.gd4793c40b8b8` |
| `react` | `19.3.0` |
| Platforms | iOS, Android. Web is not supported. |

## Install

```bash
bun add nitro-markdown
```

Then rebuild the native app (`nitro-ui ios`, `nitro-ui android`) so the native module links.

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

`<Markdown>` sizes to its content. Put it in a `ScrollView` for long documents, or pass `virtualize` (see [Large documents](#large-documents)).

## Streaming (LLM and chat)

```tsx
import { useEffect } from "react";
import { MarkdownStream, useMarkdownSession } from "nitro-markdown";

export function StreamingMessage({ subscribe }: { subscribe: (onToken: (token: string) => void) => () => void }) {
  const session = useMarkdownSession();
  useEffect(() => subscribe((token) => session.getSession().append(token)), [session, subscribe]);
  return <MarkdownStream session={session} streaming updateStrategy="raf" />;
}
```

`MarkdownStream` batches native range updates. With `streaming`, it holds back a last block that has not finished arriving (a table row, an image line, an open `$$` block) and shows open inline syntax (`**bold`) the way the finished text will look. Failed updates call `onError(error, "parse")` and keep the last valid render. See [docs/streaming.md](docs/streaming.md).

Session ranges use JavaScript UTF-16 units. An index inside a surrogate pair is rejected with `invalid_range`.

## Headless parsing

```ts
import { extractPlainText, parseMarkdown, parseMarkdownWithOptions } from "nitro-markdown/headless";

const ast = parseMarkdown("# Title");
const lean = parseMarkdownWithOptions("Inline $x^2$", { math: true, sourceOffsets: false });
const text = extractPlainText("Hello **world**"); // "Hello world"
```

The headless entry does not import the renderer. It still needs the native module. Parser functions throw `MarkdownError` on failure. See [docs/headless.md](docs/headless.md).

## Source AST rendering

```tsx
<Markdown sourceAst={ast}>{"# Cached AST"}</Markdown>
```

When `sourceAst` is provided, `beforeParse` plugins are skipped because parsing already happened. `afterParse` plugins and `astTransform` still run. Pass `options={{ freezeAst: true }}` for a frozen tree.

`<Markdown>` caches parse results by input and options. Pass `parseCache={false}` to parse on every render.

## Theming and styles

```tsx
import { Markdown, darkMarkdownTheme, type NodeStyleOverrides } from "nitro-markdown";

const styles: NodeStyleOverrides = {
  heading: { color: "#f472b6", fontWeight: 800, layout: { marginTop: 12 } },
  paragraph: { lineHeight: 26 },
  link: { color: "#22d3ee", textDecorationLine: "none" },
  code_inline: { color: "#facc15", backgroundColor: "#1e293b" },
  code_block: { style: { cornerRadius: 0, background: "#020617" } },
};

<Markdown theme={darkMarkdownTheme} styles={styles} highlightCode>
  {content}
</Markdown>;
```

- `theme` sets colors, spacing, font sizes and radii. `mergeThemes` combines partial themes.
- `styles` sets one node type. Text keys (`color`, `fontSize`, `fontWeight`, `fontStyle`, `fontFamily`, `lineHeight`, `textAlign`, `textDecorationLine`, `backgroundColor`) style the text. `layout` (NitroUI Yoga layout) and `style` (background, border color, corner radius) go to the block's view.
- `stylingStrategy="minimal"` removes spacing and colors.
- `highlightCode` turns on the built-in highlighter, or takes your own `CodeHighlighter`.

## Custom renderers

```tsx
import { Text, View } from "nitro-ui-renderer";
import { Markdown, type CustomRenderers } from "nitro-markdown";

const renderers: CustomRenderers = {
  heading: ({ children, level }) => (
    <View layout={{ marginVertical: 8, padding: 10 }} style={{ background: "#eef2ff", cornerRadius: 10 }}>
      <Text color="#4338ca" fontSize={10}>{`H${level}`}</Text>
      {children}
    </View>
  ),
};

<Markdown renderers={renderers}>{content}</Markdown>;
```

Custom renderers apply to block nodes: `heading`, `paragraph`, `blockquote`, `list`, `list_item`, `task_list_item`, `code_block`, `table`, `image`, `horizontal_rule`, `math_block`, `html_block`, `document`. Inline nodes inside a paragraph (`text`, `bold`, `italic`, `link`, `code_inline`, `math_inline`) draw as runs of one native text view, so their renderers are not called there. Style them with `styles` instead.

## Tables

Each column starts at the width of its longest word and shares the spare width in proportion to its longest cell. When the columns do not fit, the table scrolls horizontally on iOS. On Android, NitroUI `ScrollView` cannot scroll sideways yet ([margelo/nitro-ui#904](https://github.com/margelo/nitro-ui/issues/904)), so the table fits its width and long words can break. `tableOptions.minColumnWidth` sets the narrowest column (default 60).

A table can start on the line after a paragraph, with no blank line between them, as in GFM. `<br>` in a cell breaks the line. `\|` is a pipe, also inside inline code.

## Markdown support

The parser reads CommonMark and GFM. These cases have tests in the conformance corpus (`src/__fixtures__/conformance-corpus.json`) and a page in the Edge tab of the example app.

| Markdown | Behavior |
| --- | --- |
| `\( … \)` and `\[ … \]` | Math, with `options={{ math: true, latexDelimiters: true }}`. OpenAI models write math this way. Off by default: converted HTML often holds `\[` and `\]` as escaped brackets. Code keeps its backslashes, and delimiters that do not close stay text. |
| `$5 and $10` | Text. A `$` opens math only after a space or punctuation, and closes it only before a space or punctuation. Write `\$` for a literal dollar next to math. |
| `&amp;`, `&#169;`, `&#x1F600;` | Decoded in text, link URLs, titles and alt text. Not in code. An unknown name stays as written. |
| `https://a.com/path.` | The link ends before the dot. `(…)` in a path stays in the link when the parentheses are balanced. |
| `<br>`, `<br/>` | A line break, with or without `options.html`. `\<br>` and `<br>` in code stay text. |
| Inline HTML: `<sub>`, `<sup>`, `<mark>`, `<kbd>`, `<code>`, `<b>`, `<strong>`, `<i>`, `<em>`, `<u>`, `<ins>`, `<s>`, `<del>`, `<a href>`, `<img alt>` | With `options.html`, as in a browser: the text between a pair of tags gets the style or the link, an image shows its alt text, and a tag with no meaning here (`<span>`) shows its text. |
| HTML blocks: `<h1>`–`<h6>`, `<p>`, `<div>`, `<ul>`, `<ol>`, `<table>`, `<blockquote>`, `<pre>`, `<hr>`, `<img>`, `<p align>` | With `options.html`, a block of HTML draws as the Markdown it stands for, through the same renderers and the same link and image rules. Scripts, styles and comments show nothing. Nothing in the HTML runs. |
| `<details>` and `<summary>` | With `options.html`, a summary line that shows and hides its content on a tap. The content can be Markdown between the tags, as on GitHub. `<details open>` starts open. |
| `[^1]` and `[^1]: note` | Footnotes, with `options.footnotes`. A reference is a raised number. A press calls `onLinkPress` with `#footnote-<label>` and opens the note under the text; return `false` to keep it closed. The notes that the text refers to also come at the end, numbered in order of first use. |
| `==text==`, `++text++`, `^text^`, `~text~` | Highlight, insert, superscript and subscript, with `options.highlight`, `insert`, `superscript` and `subscript`. Raised and lowered text holds no space, so `2^10 and 3^4` stays text. |
| `Term` then `: definition` | A definition list, with the `definitionLists` prop: a bold term and indented definitions. Off by default, because chat text can have a line that starts with `: `. |
| `## Title {#id}` | The id does not show. |
| `:rocket:` | An emoji, with `plugins={[emojiShortcodes()]}`. The plugin has about 80 common shortcodes; pass a map to add more. |
| `<!-- comment -->` | Renders nothing, with `options.html`. |
| `> [!NOTE]` | A GitHub alert: `NOTE`, `TIP`, `IMPORTANT`, `WARNING` and `CAUTION` get a title and an accent from `theme.colors.alerts`. The `alertTitles` prop sets the titles in another language. Other quotes are plain. |
| `[![badge](img)](url)` | A tappable image. Images next to each other share a row that wraps. |
| Right-to-left text | A block whose first letter is Hebrew or Arabic starts at the right edge, and a list item has its marker at the right. `textAlign` in `styles` overrides the alignment. |
| Lists | A loose list has space between its paragraphs. The numbers of an ordered list end at one edge. Lists stop indenting after six levels, so deep text keeps its width. |

## Large documents

```tsx
<View layout={{ flex: 1 }}>
  <Markdown virtualize>{longDocument}</Markdown>
</View>
```

`virtualize` renders top-level blocks in a native `List` that fills its parent and scrolls. Use it when the Markdown is the main scroll container. `virtualize="auto"` turns it on only above `virtualizationMinBlocks`.

## Links and images

- The built-in link handler opens only `http:`, `https:`, `mailto:`, `tel:` and `sms:` URLs, through `Linking` from `nitro-ui-core`.
- `onLinkPress` receives the original, unvalidated href. Return `false` for links you handle; return `true` or nothing to let the validated fallback open it.
- Remote images load by default. For untrusted content, set `imageOptions={{ remoteImages: "deny" }}` or `imageOptions={{ allowedHosts: ["example.com"] }}`.
- An image draws at its own size and shrinks to the width of its parent. It shows its alt text while it loads and when it fails. Inside a heading or a table cell an image is its alt text.
- Raw HTML becomes AST nodes only with `options.html`. It is never executed.

See [SECURITY.md](SECURITY.md).

## Errors

Parser, extraction, session and render failures throw or report `MarkdownError` with stable `code` and `source` fields. `<Markdown>` calls `onError(error, phase, pluginName?)` and shows `errorText` instead of an empty document. Input above `options.maxInputLength` (default 10 MiB of UTF-8) fails with `input_too_large`.

## Known gaps

- Text follows the OS text size setting, but a change of the setting while the app runs applies only to text that is set after it. NitroUI text outside the Markdown does not follow the setting on iOS.
- Custom renderers for inline nodes are not called inside paragraphs (see [Custom renderers](#custom-renderers)).
- HTML is a subset: CSS (`style`, `class`), forms, `colspan` and `rowspan`, and embedded media (`<video>`, `<iframe>`, `<svg>`) are not drawn. Their text shows.
- A press on a footnote reference opens the note under the text. It does not scroll to the list of notes at the end: NitroUI has no scroll command.
- Markdown block rules come first, as in every CommonMark parser: inside `$$ … $$` that shares its lines with text, a line of TeX that starts with `+`, `-` or a number and a dot starts a list. Put display math on its own lines.

## Migrating from react-native-nitro-markdown

`nitro-markdown` is the NitroUI version of [`react-native-nitro-markdown`](https://github.com/JoaoPauloCMarra/react-native-nitro-markdown). The parser, AST, headless API, sessions and streaming behave the same. The rendering layer changed:

| react-native-nitro-markdown | nitro-markdown |
| --- | --- |
| `import … from "react-native-nitro-markdown"` | `import … from "nitro-markdown"` |
| React Native `style` props on `styles.*` | Text keys plus `layout` and `style` on `styles.*` (`MarkdownNodeStyle`) |
| `style` as a React Native `ViewStyle` | `layout` (Yoga) and `style` (view styling) on `<Markdown>` |
| `react-native-nitro-markdown/math` (`mathRenderers`) | Removed. Math is built in; set `options={{ math: true }}`. |
| Exports `Heading`, `Paragraph`, `Link`, `InlineCode`, `List`, `HtmlBlock`, `HtmlInline`, `MathInline`, `MathBlock` | Removed. Use `NodeRenderer`, `TextBlockView`, `CodeBlock`, `ListItem` and the others listed in `src/index.ts`. |
| Inline custom renderers inside paragraphs | Not called. Use `styles`. |

## Development

```bash
bun install
bun run check                 # lint, typecheck, unit, script and C++ tests
bun run check:ci              # check + generated-code check + package audit
bun run example:ios           # run the example app
bun run example:test:ios      # on-device harness tests
bun run example:test:android
```

After a `*.nitro.ts` change, run `bun run codegen` and commit `packages/nitro-markdown/nitrogen/generated`. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. Vendored code and its licenses are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
