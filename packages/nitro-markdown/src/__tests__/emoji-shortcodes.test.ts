import "./setup";
import { describe, expect, it } from "bun:test";
import type { MarkdownNode } from "../headless";
import { DEFAULT_EMOJI_SHORTCODES, emojiShortcodes } from "../plugins/emoji-shortcodes";

const text = (content: string): MarkdownNode => ({ type: "text", content });
const run = (ast: MarkdownNode, extra?: Record<string, string>): MarkdownNode => emojiShortcodes(extra).afterParse!(ast);

describe("emojiShortcodes", () => {
  it("replaces known shortcodes in text and keeps unknown ones", () => {
    const ast: MarkdownNode = {
      type: "document",
      children: [{ type: "paragraph", children: [text("Ship it :rocket: :+1: :not_a_code: 10:30:45")] }],
    };
    expect(run(ast).children?.[0]?.children?.[0]?.content).toBe("Ship it 🚀 👍 :not_a_code: 10:30:45");
  });

  it("leaves code, math and HTML as written", () => {
    const ast: MarkdownNode = {
      type: "document",
      children: [
        { type: "paragraph", children: [{ type: "code_inline", content: ":rocket:" }] },
        { type: "code_block", children: [text(":rocket:")] },
        { type: "math_inline", children: [text(":x:")] },
      ],
    };
    expect(run(ast)).toBe(ast);
  });

  it("keeps the identity of nodes without a shortcode and does not change its input", () => {
    const plain: MarkdownNode = { type: "paragraph", children: [text("plain: text")] };
    const withCode: MarkdownNode = { type: "paragraph", children: [text(":tada:")] };
    const ast: MarkdownNode = { type: "document", children: [plain, withCode] };
    const result = run(ast);
    expect(result).not.toBe(ast);
    expect(result.children?.[0]).toBe(plain);
    expect(result.children?.[1]?.children?.[0]?.content).toBe("🎉");
    expect(withCode.children?.[0]?.content).toBe(":tada:");
  });

  it("takes extra shortcodes, which win over the defaults", () => {
    const ast = text(":shipit: :rocket: :toString:");
    expect(run(ast, { shipit: "🐿️", rocket: "R" }).content).toBe("🐿️ R :toString:");
    expect(DEFAULT_EMOJI_SHORTCODES.rocket).toBe("🚀");
  });
});
