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
    // A formula does not wrap at its spaces: 7 symbols, not the longest 1-letter word.
    expect(estimateWordWidths([], [[mathCell("a + b + c + d")]], 1, 10, 0)).toEqual([70]);
    // A control word draws as one symbol: 1, not the 6 characters of the source.
    expect(estimateWordWidths([], [[mathCell("\\alpha")]], 1, 10, 0)).toEqual([10]);
  });

  it("sizes each column to its longest word, not its longest cell", () => {
    const headers = [cell("Status"), cell("Description")];
    const rows = [[cell("ok"), cell("a b c d e f g h i j k l m n o p")]];
    const [status, description] = estimateWordWidths(headers, rows, 2, 10, 0);
    // "Status" is 6 chars and "Description" 11 chars at 10px per char.
    expect(status).toBe(60);
    expect(description).toBe(110);
  });

  it("adds padding and caps very long words", () => {
    const widths = estimateWordWidths([cell("x".repeat(500))], [], 1, 10, 24);
    expect(widths[0]).toBe(200 + 24);
  });

  it("measures header words with the wider header glyphs", () => {
    const [width] = estimateWordWidths([cell("Status")], [[cell("abcdef")]], 1, 10, 0, 12);
    expect(width).toBe(72);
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
