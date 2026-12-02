import { processColor, type ColorValue } from "nitro-ui-renderer";
import type { MarkdownNode } from "../headless";
import type { MarkdownTextRun } from "../specs/MarkdownTextView.nitro";
import type {
  MarkdownFontWeight,
  MarkdownTextStyle,
  MarkdownTheme,
  NodeStyleOverrides,
} from "../theme";
import { parseHtmlTag } from "../utils/html-to-ast";
import { normalizeInlineMathContent } from "../utils/math-content";
import { isHtmlComment } from "./block-model";
import { readTextContent } from "../utils/text-content";

/** Fully resolved text attributes; every run carries all of them. */
export type TextAttributes = Omit<MarkdownTextRun, "text" | "link" | "math">;

/** The text of one paragraph, heading or cell, ready for the native text view. */
export type TextBlock = {
  runs: MarkdownTextRun[];
  /** Hrefs indexed by `MarkdownTextRun.link`. */
  links: string[];
  /** The plain text, read by screen readers. */
  text: string;
};

/** The href that a footnote reference gives to `onLinkPress`, before its label. */
export const FOOTNOTE_HREF_PREFIX = "#footnote-";

const BLACK = 0x000000ff;
const NO_BACKGROUND = 0;

export const toColor = (value: ColorValue | undefined, fallback: number): number =>
  value === undefined ? fallback : processColor(value);

export const toFontWeight = (value: MarkdownFontWeight | undefined, fallback: number): number => {
  if (value === undefined) return fallback;
  if (value === "normal") return 400;
  if (value === "bold") return 700;
  return Number.isFinite(value) ? value : fallback;
};

/** Merges a text style over resolved attributes. Undefined keys keep the parent value. */
export const applyTextStyle = (
  base: TextAttributes,
  style: MarkdownTextStyle | undefined,
): TextAttributes => {
  if (!style) return base;
  const decoration = style.textDecorationLine;
  return {
    color: toColor(style.color, base.color),
    fontSize: style.fontSize ?? base.fontSize,
    fontWeight: toFontWeight(style.fontWeight, base.fontWeight),
    italic: style.fontStyle === undefined ? base.italic : style.fontStyle === "italic",
    monospace: base.monospace,
    baseline: base.baseline,
    fontFamily: style.fontFamily ?? base.fontFamily,
    strikethrough:
      decoration === undefined ? base.strikethrough : decoration.includes("line-through"),
    underline: decoration === undefined ? base.underline : decoration.includes("underline"),
    background: toColor(style.backgroundColor, base.background),
  };
};

/** The attributes of body text, before node styles. */
export const baseTextAttributes = (theme: MarkdownTheme): TextAttributes => ({
  color: toColor(theme.colors.text, BLACK),
  fontSize: theme.fontSizes.m,
  fontWeight: 400,
  italic: false,
  monospace: false,
  baseline: "normal",
  fontFamily: theme.fontFamilies.regular ?? "",
  strikethrough: false,
  underline: false,
  background: NO_BACKGROUND,
});

export const INLINE_TYPES: ReadonlySet<MarkdownNode["type"]> = new Set([
  "text",
  "bold",
  "italic",
  "strikethrough",
  "link",
  "code_inline",
  "soft_break",
  "line_break",
  "html_inline",
  "math_inline",
  "highlight",
  "insert",
  "superscript",
  "subscript",
  "footnote_reference",
]);

export const isInlineNode = (node: MarkdownNode): boolean => INLINE_TYPES.has(node.type);

// With `options.html` a `<br>` is an HTML node. Without it the parser gives a line break.
const BREAK_TAG = /^<br\s*\/?>$/i;

/** The inline HTML tags that style the text between them. Other tags show as source. */
type InlineTag = "bold" | "italic" | "strike" | "underline" | "mark" | "sub" | "sup" | "code";

// A Map: tag names come from the document, and a plain object also answers for `constructor`.
const INLINE_TAGS: ReadonlyMap<string, InlineTag> = new Map([
  ["b", "bold"],
  ["strong", "bold"],
  ["i", "italic"],
  ["em", "italic"],
  ["s", "strike"],
  ["del", "strike"],
  ["strike", "strike"],
  ["u", "underline"],
  ["ins", "underline"],
  ["mark", "mark"],
  ["sub", "sub"],
  ["sup", "sup"],
  ["code", "code"],
  ["kbd", "code"],
]);

// Hebrew, Arabic and their presentation forms.
const isRtlCode = (code: number): boolean =>
  (code >= 0x0590 && code <= 0x08ff) || (code >= 0xfb1d && code <= 0xfdff) || (code >= 0xfe70 && code <= 0xfeff);

