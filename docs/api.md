# API reference

The public API of `nitro-markdown`. The types in `packages/nitro-markdown/src` are the source of truth; this page follows them.

| Entry point | Contents |
| --- | --- |
| `nitro-markdown` | Components, hooks, themes, the parser functions and the types. |
| `nitro-markdown/headless` | The parser functions and the AST types only. No React, no renderer. |

Both entry points need the native module. They do not run on Node.js or on the web.

## Contents

- [`<Markdown>`](#markdown)
- [`<MarkdownStream>`](#markdownstream)
- [Sessions](#sessions)
- [Parser functions](#parser-functions)
- [`ParserOptions`](#parseroptions)
- [The AST](#the-ast)
- [Plugins and transforms](#plugins-and-transforms)
- [Custom renderers](#custom-renderers)
- [Building blocks for custom renderers](#building-blocks-for-custom-renderers)
- [Themes and styles](#themes-and-styles)
- [Code highlighting](#code-highlighting)
- [Errors](#errors)
- [Types](#types)

## `<Markdown>`

Parses a Markdown string and renders it.

```tsx
<Markdown options={{ gfm: true }} onLinkPress={(href) => console.log(href)}>
  {"# Title"}
</Markdown>
```

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `children` | `string` | required | The Markdown to parse and render. |
| `options` | [`ParserOptions`](#parseroptions) | `{}` | Parser options. |
| `plugins` | `MarkdownPlugin[]` | none | [Plugins](#plugins-and-transforms) that change the text or the AST. |
| `sourceAst` | `MarkdownNode` | none | An AST that is already parsed. The parse is skipped. |
| `parseCache` | `boolean` | `true` | Keep parse results by input and options (32 entries). Input above 24,000 characters is not kept. |
| `astTransform` | `(ast) => MarkdownNode` | none | Changes the AST after the plugins. |
| `onParseComplete` | `(result) => void` | none | Receives `{ raw, ast, text, cacheStats? }` after each parse. |
| `onError` | `(error, phase, pluginName?) => void` | none | Receives parse, plugin and transform errors. `phase` is `"parse"`, `"before-plugin"`, `"after-plugin"` or `"transform"`. |
| `errorText` | `string` | `"Error parsing markdown"` | Shown when the parse fails. |
| `renderers` | `CustomRenderers` | none | [Custom renderers](#custom-renderers) by node type. |
| `theme` | `PartialMarkdownTheme` | `defaultMarkdownTheme` | [Theme tokens](theming.md). Pass only the keys that you change. |
| `styles` | `NodeStyleOverrides` | none | Style of one node type. |
| `stylingStrategy` | `"opinionated" \| "minimal"` | `"opinionated"` | `"minimal"` starts from `minimalMarkdownTheme`. |
| `layout` | `MarkdownLayoutStyle` | none | NitroUI layout of the container view. |
| `style` | `MarkdownViewStyle` | none | NitroUI style of the container view. |
| `onLinkPress` | `(href) => void \| boolean \| Promise<void \| boolean>` | none | Called on a link press, with the href as written. Return `false` to stop the built-in handler. |
| `imageOptions` | `UrlSafetyOptions` | remote images load | `remoteImages: "deny"`, `allowedHosts`, `allowedProtocols`. |
| `highlightCode` | `boolean \| CodeHighlighter` | `false` | [Code highlighting](#code-highlighting). |
| `tableOptions` | `TableOptions` | `{ minColumnWidth: 60 }` | `minColumnWidth` is the narrowest column in points. `measurementStabilizeMs` is kept for source compatibility and has no effect. |
| `definitionLists` | `boolean` | `false` | A line, then lines that start with `: `, draw as a term and its definitions. |
| `alertTitles` | `Partial<Record<AlertKind, string>>` | English titles | Titles of GitHub alerts. `AlertKind` is `"note"`, `"tip"`, `"important"`, `"warning"` or `"caution"`. |
| `virtualize` | `boolean \| "auto"` | `false` | Render the top-level blocks in a native `List` that fills its parent. |
| `virtualizationMinBlocks` | `number` | `40` | With `virtualize="auto"`: the number of top-level blocks from which the `List` is used. |
| `virtualization` | `MarkdownVirtualizationOptions` | none | `estimatedItemSize`, `contentPadding`, `showsVerticalScrollIndicator` of the `List`. `followEnd: true` keeps the end of the document in view while it grows, until the user drags the list. |
| `onParsingInProgress` | `() => void` | none | Deprecated. Use `onParseComplete`. |

The order of the pipeline is: `beforeParse` plugins (highest `priority` first), parse or `sourceAst`, `afterParse` plugins, `astTransform`, render. An error in one step calls `onError` and does not stop the others.

## `<MarkdownStream>`

Renders the text of a session while it grows. It takes every `<Markdown>` prop except `children` and `sourceAst`, plus these:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `session` | `MarkdownSession \| MarkdownSessionController` | required | The session to render. Pass the value of `useMarkdownSession()`. |
| `updateStrategy` | `"interval" \| "raf"` | `"interval"` | `"raf"` renders at most one time per frame. |
| `updateIntervalMs` | `number` | `50` | The interval for `"interval"`. |
| `useTransitionUpdates` | `boolean` | `false` | Render stream updates as React transitions. |
| `incrementalParsing` | `boolean` | `true` | Reuse the AST for appends where that is safe. |
| `initialParseMode` | `"sync" \| "async"` | `"sync"` | `"async"` parses large first content after the first frame. |
| `streaming` | `boolean` | `false` | Hold back the unfinished last block and close open inline syntax. |
| `streamingOptions` | `StreamViewRequest` | all progressive, repair on | `tables`, `codeBlocks`, `media`: `"progressive"` or `"hidden"`. `repair`: `boolean`. |
| `renderMarkdown` | `(props) => ReactNode` | none | Draw the stream yourself. Receives the stream state and `markdownProps`. |

`useMarkdownStreamState(options)` returns the same state without a component: `{ text, sourceAst?, sourceAstStatus, sourceAstDisabledReason?, openCodeFence }`.

See the [streaming guide](streaming.md) for the behavior.

## Sessions

A session is a native text buffer that reports each change as a range.

```tsx
const session = useMarkdownSession();
session.getSession().append("Hello ");
```

`useMarkdownSession(initialText?)` creates a session, disposes it on unmount, and returns a controller:

| Member | Description |
| --- | --- |
| `getSession()` | The native `MarkdownSession`. Never `null`. |
| `reset(text)` | Replaces all the text. |
| `replace(from, to, text)` | Replaces a range. Returns the new length. |
| `clear()` | Stops streaming and empties the buffer. |
| `isStreaming`, `setIsStreaming(value)`, `stop()` | A flag for your UI. It does not change the session. |
| `setHighlight(position)` | Sets `highlightPosition` on the session. |
| `sessionGeneration` | Increases when the hook makes a new session (StrictMode, Fast Refresh). |

`createMarkdownSession(initialText?)` makes a session without a hook. You then call `dispose()` yourself.

`MarkdownSession` methods:

| Method | Description |
| --- | --- |
| `append(chunk)` | Adds text at the end. Returns the new length. |
| `reset(text)`, `clear()` | Replaces or empties the buffer. |
| `replace(from, to, text)` | Replaces `[from, to)`. |
| `getAllText()`, `getLength()`, `getTextRange(from, to)` | Reads the buffer. |
| `addListener((from, to) => void)` | Calls back after each change. Returns a function that removes the listener. |
| `dispose()` | Frees the native buffer. Do not use the session after it. |

Ranges are JavaScript UTF-16 units. A range inside a surrogate pair, a negative range or a reversed range fails with `invalid_range`. The buffer holds at most 10,485,760 UTF-8 bytes; a larger write fails with `buffer_limit`.

## Parser functions

| Function | Returns | Description |
| --- | --- | --- |
| `parseMarkdown(text)` | `MarkdownNodeWithSourceOffsets` | Parses with the default options. |
| `parseMarkdown(text, options)` | Depends on `options` | The same as `parseMarkdownWithOptions`. |
| `parseMarkdownWithOptions(text, options)` | `MarkdownNode` | Parses with `ParserOptions`. With a literal `sourceOffsets: false` the type has no `beg` and `end`. |
| `parseMarkdownSession(session, options?)` | `MarkdownNode` | Parses the text of a session. |
| `extractPlainText(text)` | `string` | The text without Markdown syntax. |
| `extractPlainTextWithOptions(text, options)` | `string` | The same, with `ParserOptions`. |
| `getTextContent(node)` | `string` | The text of one node and its children. |
| `getFlattenedText(node)` | `string` | The text of a tree, with line breaks between blocks. |
| `stripSourceOffsets(node)` | `MarkdownNode` | A copy without `beg` and `end`. |

The parse and extract functions throw `MarkdownError`. The three AST helpers throw `invalid_ast` for a tree that is not valid: a cycle, nesting deeper than 256, more than 100,000 nodes, or more than 64 MiB of strings. `MAX_PARSE_INPUT_LENGTH` is the input limit in UTF-8 bytes.

## `ParserOptions`

| Option | Default | Description |
| --- | --- | --- |
| `gfm` | `false` | Tables, task lists, strikethrough, autolinks. |
| `math` | `false` | `$…$` and `$$…$$`. |
| `latexDelimiters` | `false` | With `math`: `\( … \)` and `\[ … \]`. |
| `html` | `false` | Raw HTML becomes `html_block` and `html_inline` nodes, which the renderer draws as a safe subset. |
| `footnotes` | `false` | `[^1]` and `[^1]: note`. |
| `highlight` | `false` | `==text==`. |
| `insert` | `false` | `++text++`. |
| `superscript` | `false` | `^text^`. |
| `subscript` | `false` | `~text~`. `~~text~~` stays strikethrough. |
| `sourceOffsets` | `true` | `beg` and `end` on each node, in UTF-16 units. |
| `maxInputLength` | `10485760` | Largest input in UTF-8 bytes. Higher values are lowered to the default. |
| `freezeAst` | `false` | Freeze each node and each `children` array. |

## The AST

`MarkdownNode` has a `type`, optional `children`, and fields that depend on the type.

| Field | On | Meaning |
| --- | --- | --- |
| `content` | `text`, `code_inline`, `code_block`, `math_inline`, `math_block`, `html_block`, `html_inline`, `footnote_reference` | The text, the TeX, the HTML or the footnote label. |
| `level` | `heading` | 1 to 6. |
| `href`, `title` | `link`, `image` | The URL and the optional title. On a `footnote_definition`, `title` is the label. |
| `alt` | `image` | The alt text. |
| `language` | `code_block` | The info string of the fence. |
| `ordered`, `start` | `list` | An ordered list and its first number. |
| `checked` | `task_list_item`, `details` | The checkbox state; for `details`, the `open` attribute. |
| `isHeader`, `align` | `table_cell` | A header cell and its alignment. |
| `start` | `footnote_reference`, `footnote_definition` | The number of the footnote. |
| `beg`, `end` | every node, with `sourceOffsets` | The range of the node in the source. |

Node types (`MarkdownNodeType`):

- Blocks: `document`, `heading`, `paragraph`, `blockquote`, `code_block`, `horizontal_rule`, `image`, `list`, `list_item`, `task_list_item`, `table`, `table_head`, `table_body`, `table_row`, `table_cell`, `math_block`, `html_block`, `footnote_section`, `footnote_definition`, `details`, `details_summary`.
- Inline: `text`, `bold`, `italic`, `strikethrough`, `link`, `code_inline`, `line_break`, `soft_break`, `math_inline`, `html_inline`, `highlight`, `insert`, `superscript`, `subscript`, `footnote_reference`.

`details` and `details_summary` are made by the renderer from HTML blocks. The parser does not return them. `htmlToAst(html)` is the function that turns an HTML block into Markdown nodes.

## Plugins and transforms

```ts
import { emojiShortcodes, type MarkdownPlugin } from "nitro-markdown";

const shout: MarkdownPlugin = {
  name: "shout",
  priority: 0,
  beforeParse: (markdown) => markdown.replaceAll("TODO", "**TODO**"),
  afterParse: (ast) => ast,
};

<Markdown plugins={[emojiShortcodes(), shout]}>{content}</Markdown>;
```

| Field | Description |
| --- | --- |
| `name`, `version` | Shown in errors. |
| `priority` | A higher value runs first. Default `0`. |
| `beforeParse(markdown)` | Returns the Markdown to parse. A plugin with this function turns off incremental AST reuse in a stream. |
| `afterParse(ast)` | Returns the AST to render. It receives its own copy of the AST. |

`emojiShortcodes(extra?)` draws `:rocket:` as its emoji. `DEFAULT_EMOJI_SHORTCODES` is its table of about 80 names; pass a map to add more.

## Custom renderers

`renderers` is a map from a node type to a function.

```tsx
const renderers: CustomRenderers = {
  code_block: ({ content, language }) => <MyCode code={content} language={language} />,
};
```

Every renderer receives:

| Prop | Description |
| --- | --- |
| `node` | The AST node. |
| `children` | The default rendering of the node's children. |
| `Renderer` | `NodeRenderer`, to render any node yourself. |

and the fields of its node type:

| Node type | Extra props |
| --- | --- |
| `heading` | `level` |
| `link` | `href`, `title` |
| `image` | `url`, `alt`, `title` |
| `code_block` | `content`, `language` |
| `code_inline`, `math_inline`, `math_block` | `content` |
| `list` | `ordered`, `start` |
| `task_list_item` | `checked` |

Return `undefined` and the default renderer draws the node. Return `null` to draw nothing.

Renderers are called for block nodes. An inline node inside a block of text draws as a run of one native text view, so its renderer is not called there; use `styles`. A `list_item` renderer draws the content of the item; the list still draws the marker.

## Building blocks for custom renderers

| Export | Description |
| --- | --- |
| `NodeRenderer` | Renders one AST node with the default renderers. |
| `TextBlockView` | Draws inline nodes as one block of text. |
| `MarkdownTextView` | The native text view. Takes `runs` (`MarkdownTextRun[]`), `lineHeight`, `textAlign`, `selectable` and `onLinkPress(index)`. Here `onLinkPress` receives the `link` index of the pressed run, not an href. |
| `MarkdownContext` | The React context that `useMarkdownContext()` reads. |
| `useStream(timestamps?)` | `useMarkdownSession()` plus `isPlaying`, `setIsPlaying` and `sync(currentTimeMs)`, which moves the highlight position along a map of positions to times. |
| `MarkdownParserModule` | The native parser object. Use the parser functions; they add the input checks and the typed errors. |
| `Blockquote`, `CodeBlock`, `Details`, `HorizontalRule`, `Image`, `ListItem`, `TaskListItem`, `TableRenderer` | The default block components. |
| `useMarkdownContext()` | The theme, styles, renderers and handlers of the current `<Markdown>`. |
| `useTextAttributes()` | The text attributes at this point of the tree. |
| `flattenInline`, `plainTextBlock`, `displayMathBlock`, `baseTextAttributes`, `applyTextStyle` | Build the runs of a text block. |
| `pressLink(href, onLinkPress)` | Runs `onLinkPress` and then the built-in link handler. |
| `FOOTNOTE_HREF_PREFIX` | `"#footnote-"`: the href of a footnote reference, before its label. |

## Themes and styles

| Export | Description |
| --- | --- |
| `defaultMarkdownTheme` | The light theme. |
| `darkMarkdownTheme` | The dark theme. |
| `minimalMarkdownTheme` | No spacing, no surfaces. Used by `stylingStrategy="minimal"`. |
| `mergeThemes(base, partial)` | A complete theme from a base and the keys that you change. |

Types: `MarkdownTheme`, `PartialMarkdownTheme`, `NodeStyleOverrides`, `MarkdownNodeStyle`, `MarkdownViewStyle`, `MarkdownTextStyle`, `MarkdownLayoutStyle`, `MarkdownFontWeight`, `StylingStrategy`. The tokens are in the [theming guide](theming.md).

## Code highlighting

`highlightCode` colors the tokens of a fenced code block with `theme.colors.codeTokenColors`.

- `true` uses `defaultHighlighter`. `SUPPORTED_HIGHLIGHT_LANGUAGES` lists the languages that it reads.
- A `CodeHighlighter` is `(language, code) => HighlightedToken[]`. A token is `{ text, type }`; `TokenType` is `"keyword"`, `"string"`, `"comment"`, `"number"`, `"operator"`, `"punctuation"`, `"type"` or `"default"`.

## Errors

`MarkdownError` extends `Error` with two stable fields.

| `code` | When |
| --- | --- |
| `input_too_large` | The input is above `maxInputLength`. |
| `input_too_complex` | The AST is above 100,000 nodes or 64 MiB of JSON, or the flattened text is too large. |
| `parse_failed` | The native parser failed. |
| `invalid_json` | The native output could not be read. |
| `invalid_ast` | The AST is nested too deep, a `sourceAst` is not a valid tree, or an AST helper reads too large a tree (`source: "render"`). |
| `native_unavailable` | The native module is not linked. Build the app again. |
| `buffer_limit` | A session write is above the buffer limit. |
| `invalid_range` | A session range is not valid. |
| `destroyed` | The session was disposed. |
| `extraction_failed` | Reserved. Not produced in this release. |

`source` is `"parse"`, `"extract"`, `"session"` or `"render"`.

## Types

All of these are exported from `nitro-markdown`. The AST and parser types are also exported from `nitro-markdown/headless`.

| Group | Types |
| --- | --- |
| AST | `MarkdownNode`, `MarkdownNodeWithSourceOffsets`, `MarkdownNodeWithoutSourceOffsets`, `MarkdownNodeType`, `HeadingLevel`, `TableCellAlign` |
| Parser | `ParserOptions`, `MarkdownParser` (the native object) |
| Errors | `MarkdownErrorCode`, `MarkdownErrorSource`, `MarkdownErrorPhase` |
| `<Markdown>` | `MarkdownProps`, `MarkdownPlugin`, `AstTransform`, `MarkdownParseCompleteResult`, `ParseCacheStats`, `MarkdownVirtualizationOptions`, `LinkPressHandler`, `TableOptions`, `UrlSafetyOptions` |
| Streaming | `MarkdownStreamProps`, `MarkdownStreamRenderProps`, `MarkdownStreamState`, `MarkdownStreamSourceAstStatus`, `MarkdownStreamSourceAstDisabledReason`, `UseMarkdownStreamStateOptions`, `MarkdownSession`, `MarkdownSessionController`, `StreamViewRequest`, `StreamBlockMode` |
| Custom renderers | `CustomRenderers`, `CustomRenderer`, `MarkdownRenderers`, `CustomRendererProps`, `CustomRendererPropsByNode`, `BaseCustomRendererProps`, `EnhancedRendererProps`, `NodeRendererProps`, and one props type per node: `HeadingRendererProps`, `LinkRendererProps`, `ImageRendererProps`, `CodeBlockRendererProps`, `InlineCodeRendererProps`, `ListRendererProps`, `TaskListItemRendererProps`, `MathRendererProps` |
| Context | `MarkdownContextValue`, `AlertKind` |
| Text views | `MarkdownTextViewProps`, `MarkdownTextRun`, `MarkdownTextAlign`, `MarkdownBaseline`, `TextAttributes`, `TextBlock` |
| Themes | `MarkdownTheme`, `PartialMarkdownTheme`, `NodeStyleOverrides`, `MarkdownNodeStyle`, `MarkdownViewStyle`, `MarkdownTextStyle`, `MarkdownLayoutStyle`, `MarkdownFontWeight`, `StylingStrategy` |
| Code highlighting | `CodeHighlighter`, `HighlightedToken`, `TokenType` |
