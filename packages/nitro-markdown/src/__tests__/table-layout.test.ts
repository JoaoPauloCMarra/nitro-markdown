import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import type { MarkdownNode } from "../headless";
import { Markdown } from "../markdown";
import { estimateWordWidths } from "../renderers/table/table-utils";

const cell = (content: string): MarkdownNode => ({
  type: "table_cell",
  children: [{ type: "text", content }],
});

describe("estimateWordWidths", () => {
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

  const renderTable = (rows: string[][]) => {
    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(createElement(Markdown, { children: "", sourceAst: table(rows) }));
    });
    return renderer!;
  };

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
