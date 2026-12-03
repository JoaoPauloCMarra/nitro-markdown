import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import type { MarkdownNode } from "../headless";
import { Markdown, type MarkdownProps } from "../markdown";
import { DEFAULT_MIN_COLUMN_WIDTH } from "../renderers/table";
import { estimateWordWidths } from "../renderers/table/table-utils";
import { mockPlatform } from "./setup";

const cell = (content: string): MarkdownNode => ({
  type: "table_cell",
  children: [{ type: "text", content }],
});

describe("estimateWordWidths", () => {
  it("counts a formula as one word of about its drawn symbols", () => {
    const mathCell = (tex: string): MarkdownNode => ({
      type: "table_cell",
      children: [{ type: "math_inline", content: `$${tex}$` }],
    });
    // A formula does not wrap at its spaces: 7 symbols of 0.6 em, not the longest 1-letter word.
    expect(estimateWordWidths([], [[mathCell("a + b + c + d")]], 1, 10, 0)[0]).toBeCloseTo(42);
    // A control word draws as one symbol, not the 6 characters of the source.
    expect(estimateWordWidths([], [[mathCell("\\alpha")]], 1, 10, 0)[0]).toBeCloseTo(6);
  });

  it("sizes each column to its longest word, not its longest cell", () => {
    const headers = [cell("xx"), cell("xxxx")];
    const rows = [[cell("x"), cell("x x x x x x x x x x x x")]];
    const [short, long] = estimateWordWidths(headers, rows, 2, 10, 0);
    expect(long).toBeCloseTo(2 * short!);
  });

  it("adds the width of each glyph, so a word of wide glyphs gets more room", () => {
    const [narrow, wide] = estimateWordWidths([], [[cell("iiii"), cell("mmmm")]], 2, 10, 0);
    expect(wide).toBeGreaterThan(2.5 * narrow!);
  });

  it("measures a code span in the monospaced font, also inside a word", () => {
    const code: MarkdownNode = { type: "code_inline", content: "illicit" };
    const codeCell = (...children: MarkdownNode[]): MarkdownNode => ({ type: "table_cell", children });
    // The system monospaced fonts draw every glyph at 0.6 em; i, l and t are about half that in the text font.
    const [alone] = estimateWordWidths([], [[codeCell(code)]], 1, 10, 0);
    expect(alone).toBeGreaterThanOrEqual(7 * 0.6 * 10);
    const [joined] = estimateWordWidths([], [[codeCell({ type: "text", content: "x" }, code)]], 1, 10, 0);
    expect(joined).toBeGreaterThan(alone!);
  });

  it("joins text and the code span next to it also when the cell has a formula", () => {
    const children: MarkdownNode[] = [
      { type: "text", content: "x" },
      { type: "code_inline", content: "illicit" },
    ];
    const [joined] = estimateWordWidths([], [[{ type: "table_cell", children }]], 1, 10, 0);
    const [withMath] = estimateWordWidths(
      [],
      [[{ type: "table_cell", children: [...children, { type: "text", content: " and " }, { type: "math_inline", content: "$y$" }] }]],
      1,
      10,
      0,
    );
    expect(withMath).toBeCloseTo(joined!);
  });

  it("keeps words joined by a no-break space on one line", () => {
    const [spaced, joined, narrow] = estimateWordWidths(
      [],
      [[cell("10 km"), cell("10 km"), cell("10 km")]],
      3,
      10,
      0,
    );
    expect(joined).toBeGreaterThan(spaced! * 2);
    expect(narrow).toBeCloseTo(joined!);
  });

  it("adds padding and caps very long words at 12 em", () => {
    const widths = estimateWordWidths([cell("x".repeat(500))], [], 1, 10, 24);
    expect(widths[0]).toBeCloseTo(120 + 24);
  });

  it("measures header words with the wider header glyphs", () => {
    const [head] = estimateWordWidths([cell("xxxx")], [], 1, 10, 0);
    const [scaled] = estimateWordWidths([cell("xxxx")], [[cell("xxxx")]], 1, 10, 0, 1.5);
    expect(scaled).toBeCloseTo(1.5 * head!);
  });

  it("measures bold words with the wider bold glyphs, also in a header", () => {
    const bold = (...children: MarkdownNode[]): MarkdownNode => ({
      type: "table_cell",
      children: [{ type: "bold", children }],
    });
    // "WWWW" is 3.99 em in the bold iOS system font at 14 pt.
    const [body] = estimateWordWidths([], [[bold({ type: "text", content: "WWWW" })]], 1, 10, 0);
    expect(body).toBeGreaterThanOrEqual(3.99 * 10);
    const [withMath] = estimateWordWidths(
      [],
      [[bold({ type: "text", content: "WWWW " }, { type: "math_inline", content: "$x$" })]],
      1,
      10,
      0,
    );
    expect(withMath).toBeCloseTo(body!);
    // Bold text in a header takes the bold width, not the header scale on top of it.
    const [header] = estimateWordWidths([bold({ type: "text", content: "WWWW" })], [], 1, 10, 0, 1.05);
    expect(header).toBeCloseTo(body!);
    // The monospaced fonts keep their width in bold.
    const [code] = estimateWordWidths([], [[bold({ type: "code_inline", content: "WWWW" })]], 1, 10, 0);
    expect(code).toBeCloseTo(4 * 0.61 * 10);
  });

  it("returns the padding for empty and missing cells", () => {
    expect(estimateWordWidths([], [[cell("")]], 2, 10, 24)).toEqual([24, 24]);
  });
});

