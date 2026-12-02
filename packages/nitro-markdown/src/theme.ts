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

export const defaultMarkdownTheme: MarkdownTheme = {
  colors: {
    text: "#0f172a",
    textMuted: "#64748b",
    heading: "#0f172a",
    link: "#2563eb",
    code: "#0f172a",
    codeBackground: "#f1f5f9",
    codeLanguage: "#94a3b8",
    blockquote: "#cbd5f5",
    border: "#e2e8f0",
    surface: "#ffffff",
    surfaceLight: "#f8fafc",
    accent: "#2563eb",
    tableBorder: "#e2e8f0",
    tableHeader: "#f8fafc",
    tableHeaderText: "#64748b",
    tableRowEven: "transparent",
    tableRowOdd: "#f8fafc",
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
    text: "#e2e8f0",
    textMuted: "#94a3b8",
    heading: "#f8fafc",
    link: "#60a5fa",
    code: "#e2e8f0",
    codeBackground: "#1e293b",
    codeLanguage: "#64748b",
    blockquote: "#475569",
    border: "#334155",
    surface: "#0f172a",
    surfaceLight: "#1e293b",
    accent: "#60a5fa",
    tableBorder: "#334155",
    tableHeader: "#1e293b",
    tableHeaderText: "#94a3b8",
    tableRowEven: "transparent",
    tableRowOdd: "#1e293b",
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
    link: "#2563eb",
    code: undefined,
    codeBackground: "transparent",
    codeLanguage: "#94a3b8",
    blockquote: "#cbd5f5",
    border: "#e2e8f0",
    surface: "transparent",
    surfaceLight: "transparent",
    accent: "#2563eb",
    tableBorder: "#e2e8f0",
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
