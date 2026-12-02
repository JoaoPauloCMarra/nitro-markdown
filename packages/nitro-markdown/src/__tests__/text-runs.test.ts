import "./setup";
import { describe, expect, it } from "bun:test";
import type { MarkdownNode } from "../headless";
import { applyTextStyle, baseTextAttributes, displayMathBlock, flattenInline, sameRuns } from "../render/text-runs";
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

  it("makes inline math a math run that carries the TeX source", () => {
    const block = flatten([text("Area "), { type: "math_inline", children: [text("\\pi r^2")] }, text(" ok")]);
    expect(block.text).toBe("Area \\pi r^2 ok");
    expect(block.runs.map((run) => [run.math, run.text])).toEqual([
      ["none", "Area "],
      ["inline", "\\pi r^2"],
      ["none", " ok"],
    ]);
    // The formula follows the text around it, one theme size step larger.
    expect(block.runs[1]).toEqual(
      expect.objectContaining({
        monospace: false,
        background: 0,
        color: block.runs[0]?.color,
        fontSize: (theme.fontSizes.m * theme.fontSizes.l) / theme.fontSizes.m,
      }),
    );
  });

  it("never merges math runs with each other or with text", () => {
    const block = flatten([
      { type: "math_inline", content: "$a$" },
      { type: "math_inline", content: "$b$" },
      text("c"),
    ]);
    expect(block.runs.map((run) => run.text)).toEqual(["a", "b", "c"]);
  });

  it("keeps the link and the math_inline style on a math run", () => {
    const block = flattenInline(
      [{ type: "link", href: "https://a.b", children: [{ type: "math_inline", content: "x" }] }],
      baseTextAttributes(theme),
      theme,
      { math_inline: { color: "#ff0000", fontSize: 30 } },
    );
    expect(block.runs[0]).toEqual(
      expect.objectContaining({ math: "inline", link: 0, color: 0xff0000ff, fontSize: 30 }),
    );
  });

  it("styles inline code as monospace on the code background", () => {
    const block = flatten([{ type: "code_inline", content: "x()" }]);
    expect(block.runs[0]).toEqual(expect.objectContaining({ text: "x()", monospace: true }));
    expect(block.runs[0]?.background).not.toBe(0);
  });
});

describe("sameRuns", () => {
  it("is true for runs rebuilt from the same content and false for any changed field", () => {
    const nodes: MarkdownNode[] = [text("a "), { type: "math_inline", content: "$x$" }, text(" b")];
    const first = flatten(nodes).runs;
    expect(sameRuns(first, flatten(nodes).runs)).toBe(true);
    expect(sameRuns(first, first.slice(0, 2))).toBe(false);
    for (const change of [{ text: "c" }, { color: 1 }, { link: 3 }, { math: "display" as const }, { italic: true }]) {
      expect(sameRuns(first, [{ ...first[0]!, ...change }, ...first.slice(1)])).toBe(false);
    }
  });
});

describe("displayMathBlock", () => {
  it("is one display math run with the TeX as its text", () => {
    const attributes = baseTextAttributes(theme);
    const block = displayMathBlock("E = mc^2", attributes);
    expect(block.runs).toEqual([{ ...attributes, text: "E = mc^2", link: -1, math: "display" }]);
    expect(block.text).toBe("E = mc^2");
    expect(displayMathBlock("  \n", attributes).runs).toEqual([]);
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
