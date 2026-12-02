import "./setup";
import { describe, expect, it } from "bun:test";
import type { MarkdownNode } from "../headless";
import {
  applyTextStyle,
  baseTextAttributes,
  displayMathBlock,
  flattenInline,
  isRtlText,
  sameRuns,
} from "../render/text-runs";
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

describe("inline code size", () => {
  it("is one step smaller than body text and keeps the ratio in a heading", () => {
    const code: MarkdownNode = { type: "code_inline", content: "x" };
    const sizeAt = (fontSize: number) =>
      flattenInline([code], { ...baseTextAttributes(theme), fontSize }, theme, undefined).runs[0]?.fontSize;
    expect(sizeAt(theme.fontSizes.m)).toBe(theme.fontSizes.s);
    expect(sizeAt(theme.fontSizes.h1)).toBe((theme.fontSizes.h1 * theme.fontSizes.s) / theme.fontSizes.m);
    // Text that is already small, such as a table cell, keeps its size.
    expect(sizeAt(theme.fontSizes.xs)).toBe(theme.fontSizes.xs);
  });
});

describe("line break tags", () => {
  it("turns <br> in text into a line break", () => {
    const block = flatten([text("one<br>two<br/>three<BR />four")]);
    expect(block.text).toBe("one\ntwo\nthree\nfour");
    expect(block.runs).toHaveLength(1);
  });

  it("turns a <br> html node into a line break and keeps other tags as text", () => {
    const block = flatten([
      text("a"),
      { type: "html_inline", content: "<br>" },
      text("b"),
      { type: "html_inline", content: "<kbd>" },
    ]);
    expect(block.text).toBe("a\nb<kbd>");
    // The break is body text, not muted like a tag shown as source.
    expect(block.runs[0]?.text).toBe("a\nb");
  });

  it("keeps text without tags as it is", () => {
    expect(flatten([text("1 < 2 and a <b")]).text).toBe("1 < 2 and a <b");
  });
});

describe("images in a text block", () => {
  it("shows the alt text of an image inside a link as the link text", () => {
    const block = flatten([
      { type: "link", href: "https://a.b", children: [{ type: "image", href: "https://a.b/i.svg", alt: "build passing" }] },
    ]);
    expect(block.text).toBe("build passing");
    expect(block.links).toEqual(["https://a.b"]);
    expect(block.runs[0]?.link).toBe(0);
  });

  it("falls back to the title and shows nothing for an image with neither", () => {
    expect(flatten([{ type: "image", href: "u", title: "A title" }]).text).toBe("A title");
    expect(flatten([{ type: "image", href: "u" }]).runs).toEqual([]);
  });
});

describe("text next to a block", () => {
  it("drops the spaces at the edge that touches the block, across runs", () => {
    const nodes: MarkdownNode[] = [
      { type: "image", href: "u" },
      text(" "),
      { type: "bold", children: [text(" after ")] },
      text("end "),
    ];
    const block = flattenInline(nodes, baseTextAttributes(theme), theme, undefined, 1, 4);
    expect(block.runs.map((run) => run.text)).toEqual(["after ", "end "]);
    expect(block.text).toBe("after end ");
    const before = flattenInline(nodes, baseTextAttributes(theme), theme, undefined, 1, 3);
    expect(before.text).toBe("after");
  });
});

describe("isRtlText", () => {
  it("follows the first strong character", () => {
    expect(isRtlText("مرحبا hello")).toBe(true);
    expect(isRtlText("שלום")).toBe(true);
    expect(isRtlText("hello مرحبا")).toBe(false);
    expect(isRtlText("123 - مرحبا")).toBe(true);
    expect(isRtlText("😀 → مرحبا")).toBe(true);
    expect(isRtlText("你好 مرحبا")).toBe(false);
    expect(isRtlText("1 + 2 = 3")).toBe(false);
    expect(isRtlText("")).toBe(false);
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
