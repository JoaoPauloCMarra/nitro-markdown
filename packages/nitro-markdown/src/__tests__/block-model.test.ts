import "./setup";
import { describe, expect, it } from "bun:test";
import type { MarkdownNode } from "../headless";
import {
  isHtmlComment,
  isImageLink,
  isLooseItem,
  isMediaNode,
  orderedMarkerWidth,
  readAlert,
} from "../render/block-model";

const text = (content: string): MarkdownNode => ({ type: "text", content });
const image: MarkdownNode = { type: "image", href: "https://a.b/i.png", alt: "badge" };
const paragraph = (...children: MarkdownNode[]): MarkdownNode => ({ type: "paragraph", children });
const quote = (...children: MarkdownNode[]): MarkdownNode => ({ type: "blockquote", children });

describe("isImageLink", () => {
  it("is true for a link that holds only images", () => {
    expect(isImageLink({ type: "link", href: "https://a.b", children: [image] })).toBe(true);
    expect(isImageLink({ type: "link", href: "https://a.b", children: [image, text(" "), image] })).toBe(true);
  });

  it("is false for a link with text, an empty link and other nodes", () => {
    expect(isImageLink({ type: "link", href: "https://a.b", children: [image, text("docs")] })).toBe(false);
    expect(isImageLink({ type: "link", href: "https://a.b", children: [] })).toBe(false);
    expect(isImageLink({ type: "link", href: "https://a.b" })).toBe(false);
    expect(isImageLink(image)).toBe(false);
  });

  it("counts images and image links as media", () => {
    expect(isMediaNode(image)).toBe(true);
    expect(isMediaNode({ type: "link", href: "u", children: [image] })).toBe(true);
    expect(isMediaNode(text("a"))).toBe(false);
  });
});

describe("readAlert", () => {
  it("reads a GitHub alert and removes its marker line", () => {
    const alert = readAlert(
      quote(paragraph(text("[!WARNING]"), { type: "soft_break" }, text("Careful.")), paragraph(text("More."))),
    );
    expect(alert?.kind).toBe("warning");
    expect(alert?.children).toEqual([paragraph(text("Careful.")), paragraph(text("More."))]);
  });

  it("accepts every kind in any letter case and a marker with no text after it", () => {
    for (const kind of ["note", "tip", "important", "warning", "caution"] as const) {
      expect(readAlert(quote(paragraph(text(`[!${kind.toUpperCase()}]`))))).toEqual({ kind, children: [] });
    }
    expect(readAlert(quote(paragraph(text("[!Note]")), paragraph(text("Body."))))?.children).toEqual([
      paragraph(text("Body.")),
    ]);
  });

  it("is null for a plain quote, an unknown kind and a marker inside a sentence", () => {
    expect(readAlert(quote(paragraph(text("Just a quote."))))).toBeNull();
    expect(readAlert(quote(paragraph(text("[!DANGER]"))))).toBeNull();
    expect(readAlert(quote(paragraph(text("[!NOTE] same line"))))).toBeNull();
    expect(readAlert(quote({ type: "list", children: [] }))).toBeNull();
    expect(readAlert(quote())).toBeNull();
  });
});

describe("orderedMarkerWidth", () => {
  it("keeps the default width for one digit and grows with the widest number", () => {
    expect(orderedMarkerWidth(1, 9, 16)).toBe(22);
    expect(orderedMarkerWidth(1, 10, 16)).toBeGreaterThan(22);
    expect(orderedMarkerWidth(99, 3, 16)).toBeGreaterThan(orderedMarkerWidth(1, 10, 16));
    expect(orderedMarkerWidth(1, 10, 32)).toBeGreaterThan(orderedMarkerWidth(1, 10, 16));
  });
});

describe("isLooseItem", () => {
  it("is true when an item holds a paragraph", () => {
    expect(isLooseItem({ type: "list_item", children: [paragraph(text("a"))] })).toBe(true);
    expect(isLooseItem({ type: "list_item", children: [text("a")] })).toBe(false);
    expect(isLooseItem({ type: "list_item" })).toBe(false);
  });
});

describe("isHtmlComment", () => {
  it("is true only for text that is one HTML comment", () => {
    expect(isHtmlComment("<!-- note -->")).toBe(true);
    expect(isHtmlComment("  <!--\nmulti\nline\n-->\n")).toBe(true);
    expect(isHtmlComment("<!-- a --> text")).toBe(false);
    expect(isHtmlComment("<div>")).toBe(false);
    expect(isHtmlComment("")).toBe(false);
  });
});
