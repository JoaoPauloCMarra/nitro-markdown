import "./setup";
import { describe, expect, it } from "bun:test";
import type { MarkdownNode } from "../headless";
import { applyTextStyle, baseTextAttributes, flattenInline } from "../render/text-runs";
import { defaultMarkdownTheme } from "../theme";

const theme = defaultMarkdownTheme;
const flatten = (nodes: MarkdownNode[]) => flattenInline(nodes, baseTextAttributes(theme), theme, undefined);
const text = (content: string): MarkdownNode => ({ type: "text", content });

describe("flattenInline", () => {
  it("merges adjacent runs with equal attributes", () => {
    const block = flatten([text("a"), text("b"), { type: "bold", children: [text("c")] }]);
    expect(block.runs.map((run) => run.text)).toEqual(["ab", "c"]);
    expect(block.runs[1]?.fontWeight).toBe(700);
    expect(block.text).toBe("abc");
  });

  it("collects links and tags their runs", () => {
    const block = flatten([
      { type: "link", href: "https://a.b", children: [text("one")] },
      text(" "),
      { type: "link", href: "https://c.d", children: [text("two")] },
    ]);
    expect(block.links).toEqual(["https://a.b", "https://c.d"]);
    expect(block.runs.map((run) => run.link)).toEqual([0, -1, 1]);
    expect(block.runs[0]?.underline).toBe(true);
  });

  it("shows inline math whose TeX is stored in child text nodes", () => {
    const block = flatten([text("Area "), { type: "math_inline", children: [text("\\pi r^2")] }]);
    expect(block.text).toBe("Area \\pi r^2");
    expect(block.runs[1]?.monospace).toBe(true);
  });

  it("styles inline code as monospace on the code background", () => {
    const block = flatten([{ type: "code_inline", content: "x()" }]);
    expect(block.runs[0]).toEqual(expect.objectContaining({ text: "x()", monospace: true }));
    expect(block.runs[0]?.background).not.toBe(0);
  });
});

describe("applyTextStyle", () => {
  it("keeps the parent font weight when a style gives a non-finite weight", () => {
    const base = baseTextAttributes(defaultMarkdownTheme);
    for (const fontWeight of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(applyTextStyle(base, { fontWeight: fontWeight as never }).fontWeight).toBe(base.fontWeight);
    }
  });
});
