import type { MarkdownNode } from "../headless";
import { htmlToAst, tokenizeHtml } from "./html-to-ast";

const DETAILS_START = /^\s*<details[\s>]/i;

/** The `<details>` tags of an HTML block. A tag inside a comment, a script or a quoted value is not one. */
type DetailsTags = {
  /** How many the block leaves open (negative: it closes more than it opens). */
  depth: number;
  /** Where the last closing tag starts and ends, or -1. */
  closeStart: number;
  closeEnd: number;
};

const detailsTags = (node: MarkdownNode): DetailsTags => {
  const tags: DetailsTags = { depth: 0, closeStart: -1, closeEnd: -1 };
  if (node.type !== "html_block" || !(node.content ?? "").toLowerCase().includes("details")) return tags;
  for (const token of tokenizeHtml(node.content ?? "")) {
    if ("text" in token || token.tag.name !== "details") continue;
    if (!token.tag.closing) {
      tags.depth += 1;
    } else {
      tags.depth -= 1;
      tags.closeStart = token.start;
      tags.closeEnd = token.end;
    }
  }
  return tags;
};

const group = (children: readonly MarkdownNode[]): readonly MarkdownNode[] => {
  let result: MarkdownNode[] | null = null;
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index]!;
    let depth = child.type === "html_block" && DETAILS_START.test(child.content ?? "") ? detailsTags(child).depth : 0;
    if (depth <= 0) {
      result?.push(child);
      continue;
    }
    // The blocks up to the HTML block that closes the element are its content.
    let end = index + 1;
    let closing: DetailsTags | null = null;
    while (end < children.length && depth > 0) {
      const tags = detailsTags(children[end]!);
      depth += tags.depth;
      if (depth <= 0) closing = tags;
      end += 1;
    }
    const inside = children.slice(index + 1, closing ? end - 1 : end);
    const closingHtml = closing ? (children[end - 1]!.content ?? "") : "";
    const opened = htmlToAst(child.content ?? "");
    const details = opened.find((node) => node.type === "details");
    result ??= children.slice(0, index);
    if (!details) {
      result.push(...children.slice(index, end));
    } else {
      const before = closing ? htmlToAst(closingHtml.slice(0, closing.closeStart)) : [];
      result.push(
        ...opened.map((node) =>
          node === details ? { ...details, children: [...(details.children ?? []), ...inside, ...before] } : node,
        ),
      );
      const after = closing ? closingHtml.slice(closing.closeEnd) : "";
      if (after.trim().length > 0) result.push({ type: "html_block", content: after });
    }
    index = end - 1;
  }
  return result ?? children;
};

const grouped = new WeakMap<readonly MarkdownNode[], readonly MarkdownNode[]>();

/**
 * Joins a `<details>` that spans several blocks into one `details` node. Markdown ends
 * an HTML block at a blank line, so the opening tag, the Markdown inside and the closing
 * tag arrive as sibling blocks. Children with no such element come back as they are.
 * The result is kept per children array, so a render does not make new nodes.
 */
export const groupHtmlDetails = (children: readonly MarkdownNode[]): readonly MarkdownNode[] => {
  let needsGroup = false;
  for (const child of children) {
    if (child.type === "html_block" && DETAILS_START.test(child.content ?? "")) {
      needsGroup = true;
      break;
    }
  }
  if (!needsGroup) return children;
  let result = grouped.get(children);
  if (!result) {
    result = group(children);
    grouped.set(children, result);
  }
  return result;
};