// Letters of left-to-right scripts. Digits, punctuation, symbols and emoji have no direction.
const isLtrCode = (code: number): boolean =>
  (code >= 0x41 && code <= 0x5a) ||
  (code >= 0x61 && code <= 0x7a) ||
  (code >= 0xc0 && code < 0x0590) ||
  (code >= 0x0900 && code < 0x2000) ||
  (code >= 0x2c00 && code < 0xd800) ||
  (code >= 0xf900 && code < 0xfb1d);

const DIRECTION_SCAN_CHARS = 256;

/** True when the first letter of the text belongs to a right-to-left script. */
export const isRtlText = (text: string): boolean => {
  const end = Math.min(text.length, DIRECTION_SCAN_CHARS);
  for (let index = 0; index < end; index += 1) {
    const code = text.charCodeAt(index);
    if (isRtlCode(code)) return true;
    if (isLtrCode(code)) return false;
  }
  return false;
};

type FlattenContext = {
  theme: MarkdownTheme;
  styles: NodeStyleOverrides | undefined;
  runs: MarkdownTextRun[];
  links: string[];
  text: string;
  /** The inline HTML tags that are open, outermost first. */
  tags: InlineTag[];
  /** The link index of the open HTML `<a href>`, or -1. */
  anchor: number;
  /** How many `<script>` or `<style>` tags are open: their content does not show. */
  hidden: number;
};

const sameAttributes = (a: MarkdownTextRun, b: TextAttributes, link: number): boolean =>
  a.link === link &&
  a.baseline === b.baseline &&
  a.color === b.color &&
  a.fontSize === b.fontSize &&
  a.fontWeight === b.fontWeight &&
  a.italic === b.italic &&
  a.monospace === b.monospace &&
  a.fontFamily === b.fontFamily &&
  a.strikethrough === b.strikethrough &&
  a.underline === b.underline &&
  a.background === b.background;

/** True when two run lists draw the same text. */
export const sameRuns = (a: readonly MarkdownTextRun[], b: readonly MarkdownTextRun[]): boolean => {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    const left = a[index]!;
    const right = b[index]!;
    if (left.text !== right.text || left.math !== right.math || !sameAttributes(left, right, right.link)) {
      return false;
    }
  }
  return true;
};

const pushText = (
  ctx: FlattenContext,
  text: string,
  attributes: TextAttributes,
  link: number,
): void => {
  if (text.length === 0 || ctx.hidden > 0) return;
  ctx.text += text;
  let drawn = ctx.tags.length > 0 ? applyInlineTags(ctx, attributes) : attributes;
  if (ctx.anchor >= 0 && link < 0) {
    // Text inside an HTML `<a href>`.
    link = ctx.anchor;
    drawn = applyTextStyle(
      { ...drawn, color: toColor(ctx.theme.colors.link, drawn.color), underline: true },
      ctx.styles?.link,
    );
  }
  const previous = ctx.runs[ctx.runs.length - 1];
  if (previous && previous.math === "none" && sameAttributes(previous, drawn, link)) {
    previous.text += text;
    return;
  }
  ctx.runs.push({ ...drawn, text, link, math: "none" });
};

// Raised and lowered text is three quarters of the size of the text around it.
const SCRIPT_SIZE_RATIO = 0.75;

const scriptAttributes = (
  attributes: TextAttributes,
  baseline: "superscript" | "subscript",
): TextAttributes =>
  // Nested scripts do not shrink again: the text must stay readable.
  attributes.baseline === "normal"
    ? { ...attributes, baseline, fontSize: attributes.fontSize * SCRIPT_SIZE_RATIO }
    : { ...attributes, baseline };

const highlightAttributes = (ctx: FlattenContext, attributes: TextAttributes): TextAttributes => ({
  ...attributes,
  background: toColor(ctx.theme.colors.highlight, attributes.background),
});

/** Applies the open inline HTML tags to the text between them. */
const applyInlineTags = (ctx: FlattenContext, attributes: TextAttributes): TextAttributes => {
  let result = attributes;
  for (const tag of ctx.tags) {
    switch (tag) {
      case "bold":
        result = { ...result, fontWeight: 700 };
        break;
      case "italic":
        result = { ...result, italic: true };
        break;
      case "strike":
        result = { ...result, strikethrough: true };
        break;
      case "underline":
        result = { ...result, underline: true };
        break;
      case "mark":
        result = highlightAttributes(ctx, result);
        break;
      case "sub":
        result = scriptAttributes(result, "subscript");
        break;
      case "sup":
        result = scriptAttributes(result, "superscript");
        break;
      case "code":
        result = inlineCodeAttributes(ctx, result);
        break;
    }
  }
  return result;
};

