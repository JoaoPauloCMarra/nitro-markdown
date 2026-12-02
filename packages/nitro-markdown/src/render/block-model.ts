import type { MarkdownNode } from "../headless";
import { stripHeadingIdText } from "../utils/text-content";

/** Text that only separates images: a space or a line break between two badges. */
const isSeparator = (node: MarkdownNode): boolean =>
  node.type === "soft_break" ||
  node.type === "line_break" ||
  (node.type === "text" && (node.content ?? "").trim().length === 0);

/** A link that holds only images, such as a badge. It renders as a tappable image. */
export const isImageLink = (node: MarkdownNode): boolean => {
  if (node.type !== "link" || !node.children) return false;
  let images = 0;
  for (const child of node.children) {
    if (child.type === "image") images += 1;
    else if (!isSeparator(child)) return false;
  }
  return images > 0;
};

/** An image, alone or in a link. Media next to each other share a row. */
export const isMediaNode = (node: MarkdownNode): boolean => node.type === "image" || isImageLink(node);

export const isMediaSeparator = isSeparator;

export type AlertKind = "note" | "tip" | "important" | "warning" | "caution";

const ALERT_MARKER = /^\[!(note|tip|important|warning|caution)\]$/i;

/**
 * Reads a GitHub alert: a quote whose first line is `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`,
 * `[!WARNING]` or `[!CAUTION]`. Returns the quote's children without that line.
 */
export const readAlert = (
  quote: MarkdownNode,
): { kind: AlertKind; children: MarkdownNode[] } | null => {
  const first = quote.children?.[0];
  const marker = first?.type === "paragraph" ? first.children?.[0] : undefined;
  if (!first || marker?.type !== "text") return null;
  const match = ALERT_MARKER.exec(marker.content ?? "");
  const afterMarker = first.children![1];
  if (!match || (afterMarker && afterMarker.type !== "soft_break" && afterMarker.type !== "line_break")) {
    return null;
  }
  const body = first.children!.slice(2);
  const rest = quote.children!.slice(1);
  return {
    kind: match[1]!.toLowerCase() as AlertKind,
    children: body.length > 0 ? [{ ...first, children: body }, ...rest] : rest,
  };
};

const DEFAULT_MARKER_WIDTH = 22;
// A digit of the system font is about 0.6 of the font size wide.
const DIGIT_WIDTH_RATIO = 0.6;

/** The width that holds the widest number of an ordered list, so that the item text lines up. */
export const orderedMarkerWidth = (start: number, count: number, fontSize: number): number => {
  const widest = `${start + Math.max(count, 1) - 1}.`;
  return Math.max(DEFAULT_MARKER_WIDTH, Math.ceil(widest.length * fontSize * DIGIT_WIDTH_RATIO));
};

/** An item of a loose list holds paragraphs, which need space between them. */
export const isLooseItem = (item: MarkdownNode): boolean =>
  item.children?.some((child) => child.type === "paragraph") ?? false;

const HTML_COMMENT = /^\s*<!--[\s\S]*?-->\s*$/;

/** HTML that is one comment, which renders nothing. */
export const isHtmlComment = (html: string): boolean => {
  if (!HTML_COMMENT.test(html)) return false;
  // One comment only: `<!-- a --> text <!-- b -->` is not.
  return html.indexOf("-->") === html.lastIndexOf("-->");
};

const DEFINITION_MARKER = /^:[ \t]+/;

const startsDefinition = (line: readonly MarkdownNode[]): boolean =>
  line[0]?.type === "text" && DEFINITION_MARKER.test(line[0].content ?? "");

/**
 * Reads a definition list: a paragraph whose first line is the term and whose second
 * line starts with `: `. A later line with the marker starts one more definition, and a
 * line without it continues the definition before it. The result has no markers.
 */
export const readDefinitionList = (
  paragraph: MarkdownNode,
): { term: MarkdownNode[]; definitions: MarkdownNode[][] } | null => {
  const lines: MarkdownNode[][] = [[]];
  for (const child of paragraph.children ?? []) {
    if (child.type === "soft_break" || child.type === "line_break") lines.push([]);
    else lines[lines.length - 1]!.push(child);
  }
  const [term, first, ...rest] = lines;
  if (!term || term.length === 0 || startsDefinition(term) || !first || !startsDefinition(first)) return null;
  const definitions: MarkdownNode[][] = [];
  for (const line of [first, ...rest]) {
    const marker = startsDefinition(line) ? DEFINITION_MARKER.exec(line[0]!.content ?? "") : null;
    if (marker) {
      definitions.push([{ ...line[0]!, content: (line[0]!.content ?? "").slice(marker[0].length) }, ...line.slice(1)]);
    } else {
      // The line break inside a definition is a space, as in a paragraph.
      definitions[definitions.length - 1]!.push({ type: "soft_break" }, ...line);
    }
  }
  return { term, definitions };
};

/** The children of a heading without a trailing `{#id}`, which names the heading and is not text. */
export const stripHeadingId = (children: readonly MarkdownNode[]): readonly MarkdownNode[] => {
  const last = children[children.length - 1];
  if (last?.type !== "text") return children;
  const content = stripHeadingIdText(last.content ?? "");
  if (content === last.content) return children;
  const rest = children.slice(0, -1);
  return content.length > 0 ? [...rest, { ...last, content }] : rest;
};

/** The first text of a node, for its direction. Empty when it starts with something else. */
export const leadingText = (node: MarkdownNode): string => {
  let current: MarkdownNode | undefined = node;
  while (current) {
    if (current.type === "text" || current.type === "code_inline") return current.content ?? "";
    current = current.children?.[0];
  }
  return "";
};
