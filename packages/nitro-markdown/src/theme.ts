import type { ColorValue, StyleProps, ViewProps } from "nitro-ui-renderer";

export type MarkdownLayoutStyle = NonNullable<ViewProps["layout"]>;
/** View styling for a block: background, border color, corner radius, opacity, shadow. */
export type MarkdownViewStyle = StyleProps<ColorValue>;

export type MarkdownFontWeight = 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | "normal" | "bold";

/** Text styling for the text a node draws. Undefined keys inherit from the parent node. */
export type MarkdownTextStyle = {
  color?: ColorValue;
  fontSize?: number;
  fontWeight?: MarkdownFontWeight;
  fontStyle?: "normal" | "italic";
  /** A font family name. Undefined uses the system font. */
  fontFamily?: string;
  /** Line height in points. */
  lineHeight?: number;
  textAlign?: "left" | "center" | "right";
  textDecorationLine?: "none" | "underline" | "line-through" | "underline line-through";
  /** Highlight behind the text. */
  backgroundColor?: ColorValue;
};

/**
 * The style of one node type: text keys style the text inside the node,
 * `layout` and `style` go to the view that holds it.
 */
export type MarkdownNodeStyle = MarkdownTextStyle & {
  layout?: MarkdownLayoutStyle;
  style?: MarkdownViewStyle;
};

export type MarkdownTheme = {
  colors: {
    text: string | undefined;
    textMuted: string | undefined;
    heading: string | undefined;
    link: string | undefined;
    code: string | undefined;
    codeBackground: string | undefined;
    codeLanguage: string | undefined;
    blockquote: string | undefined;
    border: string | undefined;
    surface: string | undefined;
    surfaceLight: string | undefined;
    accent: string | undefined;
    tableBorder: string | undefined;
    tableHeader: string | undefined;
    tableHeaderText: string | undefined;
    tableRowEven: string | undefined;
    tableRowOdd: string | undefined;
    codeTokenColors?: {
      keyword?: string;
      string?: string;
      comment?: string;
      number?: string;
      operator?: string;
      punctuation?: string;
      type?: string;
      default?: string;
    };
    /** The background of `==highlight==` and `<mark>` text. */
    highlight?: string;
    /** The accent of each GitHub alert kind (`> [!NOTE]`). An unset kind uses the default palette. */
    alerts?: {
      note?: string;
      tip?: string;
      important?: string;
      warning?: string;
      caution?: string;
    };
  };
  spacing: {
    xs: number;
    s: number;
    m: number;
    l: number;
    xl: number;
  };
  fontSizes: {
    xs: number;
    s: number;
    m: number;
    l: number;
    xl: number;
    h1: number;
    h2: number;
    h3: number;
    h4: number;
    h5: number;
    h6: number;
  };
  fontFamilies: {
    regular: string | undefined;
    heading: string | undefined;
    mono: string | undefined;
  };
  headingWeight?: MarkdownFontWeight;
  borderRadius: {
    s: number;
    m: number;
    l: number;
  };
  showCodeLanguage: boolean;
};

/**
 * The indigo ramp of the built-in themes, from light to dark. The light theme
 * writes with the dark end on white; the dark theme writes with the light end
 * on the two darkest steps.
 */
const indigo = {
  snow: "#f7f8fe",
  mist: "#f1f2fd",
  haze: "#dcdff9",
  periwinkle: "#a8aef0",
  iris: "#6b6fd0",
  slate: "#5a5e96",
  royal: "#3b3f8c",
  navy: "#1b1f4b",
  ink: "#151735",
} as const;

export const defaultMarkdownTheme: MarkdownTheme = {
  colors: {
    text: indigo.ink,
    textMuted: indigo.slate,
    heading: indigo.ink,
    link: indigo.royal,
    code: indigo.ink,
    codeBackground: indigo.mist,
    codeLanguage: indigo.slate,
    blockquote: indigo.periwinkle,
    border: indigo.haze,
    surface: "#ffffff",
    surfaceLight: indigo.snow,
    accent: indigo.royal,
    tableBorder: indigo.haze,
    tableHeader: indigo.mist,
    tableHeaderText: indigo.slate,
    tableRowEven: "transparent",
    tableRowOdd: indigo.mist,
    codeTokenColors: {
      keyword: "#7c3aed",
      string: "#166534",
      comment: "#475569",
      number: "#c2410c",
      operator: "#0e7490",
      punctuation: "#334155",
      type: "#854d0e",
    },
    highlight: "#fef08a",
    alerts: {
      note: "#0969da",
      tip: "#1a7f37",
      important: "#8250df",
      warning: "#9a6700",
      caution: "#d1242f",
    },
  },
  spacing: {
    xs: 4,
    s: 8,
    m: 12,
    l: 16,
    xl: 24,
  },
  fontSizes: {
    xs: 12,
    s: 14,
    m: 16,
    l: 18,
    xl: 22,
    h1: 32,
    h2: 26,
    h3: 22,
    h4: 18,
    h5: 16,
    h6: 14,
  },
  // Undefined uses the system font; mono undefined uses the system monospaced font.
  fontFamilies: {
    regular: undefined,
    heading: undefined,
    mono: undefined,
  },
  headingWeight: undefined,
  borderRadius: {
    s: 6,
    m: 10,
    l: 14,
  },
  showCodeLanguage: false,
};

