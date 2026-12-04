# Headless parsing

The `nitro-markdown/headless` entry gives you the AST and plain text without the renderer. Use it for search indexes, validation and pre-parsing. It imports the native parser and no React components.

```ts
import {
  parseMarkdown,
  parseMarkdownWithOptions,
  extractPlainText,
  extractPlainTextWithOptions,
} from "nitro-markdown/headless";

const ast = parseMarkdown("# Title");
const astWithMath = parseMarkdownWithOptions("Inline $x^2$", { math: true });
const text = extractPlainText("Hello **world**"); // "Hello world"
const gfmText = extractPlainTextWithOptions("| A |\n|---|\n| B |", {
  gfm: true,
});

// For a search index: no source offsets, so the AST is smaller.
const lean = parseMarkdownWithOptions(doc, { sourceOffsets: false });
```

The headless entry still needs the native iOS or Android module. It does not run on Node.js, on a server or on the web.

## Source offsets

`sourceOffsets` is `true` by default, so every node has `beg` and `end`: JavaScript UTF-16 indices that you can pass to `String.slice`, also for accented text and emoji. Streaming and incremental rendering need them to reuse nodes.

When your code never maps a node back to the source, pass `{ sourceOffsets: false }`. The native parser then does not build the offset map, and less JSON crosses JSI. This is cheaper than `stripSourceOffsets`, which removes the fields after the full tree is parsed. `<Markdown>` makes this choice itself; you do not need the option there.

## Errors

`parseMarkdown`, `parseMarkdownWithOptions`, `extractPlainText` and `extractPlainTextWithOptions` throw `MarkdownError`, with stable `code` and `source` fields, when the native module is not available, the native parse fails, or the native output is not valid JSON. Catch the error at the boundary of your app.

- Input above `options.maxInputLength` (default 10,485,760 UTF-8 bytes) fails with `input_too_large` before the native call. The native parser applies the same limit in bytes.
- A document inside the byte limit that has more than 100,000 nodes or 64 MiB of AST JSON fails with `input_too_complex`.

When native plain-text extraction fails, `extractPlainText` and `extractPlainTextWithOptions` parse the text and flatten the AST in JavaScript (`getFlattenedText`). A development build logs the native failure with `console.error`. When that parse also fails, the call throws the parse error (`source: "parse"`). This release does not produce the `extraction_failed` code or the `"extract"` source; they are reserved.

## API

| Function | Returns | Description |
| --- | --- | --- |
| `parseMarkdown(text)` | `MarkdownNodeWithSourceOffsets` | Parse with the default options. |
| `parseMarkdown(text, options)` | Depends on `options` | The same as `parseMarkdownWithOptions`. |
| `parseMarkdownWithOptions(text, options)` | `MarkdownNode` | Parse with `ParserOptions`. A literal `sourceOffsets: false` gives `MarkdownNodeWithoutSourceOffsets`; `true` or no value gives `MarkdownNodeWithSourceOffsets`. |
| `extractPlainText(text)` | `string` | The text without Markdown syntax. |
| `extractPlainTextWithOptions(text, options)` | `string` | The same, with `ParserOptions`. |

### AST helpers

These functions do not parse. They throw `invalid_ast` for a tree that is not valid: a cycle, nesting deeper than 256, more than 100,000 nodes, or more than 64 MiB of strings.

| Helper | Description |
| --- | --- |
| `getTextContent(node)` | The text of one node and its children. |
| `getFlattenedText(node)` | The text of a whole tree, with normalized spacing. |
| `stripSourceOffsets(node)` | A copy without `beg` and `end`, for smaller payloads and stable snapshots. |

## The AST

`parseMarkdown` returns a tree of `MarkdownNode`. Each node has a `type`, optional `children`, and the fields of its type (`content`, `level`, `href`, `language`, `ordered`, `checked` and others):

```ts
{
  type: "document",
  children: [
    { type: "heading", level: 1, children: [{ type: "text", content: "Title" }] },
  ],
}
```

The nodes are mutable by default. With `freezeAst: true`, every node and every `children` array is frozen before you get it.

## Uses

- Search and indexing: plain text for full-text search.
- Validation: check the structure of a document in on-device tests, without a renderer.
- Shared logic: one AST can drive the built-in renderer and your own UI.
- Pre-parsing: parse one time, then give the AST to `<Markdown sourceAst>` (see the [README](../README.md#headless-parsing)), so the render does not parse again.

## See also

- [API reference](api.md#parser-functions): the parser functions, `ParserOptions`, the node types and the error codes.
- [README](../README.md#headless-parsing): render an AST with `<Markdown sourceAst>`.
