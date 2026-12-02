import type { MarkdownNode } from "../headless";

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