describe("TableRenderer layout", () => {
  const row = (texts: string[]): MarkdownNode => ({ type: "table_row", children: texts.map(cell) });
  const table = ([head, ...body]: string[][]): MarkdownNode => ({
    type: "document",
    children: [
      {
        type: "table",
        children: [
          { type: "table_head", children: [row(head ?? [])] },
          { type: "table_body", children: body.map(row) },
        ],
      },
    ],
  });

  const renderTable = (rows: string[][], styles?: MarkdownProps["styles"]) => {
    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(
        createElement(Markdown, { children: "", sourceAst: table(rows), ...(styles ? { styles } : {}) }),
      );
    });
    return renderer!;
  };
  const cellWidths = (renderer: ReactTestRenderer): number[] =>
    renderer.root
      .findAll((node) => node.type === ("View" as never) && typeof node.props.layout?.flexGrow === "number")
      .map((view) => view.props.layout.width);

  it("counts custom table_cell padding in the column width", () => {
    const rows = [["Feature"], ["JSI"]];
    const [base] = cellWidths(renderTable(rows));
    const [padded] = cellWidths(
      renderTable(rows, { table_cell: { layout: { paddingLeft: 30, paddingHorizontal: 20 } } }),
    );
    // Left 30 (the edge wins) and right 20 replace the default 10 on each side.
    expect(padded).toBeCloseTo((base ?? 0) + 30);
  });

  it("keeps a word with wide glyphs on one line", () => {
    // Widths in the iOS system font at 14 pt, the size of a cell: "gamma" is
    // 47.6 pt in the regular weight, "WWWW" 55.1 pt in the semibold of a header.
    const renderer = renderTable([["WWWW", "Col"], ["alpha", "gamma"]]);
    const [header, , , gamma] = renderer.root
      .findAll((node) => node.type === ("View" as never) && typeof node.props.layout?.flexGrow === "number")
      .map((view) => view.props.layout.minWidth as number);
    expect(header).toBeGreaterThanOrEqual(55.1 + 20);
    expect(gamma).toBeGreaterThanOrEqual(47.6 + 20);
  });

  it("never shrinks a column below its longest word", () => {
    const renderer = renderTable([["Feature", "Performance"], ["JSI", "Microseconds"]]);
    const cells = renderer.root.findAll(
      (node) => node.type === ("View" as never) && typeof node.props.layout?.flexGrow === "number",
    );
    expect(cells.length).toBe(4);
    for (const view of cells) {
      expect(view.props.layout.minWidth).toBeGreaterThanOrEqual(view.props.layout.width);
    }
  });

  it("fits the table to its parent on Android, where ScrollView cannot scroll sideways", () => {
    mockPlatform.OS = "android";
    try {
      const renderer = renderTable([["Feature", "Performance"], ["JSI", "Microseconds"]]);
      expect(renderer.root.findAllByType("ScrollView" as never)).toHaveLength(0);
      const cells = renderer.root.findAll(
        (node) => node.type === ("View" as never) && typeof node.props.layout?.flexGrow === "number",
      );
      expect(cells.length).toBe(4);
      for (const view of cells) expect(view.props.layout.minWidth).toBe(DEFAULT_MIN_COLUMN_WIDTH);
    } finally {
      mockPlatform.OS = "ios";
    }
  });

  it("scrolls the rows horizontally when the columns are wider than the screen", () => {
    const renderer = renderTable([["Feature", "Performance"], ["JSI", "Microseconds"]]);
    const scrollView = renderer.root.findByType("ScrollView" as never);
    expect(scrollView.props.layout).toEqual(expect.objectContaining({ flexDirection: "row" }));
    // The content is at least as wide as all column minimums, so it can scroll.
    const [content] = scrollView.findAllByType("ScrollViewContent" as never);
    const headerCells = renderer.root
      .findAll((node) => node.type === ("View" as never) && typeof node.props.layout?.flexGrow === "number")
      .slice(0, 2);
    const columnMinimum = headerCells.reduce((sum, view) => sum + view.props.layout.minWidth, 0);
    expect(content?.props.layout).toEqual(expect.objectContaining({ flexShrink: 0, minWidth: columnMinimum }));
  });
});