// Tags whose content is not text for a reader.
const HIDDEN_CONTENT_TAGS: ReadonlySet<string> = new Set(["script", "style"]);

/**
 * Reads one inline HTML tag, as a browser does: a known tag styles or links the text
 * that follows, an image shows its alt text, and a tag with no meaning here shows
 * nothing and keeps its text. Returns false for HTML that is not a tag.
 */
const readInlineTag = (
  ctx: FlattenContext,
  html: string,
  attributes: TextAttributes,
  link: number,
): boolean => {
  const tag = parseHtmlTag(html);
  if (!tag) return false;
  if (HIDDEN_CONTENT_TAGS.has(tag.name)) {
    ctx.hidden = Math.max(0, ctx.hidden + (tag.closing ? -1 : 1));
  } else if (tag.name === "img") {
    if (!tag.closing) pushText(ctx, tag.attributes.alt || tag.attributes.title || "", attributes, link);
  } else if (tag.name === "a") {
    // An anchor with no `href` is a name, not a link.
    if (tag.closing) ctx.anchor = -1;
    else if (tag.attributes.href !== undefined) ctx.anchor = ctx.links.push(tag.attributes.href) - 1;
  } else {
    const style = INLINE_TAGS.get(tag.name);
    // `<b />` opens nothing: it has no text to style.
    if (!style || tag.selfClosing) return true;
    if (!tag.closing) {
      ctx.tags.push(style);
    } else {
      const open = ctx.tags.lastIndexOf(style);
      if (open >= 0) ctx.tags.splice(open, 1);
    }
  }
  return true;
};

/** A formula is one run of its own: its text is TeX, so it never merges. */
const pushMath = (
  ctx: FlattenContext,
  tex: string,
  attributes: TextAttributes,
  link: number,
): void => {
  if (tex.length === 0) return;
  ctx.text += tex;
  ctx.runs.push({ ...attributes, text: tex, link, math: "inline" });
};

/** Code is one theme step smaller than body text, and keeps that ratio in larger text such as a heading. */
const inlineCodeFontSize = (theme: MarkdownTheme, fontSize: number): number => {
  const { s, m } = theme.fontSizes;
  return fontSize > m && m > 0 ? (fontSize * s) / m : Math.min(fontSize, s);
};

const inlineCodeAttributes = (
  ctx: FlattenContext,
  attributes: TextAttributes,
): TextAttributes => ({
  ...attributes,
  monospace: true,
  fontFamily: ctx.theme.fontFamilies.mono ?? "",
  fontSize: inlineCodeFontSize(ctx.theme, attributes.fontSize),
  color: toColor(ctx.theme.colors.code, attributes.color),
  background: toColor(ctx.theme.colors.codeBackground, NO_BACKGROUND),
});

/** TeX letters look small next to system text, so a formula is one theme step larger. */
const inlineMathAttributes = (
  ctx: FlattenContext,
  attributes: TextAttributes,
): TextAttributes => {
  const { m, l } = ctx.theme.fontSizes;
  return m > 0 ? { ...attributes, fontSize: (attributes.fontSize * l) / m } : attributes;
};

