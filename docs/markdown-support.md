# Markdown support

The parser reads [CommonMark](https://spec.commonmark.org/) and, with `options.gfm`, [GitHub Flavored Markdown](https://github.github.com/gfm/). This page lists what each construct does, the option that turns it on, and the edge cases.

Every case on this page has a test in the [conformance corpus](https://github.com/JoaoPauloCMarra/nitro-markdown/blob/main/packages/nitro-markdown/src/__fixtures__/conformance-corpus.json) and a page in the Edge demo of the example app.

## Options at a glance

| Construct | Turn it on with |
| --- | --- |
| Tables, task lists, `~~strikethrough~~`, bare URLs | `options={{ gfm: true }}` |
| `$…$`, `$$…$$` | `options={{ math: true }}` |
| `\( … \)`, `\[ … \]` | `options={{ math: true, latexDelimiters: true }}` |
| HTML blocks and inline tags | `options={{ html: true }}` |
| `[^1]` footnotes | `options={{ footnotes: true }}` |
| `==highlight==`, `++insert++` | `options={{ highlight: true, insert: true }}` |
| `^sup^`, `~sub~` | `options={{ superscript: true, subscript: true }}` |
| Definition lists | the `definitionLists` prop |
| `:rocket:` | `plugins={[emojiShortcodes()]}` |
| GitHub alerts, heading ids, right-to-left text | always on |

## Text

| Markdown | Behavior |
| --- | --- |
| `&amp;`, `&#169;`, `&#x1F600;` | Decoded in text, link URLs, titles and alt text. Not in code. An unknown name stays as written. |
| `<br>`, `<br/>` | A line break, with or without `options.html`. `\<br>` and `<br>` in code stay text. |
| `==text==`, `++text++` | Highlight and insert, with `options.highlight` and `options.insert`. `theme.colors.highlight` sets the highlight color. |
| `^text^`, `~text~` | Superscript and subscript, with `options.superscript` and `options.subscript`. Raised and lowered text holds no space, so `2^10 and 3^4` stays text. |
| `:rocket:` | An emoji, with `plugins={[emojiShortcodes()]}`. The plugin has about 80 common shortcodes; pass a map to add more. |
| Right-to-left text | A block whose first letter is Hebrew or Arabic starts at the right edge, and a list item has its marker at the right. `textAlign` in `styles` overrides the alignment. |

## Links and images

| Markdown | Behavior |
| --- | --- |
| `https://a.com/path.` | With `gfm`, a link that ends before the dot. `(…)` in a path stays in the link when the parentheses are balanced. |
| `![alt](url)` | An image at its own size, which shrinks to the width of its parent. It shows the alt text while it loads and when it fails. |
| `[![badge](img)](url)` | An image that takes a press. Images next to each other share a row that wraps. |
| An image in a heading, a table cell or a link with text | Its alt text. |

## Headings, quotes and lists

| Markdown | Behavior |
| --- | --- |
| `## Title {#id}` | The id does not show. Plain-text extraction leaves it out too. |
| `> [!NOTE]` | A GitHub alert. `NOTE`, `TIP`, `IMPORTANT`, `WARNING` and `CAUTION` get a title and an accent from `theme.colors.alerts`. The `alertTitles` prop sets the titles in another language. Other quotes are plain. |
| Lists | A loose list has space between its paragraphs. The numbers of an ordered list end at one edge. Lists stop indenting after five levels, so deep text keeps its width. |
| `- [ ]`, `- [x]` | A task list item with a checkbox, with `gfm`. |
| `Term` then `: definition` | A definition list, with the `definitionLists` prop: a bold term and indented definitions. Off by default, because chat text can have a line that starts with `: `. |

## Tables

Tables need `options.gfm`.

- Each column starts at the width of its longest word and shares the spare width in proportion to its longest cell.
- When the columns do not fit, the table scrolls sideways on iOS. On Android the table fits its width and long words can break, because NitroUI `ScrollView` is vertical there ([margelo/nitro-ui#904](https://github.com/margelo/nitro-ui/issues/904)).
- `tableOptions.minColumnWidth` sets the narrowest column (default 60).
- A table can start on the line after a paragraph, with no blank line between them.
- `<br>` in a cell breaks the line. `\|` is a pipe, also inside inline code.

## Code

- A fenced block keeps its text as written and wraps long lines. The user can select and copy it.
- `highlightCode` colors the tokens. See [Code highlighting](api.md#code-highlighting).
- Inline code in a heading has the size of the heading.

## Math

Math needs `options.math`. Formulas are typeset by [RaTeX](https://github.com/erweixin/RaTeX) (KaTeX-compatible) inside the native text view.

| Markdown | Behavior |
| --- | --- |
| `$x^2$` | Inline math, on the baseline of the text, in the color and size of the text. |
| `$$ … $$` | Display math, centered. A formula wider than its line is scaled down. |
| `\( … \)` and `\[ … \]` | Math, with `latexDelimiters`. OpenAI models write math this way. Off by default, because converted HTML often holds `\[` and `\]` as escaped brackets. Code keeps its backslashes, and delimiters that do not close stay text. |
| `$5 and $10` | Text. A `$` opens math only after a space or punctuation, and closes it only before a space or punctuation. Write `\$` for a dollar sign next to math. |
| TeX that does not parse | Shows as its source. |

Markdown block rules come first, as in every CommonMark parser. Inside `$$ … $$` that shares its lines with text, a line of TeX that starts with `+`, `-` or a number and a dot starts a list. Put display math on its own lines.

## Footnotes

Footnotes need `options.footnotes`.

- `[^1]` is a raised number. The notes that the text refers to come at the end, numbered in the order of first use.
- A press on a reference calls `onLinkPress` with `#footnote-<label>` (`FOOTNOTE_HREF_PREFIX`) and then opens the note under the text. Return `false` from `onLinkPress` to keep it closed.
- It does not scroll to the notes at the end, because NitroUI has no scroll command.

## HTML

HTML needs `options.html`. Without it, HTML shows as text. With it, a subset draws as the Markdown it stands for, through the same renderers and the same link and image rules. Nothing in the HTML runs.

| HTML | Behavior |
| --- | --- |
| Inline: `<sub>`, `<sup>`, `<mark>`, `<kbd>`, `<code>`, `<b>`, `<strong>`, `<i>`, `<em>`, `<u>`, `<ins>`, `<s>`, `<del>` | The text between a pair of tags gets the style. |
| `<a href>`, `<img alt>` | A link; an image shows its alt text. |
| A tag with no meaning here (`<span>`) | Shows its text. |
| Blocks: `<h1>` to `<h6>`, `<p>`, `<div>`, `<ul>`, `<ol>`, `<table>`, `<blockquote>`, `<pre>`, `<hr>`, `<img>`, `<p align>` | Draw as headings, paragraphs, lists, tables, quotes, code, rules and images. |
| `<details>` and `<summary>` | A summary line that shows and hides its content on a press. The content can be Markdown between the tags, as on GitHub. `<details open>` starts open. |
| `<script>`, `<style>`, `<!-- comment -->` | Show nothing. |

Not drawn: CSS (`style`, `class`), forms, `colspan`, `rowspan`, and embedded media (`<video>`, `<iframe>`, `<svg>`). Their text shows.

## See also

- [API reference](api.md)
- [Streaming](streaming.md): how unfinished constructs show while text arrives.
