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
  it("keeps <br> in a text node: the parser gives a line break node, and an escaped tag is text", () => {
    expect(flatten([text("one<br>two")]).text).toBe("one<br>two");
  });

  it("turns a <br> html node into a line break and shows nothing for a tag with no meaning", () => {
    const block = flatten([
      text("a"),
      { type: "html_inline", content: "<br>" },
      text("b"),
      { type: "html_inline", content: "<span class=\"x\">" },
      { type: "html_inline", content: "<?php x ?>" },
    ]);
    // Only HTML that is not a tag shows as source.
    expect(block.text).toBe("a\nb<?php x ?>");
    // The break is body text, not muted like a tag shown as source.
    expect(block.runs[0]?.text).toBe("a\nb");
  });

  it("keeps text without tags as it is", () => {
    expect(flatten([text("1 < 2 and a <b")]).text).toBe("1 < 2 and a <b");
  });
});

describe("inline HTML tags", () => {
  const html = (content: string): MarkdownNode => ({ type: "html_inline", content });
  const base = baseTextAttributes(theme);

  it("styles the text between a known pair of tags and hides the tags", () => {
    const block = flatten([
      text("H"),
      html("<sub>"),
      text("2"),
      html("</sub>"),
      text("O x"),
      html("<sup>"),
      text("2"),
      html("</sup>"),
      html("<mark>"),
      text("m"),
      html("</mark>"),
      html("<kbd>"),
      text("Ctrl"),
      html("</kbd>"),
      html("<u>"),
      html("<b>"),
      text("ub"),
      html("</b>"),
      html("</u>"),
      html("<del>"),
      html("<em>"),
      text("gone"),
      html("</em>"),
      html("</del>"),
    ]);
    expect(block.text).toBe("H2O x2mCtrlubgone");
    const byText = (value: string) => block.runs.find((run) => run.text === value);
    expect(block.runs[1]).toEqual(expect.objectContaining({ text: "2", baseline: "subscript", fontSize: base.fontSize * 0.75 }));
    expect(block.runs[3]).toEqual(expect.objectContaining({ text: "2", baseline: "superscript" }));
    expect(byText("m")?.background).not.toBe(0);
    expect(byText("Ctrl")?.monospace).toBe(true);
    expect(byText("ub")).toEqual(expect.objectContaining({ underline: true, fontWeight: 700 }));
    expect(byText("gone")).toEqual(expect.objectContaining({ strikethrough: true, italic: true }));
    // Text after the last closing tag is plain again.
    expect(flatten([html("<b>"), text("a"), html("</b>"), text("b")]).runs[1]?.fontWeight).toBe(400);
  });

  it("ignores a closing tag with nothing to close and a self-closing tag", () => {
    expect(flatten([text("a"), html("</sub>")]).text).toBe("a");
    const block = flatten([html("<b />"), text("plain")]);
    expect(block.text).toBe("plain");
    expect(block.runs[0]?.fontWeight).toBe(400);
  });

  it("makes the text of an anchor a link and shows the alt text of an image", () => {
    const block = flatten([
      text("See "),
      html("<a href=\"https://a.b/?x=1&amp;y=2\" target=\"_blank\">"),
      text("the "),
      html("<b>"),
      text("docs"),
      html("</b>"),
      html("</a>"),
      text(" and "),
      html("<img src=\"i.png\" alt=\"icon\">"),
      html("<a name=\"top\">"),
      text(" named"),
      html("</a>"),
    ]);
    expect(block.text).toBe("See the docs and icon named");
    expect(block.links).toEqual(["https://a.b/?x=1&y=2"]);
    expect(block.runs.map((run) => [run.text, run.link])).toEqual([
      ["See ", -1],
      ["the ", 0],
      ["docs", 0],
      [" and icon named", -1],
    ]);
    expect(block.runs[1]?.underline).toBe(true);
  });

  it("reads a tag named like an Object member as a tag with no meaning", () => {
    const block = flatten([html("<constructor>"), text("x"), html("</constructor>"), html("<toString>"), text("y")]);
    expect(block.runs).toEqual([expect.objectContaining({ text: "xy", fontWeight: 400, baseline: "normal" })]);
  });

  it("leaves out the content of a script or a style", () => {
    const block = flatten([text("a"), html("<script>"), text("alert(1)"), html("</script>"), text("b")]);
    expect(block.text).toBe("ab");
  });

  it("does not shrink nested raised text twice", () => {
    const block = flatten([html("<sup>"), html("<sub>"), text("x"), html("</sub>"), html("</sup>")]);
    expect(block.runs[0]?.fontSize).toBe(base.fontSize * 0.75);
  });
});

describe("extension nodes", () => {
  const base = baseTextAttributes(theme);

  it("draws highlight, insert, superscript and subscript", () => {
    const block = flatten([
      { type: "highlight", children: [text("h")] },
      { type: "insert", children: [text("i")] },
      { type: "superscript", children: [text("p")] },
      { type: "subscript", children: [text("b")] },
    ]);
    expect(block.runs.map((run) => [run.text, run.baseline])).toEqual([
      ["h", "normal"],
      ["i", "normal"],
      ["p", "superscript"],
      ["b", "subscript"],
    ]);
    expect(block.runs[0]?.background).not.toBe(0);
    expect(block.runs[1]?.underline).toBe(true);
    expect(block.runs[2]?.fontSize).toBe(base.fontSize * 0.75);
  });

  it("draws a footnote reference as a raised number that reports its label", () => {
    const block = flatten([text("Fact"), { type: "footnote_reference", content: "note", start: 2 }]);
    expect(block.text).toBe("Fact2");
    expect(block.links).toEqual(["#footnote-note"]);
    expect(block.runs[1]).toEqual(expect.objectContaining({ text: "2", baseline: "superscript", link: 0 }));
  });

  it("treats runs that differ only in baseline as different", () => {
    const [run] = flatten([text("x")]).runs;
    expect(sameRuns([run!], [{ ...run!, baseline: "superscript" }])).toBe(false);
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
