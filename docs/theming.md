# Theming

Three props change how a document looks:

| Prop | Scope |
| --- | --- |
| `theme` | Tokens for the whole document: colors, spacing, font sizes, font families, radii. |
| `styles` | The style of one node type. Applied after the theme. |
| `stylingStrategy` | `"opinionated"` (default) or `"minimal"`: the theme that your `theme` prop changes. |

## Built-in themes

| Theme | Use |
| --- | --- |
| `defaultMarkdownTheme` | Light. Dark indigo text on white. |
| `darkMarkdownTheme` | Dark. Light text on dark indigo. |
| `minimalMarkdownTheme` | No spacing and no surfaces. Text is black unless you set `theme.colors.text`. |

The light and the dark theme share one indigo ramp:

| Color | Light theme | Dark theme |
| --- | --- | --- |
| `#f7f8fe` | Raised surfaces (alerts, details) | |
| `#f1f2fd` | Code, table header and odd table rows | |
| `#dcdff9` | Borders | |
| `#a8aef0` | Quote bar | Links and accent |
| `#6b6fd0` | | Quote bar |
| `#5a5e96` | Muted text | |
| `#3b3f8c` | Links and accent | Borders |
| `#1b1f4b` | | Code, tables and raised surfaces |
| `#151735` | Text and headings | Surface |

In both themes, text, headings, links, list markers, alert titles, code and code tokens have a contrast of 4.5:1 or more against their background. A unit test holds this. Borders and the quote bar are decoration and have a lower contrast.

The theme does not paint the background of the document. Put `<Markdown>` on a view with the color of `theme.colors.surface`:

```tsx
import { View } from "nitro-ui-renderer";
import { Markdown, darkMarkdownTheme } from "nitro-markdown";

<View style={{ background: darkMarkdownTheme.colors.surface }}>
  <Markdown theme={darkMarkdownTheme}>{content}</Markdown>
</View>;
```

## Change tokens

Pass only the keys that you change. The rest come from the default theme.

```tsx
<Markdown
  theme={{
    colors: { link: "#0a7d4f", accent: "#0a7d4f" },
    fontSizes: { m: 17 },
    fontFamilies: { mono: "JetBrains Mono" },
    showCodeLanguage: true,
  }}
>
  {content}
</Markdown>
```

To change a few tokens of the dark theme, merge first:

```ts
import { darkMarkdownTheme, mergeThemes } from "nitro-markdown";

const theme = mergeThemes(darkMarkdownTheme, { colors: { link: "#ffffff" } });
```

## Tokens

### `colors`

| Token | Used for |
| --- | --- |
| `text`, `heading`, `textMuted` | Body text, headings, secondary text. |
| `link` | Links and footnote numbers. |
| `code`, `codeBackground`, `codeLanguage` | Inline code and code blocks; the language label of a block. |
| `codeTokenColors` | Token colors for `highlightCode`: `keyword`, `string`, `comment`, `number`, `operator`, `punctuation`, `type`, `default`. |
| `blockquote` | The bar of a quote. |
| `border` | Borders and rules. |
| `surface`, `surfaceLight` | The document surface and raised surfaces. |
| `accent` | List markers, checkboxes of task lists, the triangle of a details block. |
| `tableBorder`, `tableHeader`, `tableHeaderText`, `tableRowEven`, `tableRowOdd` | Tables. |
| `highlight` | The background of `==highlight==` and `<mark>`. |
| `alerts` | The accent of each GitHub alert: `note`, `tip`, `important`, `warning`, `caution`. |

### Other tokens

| Group | Keys | Default |
| --- | --- | --- |
| `spacing` | `xs`, `s`, `m`, `l`, `xl` | 4, 8, 12, 16, 24 |
| `fontSizes` | `xs`, `s`, `m`, `l`, `xl` | 12, 14, 16, 18, 22 |
| `fontSizes` | `h1` to `h6` | 32, 26, 22, 18, 16, 14 |
| `fontFamilies` | `regular`, `heading`, `mono` | The system font; the system monospaced font. |
| `headingWeight` | a font weight | Bold. |
| `borderRadius` | `s`, `m`, `l` | 6, 10, 14 |
| `showCodeLanguage` | `boolean` | `false` |

Font sizes and line heights follow the OS text size setting.

## Style one node type

```tsx
import type { NodeStyleOverrides } from "nitro-markdown";

const styles: NodeStyleOverrides = {
  heading: { color: "#3b3f8c", fontWeight: 800, layout: { marginTop: 12 } },
  link: { textDecorationLine: "none" },
  code_block: { style: { cornerRadius: 0 } },
};

<Markdown styles={styles}>{content}</Markdown>;
```

A style has three parts:

| Part | Keys | Goes to |
| --- | --- | --- |
| Text keys | `color`, `fontSize`, `fontWeight`, `fontStyle`, `fontFamily`, `lineHeight`, `textAlign`, `textDecorationLine`, `backgroundColor` | The text of the node. An unset key comes from the parent node. |
| `layout` | NitroUI Yoga layout: margins, padding, sizes | The view of the block. |
| `style` | NitroUI view style: `background`, `borderColor`, `cornerRadius`, `opacity` | The view of the block. |

Inline node types (`text`, `bold`, `italic`, `strikethrough`, `link`, `code_inline`, `html_inline`, `math_inline`, `highlight`, `insert`, `superscript`, `subscript`, `footnote_reference`) take text keys only, because they draw inside the text of their block.

Block node types (`document`, `heading`, `paragraph`, `blockquote`, `code_block`, `horizontal_rule`, `image`, `list`, `list_item`, `task_list_item`, `table`, `table_cell`, `math_block`, `html_block`, `footnote_section`, `footnote_definition`, `details`) take all three parts.

## Minimal strategy

`stylingStrategy="minimal"` removes spacing, surfaces and radii. Text is black unless you set `theme.colors.text`, also when the device is in dark mode. Use it when your app sets every style itself.

```tsx
<Markdown stylingStrategy="minimal" styles={myStyles}>
  {content}
</Markdown>
```

## See also

- [API reference](api.md#themes-and-styles)
- [Custom renderers](api.md#custom-renderers): replace the view of a block.