const visit = (
  ctx: FlattenContext,
  node: MarkdownNode,
  attributes: TextAttributes,
  link: number,
): void => {
  const { styles, theme } = ctx;
  switch (node.type) {
    case "text":
      pushText(ctx, node.content ?? "", applyTextStyle(attributes, styles?.text), link);
      return;
    case "highlight":
      visitChildren(ctx, node, applyTextStyle(highlightAttributes(ctx, attributes), styles?.highlight), link);
      return;
    case "insert":
      visitChildren(ctx, node, applyTextStyle({ ...attributes, underline: true }, styles?.insert), link);
      return;
    case "superscript":
    case "subscript":
      visitChildren(ctx, node, applyTextStyle(scriptAttributes(attributes, node.type), styles?.[node.type]), link);
      return;
    case "footnote_reference": {
      // A raised number. A press gives `#footnote-<label>` to `onLinkPress`.
      const label = node.content ?? "";
      ctx.links.push(`${FOOTNOTE_HREF_PREFIX}${label}`);
      pushText(
        ctx,
        String(node.start ?? label),
        applyTextStyle(
          {
            ...scriptAttributes(attributes, "superscript"),
            color: toColor(theme.colors.link, attributes.color),
          },
          styles?.footnote_reference,
        ),
        ctx.links.length - 1,
      );
      return;
    }
    case "image":
      // An image inside a link, a heading or a table cell: its alt text stands for it.
      pushText(ctx, node.alt || node.title || "", attributes, link);
      return;
    case "soft_break":
      pushText(ctx, " ", attributes, link);
      return;
    case "line_break":
      pushText(ctx, "\n", attributes, link);
      return;
    case "bold":
      visitChildren(ctx, node, applyTextStyle({ ...attributes, fontWeight: 700 }, styles?.bold), link);
      return;
    case "italic":
      visitChildren(ctx, node, applyTextStyle({ ...attributes, italic: true }, styles?.italic), link);
      return;
    case "strikethrough":
      visitChildren(
        ctx,
        node,
        applyTextStyle({ ...attributes, strikethrough: true }, styles?.strikethrough),
        link,
      );
      return;
    case "link": {
      const linkIndex = ctx.links.length;
      ctx.links.push(node.href ?? "");
      const linkAttributes = applyTextStyle(
        { ...attributes, color: toColor(theme.colors.link, attributes.color), underline: true },
        styles?.link,
      );
      visitChildren(ctx, node, linkAttributes, linkIndex);
      return;
    }
    case "code_inline":
      pushText(
        ctx,
        node.content ?? "",
        applyTextStyle(inlineCodeAttributes(ctx, attributes), styles?.code_inline),
        link,
      );
      return;
    case "math_inline":
      pushMath(
        ctx,
        normalizeInlineMathContent(node.content ?? readTextContent(node)),
        applyTextStyle(inlineMathAttributes(ctx, attributes), styles?.math_inline),
        link,
      );
      return;
    case "html_inline":
      if (isHtmlComment(node.content ?? "")) return;
      if (BREAK_TAG.test(node.content ?? "")) {
        pushText(ctx, "\n", applyTextStyle(attributes, styles?.text), link);
        return;
      }
      if (readInlineTag(ctx, node.content ?? "", attributes, link)) return;
      // HTML that is not a tag, such as a processing instruction, shows as source.
      pushText(
        ctx,
        node.content ?? "",
        applyTextStyle({ ...attributes, color: toColor(theme.colors.textMuted, attributes.color) }, styles?.html_inline),
        link,
      );
      return;
    default:
      // A block inside inline content (never produced by the parser): keep its text.
      visitChildren(ctx, node, attributes, link);
  }
};

const visitChildren = (
  ctx: FlattenContext,
  node: MarkdownNode,
  attributes: TextAttributes,
  link: number,
): void => {
  if (!node.children) return;
  for (const child of node.children) visit(ctx, child, attributes, link);
};

/**
 * Turns inline nodes into styled runs for one native text view.
 * Adjacent runs with the same attributes merge, so plain text is one run.
 */
export const flattenInline = (
  nodes: readonly MarkdownNode[],
  attributes: TextAttributes,
  theme: MarkdownTheme,
  styles: NodeStyleOverrides | undefined,
  start = 0,
  end = nodes.length,
): TextBlock => {
  const ctx: FlattenContext = { theme, styles, runs: [], links: [], text: "", tags: [], anchor: -1, hidden: 0 };
  for (let index = start; index < end; index += 1) {
    visit(ctx, nodes[index]!, attributes, -1);
  }
  // A block between this text and its neighbors (an image) takes the place of the spaces around it.
  if (start > 0) trimEdgeRun(ctx, "start");
  if (end < nodes.length) trimEdgeRun(ctx, "end");
  return { runs: ctx.runs, links: ctx.links, text: ctx.text };
};

const trimEdgeRun = (ctx: FlattenContext, edge: "start" | "end"): void => {
  // A run of only spaces goes away, and the trim goes on in the next run.
  for (;;) {
    const index = edge === "start" ? 0 : ctx.runs.length - 1;
    const run = ctx.runs[index];
    if (!run || run.math !== "none") return;
    const before = run.text.length;
    run.text = edge === "start" ? run.text.trimStart() : run.text.trimEnd();
    const removed = before - run.text.length;
    ctx.text = edge === "start" ? ctx.text.slice(removed) : ctx.text.slice(0, ctx.text.length - removed);
    if (run.text.length > 0) return;
    ctx.runs.splice(index, 1);
  }
};

/** One run of plain text, for code blocks and other text the parser does not style. */
export const plainTextBlock = (text: string, attributes: TextAttributes): TextBlock => ({
  runs: text.length === 0 ? [] : [{ ...attributes, text, link: -1, math: "none" }],
  links: [],
  text,
});

/** One display formula as a text block of its own. */
export const displayMathBlock = (tex: string, attributes: TextAttributes): TextBlock => {
  const text = tex.trim();
  return {
    runs: text.length === 0 ? [] : [{ ...attributes, text, link: -1, math: "display" }],
    links: [],
    text,
  };
};