export const darkMarkdownTheme: MarkdownTheme = {
  ...defaultMarkdownTheme,
  colors: {
    ...defaultMarkdownTheme.colors,
    text: "#e4e6fa",
    textMuted: "#9a9fd6",
    heading: "#f4f5ff",
    link: indigo.periwinkle,
    code: "#e4e6fa",
    codeBackground: indigo.navy,
    codeLanguage: "#9a9fd6",
    blockquote: indigo.iris,
    border: indigo.royal,
    surface: indigo.ink,
    surfaceLight: indigo.navy,
    accent: indigo.periwinkle,
    tableBorder: indigo.royal,
    tableHeader: indigo.navy,
    tableHeaderText: "#9a9fd6",
    tableRowEven: "transparent",
    tableRowOdd: indigo.navy,
    codeTokenColors: {
      keyword: "#c792ea",
      string: "#c3e88d",
      comment: "#94a3b8",
      number: "#f78c6c",
      operator: "#89ddff",
      punctuation: "#89ddff",
      type: "#ffcb6b",
    },
    highlight: "#713f12",
    alerts: {
      note: "#4493f8",
      tip: "#3fb950",
      important: "#ab7df8",
      warning: "#d29922",
      caution: "#f85149",
    },
  },
};

export type PartialMarkdownTheme = {
  [K in keyof MarkdownTheme]?: K extends "showCodeLanguage" | "headingWeight"
    ? MarkdownTheme[K]
    : MarkdownTheme[K] extends object
      ? Partial<MarkdownTheme[K]>
      : MarkdownTheme[K];
};

type InlineNodeType =
  | "text"
  | "bold"
  | "italic"
  | "strikethrough"
  | "link"
  | "code_inline"
  | "html_inline"
  | "math_inline"
  | "highlight"
  | "insert"
  | "superscript"
  | "subscript"
  | "footnote_reference";
type BlockNodeType =
  | "document"
  | "heading"
  | "paragraph"
  | "blockquote"
  | "code_block"
  | "horizontal_rule"
  | "image"
  | "list"
  | "list_item"
  | "task_list_item"
  | "table"
  | "table_cell"
  | "math_block"
  | "html_block"
  | "footnote_section"
  | "footnote_definition"
  | "details";

/**
 * Per-node style overrides. Inline nodes draw inside their paragraph text,
 * so they take text keys only. Block nodes also take `layout` and `style`
 * for the view that holds them.
 */
export type NodeStyleOverrides = Partial<
  { [K in InlineNodeType]: MarkdownTextStyle } & {
    [K in BlockNodeType]: MarkdownNodeStyle;
  }
>;

export type StylingStrategy = "opinionated" | "minimal";

export const minimalMarkdownTheme: MarkdownTheme = {
  colors: {
    text: undefined,
    textMuted: undefined,
    heading: undefined,
    link: indigo.royal,
    code: undefined,
    codeBackground: "transparent",
    codeLanguage: indigo.slate,
    blockquote: indigo.periwinkle,
    border: indigo.haze,
    surface: "transparent",
    surfaceLight: "transparent",
    accent: indigo.royal,
    tableBorder: indigo.haze,
    tableHeader: "transparent",
    tableHeaderText: undefined,
    tableRowEven: "transparent",
    tableRowOdd: "transparent",
  },
  spacing: {
    xs: 0,
    s: 0,
    m: 0,
    l: 0,
    xl: 0,
  },
  fontSizes: {
    xs: 12,
    s: 14,
    m: 16,
    l: 18,
    xl: 22,
    h1: 32,
    h2: 26,
    h3: 22,
    h4: 18,
    h5: 16,
    h6: 14,
  },
  fontFamilies: {
    regular: undefined,
    heading: undefined,
    mono: undefined,
  },
  headingWeight: undefined,
  borderRadius: {
    s: 0,
    m: 0,
    l: 0,
  },
  showCodeLanguage: false,
};


export const mergeThemes = (
  base: MarkdownTheme,
  partial?: PartialMarkdownTheme,
): MarkdownTheme => {
  if (!partial) return base;

  const partialColors = partial.colors;
  return {
    colors: {
      ...base.colors,
      ...partialColors,
      ...(partialColors?.codeTokenColors
        ? {
            codeTokenColors: {
              ...base.colors.codeTokenColors,
              ...partialColors.codeTokenColors,
            },
          }
        : {}),
    },
    spacing: { ...base.spacing, ...partial.spacing },
    fontSizes: { ...base.fontSizes, ...partial.fontSizes },
    fontFamilies: { ...base.fontFamilies, ...partial.fontFamilies },
    borderRadius: { ...base.borderRadius, ...partial.borderRadius },
    headingWeight: partial.headingWeight ?? base.headingWeight,
    showCodeLanguage: partial.showCodeLanguage ?? base.showCodeLanguage,
  };
};
