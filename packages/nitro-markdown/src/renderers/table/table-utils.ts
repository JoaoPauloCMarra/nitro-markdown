import type { MarkdownNode } from "../../headless";
import { normalizeInlineMathContent } from "../../utils/math-content";
import { readTextContent } from "../../utils/text-content";

export const COLUMN_MEASUREMENT_PADDING = 8;
const APPROX_CHAR_WIDTH = 7;
const MAX_ESTIMATED_CHARS = 120;
const ESTIMATED_WIDTH_STEP = 24;

type ExtractedTableData = {
  headers: MarkdownNode[];
  rows: MarkdownNode[][];
  alignments: (string | undefined)[];
  head: MarkdownNode | undefined;
  headRow: MarkdownNode | undefined;
  body: MarkdownNode | undefined;
  rowNodes: MarkdownNode[];
};

export const extractTableData = (node: MarkdownNode): ExtractedTableData => {
  const headers: MarkdownNode[] = [];
  const rows: MarkdownNode[][] = [];
  const alignments: (string | undefined)[] = [];
  const rowNodes: MarkdownNode[] = [];
  let head: MarkdownNode | undefined;
  let headRow: MarkdownNode | undefined;
  let body: MarkdownNode | undefined;

  for (const child of node.children ?? []) {
    if (child.type === "table_head") {
      head = child;
      for (const row of child.children ?? []) {
        if (row.type === "table_row") {
          headRow ??= row;
          for (const cell of row.children ?? []) {
            headers.push(cell);
            alignments.push(cell.align);
          }
        }
      }
    } else if (child.type === "table_body") {
      body = child;
      for (const row of child.children ?? []) {
        if (row.type === "table_row") {
          rowNodes.push(row);
          const rowCells: MarkdownNode[] = [];
          for (const cell of row.children ?? []) {
            rowCells.push(cell);
          }
          rows.push(rowCells);
        }
      }
    }
  }

  return { headers, rows, alignments, head, headRow, body, rowNodes };
};

export const estimateColumnWidths = (
  headers: readonly MarkdownNode[],
  rows: readonly (readonly MarkdownNode[])[],
  columnCount: number,
  minColumnWidth: number,
) => {
  const widths = new Array<number>(columnCount).fill(minColumnWidth);

  for (let col = 0; col < columnCount; col++) {
    const headerChars = Math.min(
      readTextContent(headers[col] ?? { type: "text", content: "" }).trim()
        .length,
      MAX_ESTIMATED_CHARS,
    );
    let maxChars = headerChars;

    for (let row = 0; row < rows.length; row++) {
      const cell = rows[row]?.[col];
      if (!cell) continue;
      const cellChars = Math.min(
        readTextContent(cell).trim().length,
        MAX_ESTIMATED_CHARS,
      );
      if (cellChars > maxChars) {
        maxChars = cellChars;
      }
    }

    const estimatedWidth =
      maxChars * APPROX_CHAR_WIDTH + COLUMN_MEASUREMENT_PADDING;
    const steppedEstimatedWidth =
      Math.ceil(estimatedWidth / ESTIMATED_WIDTH_STEP) * ESTIMATED_WIDTH_STEP;
    widths[col] = Math.max(minColumnWidth, steppedEstimatedWidth);
  }

  return widths;
};

const MAX_WORD_CHARS = 20;

const hasMath = (node: MarkdownNode): boolean =>
  node.type === "math_inline" || (node.children?.some(hasMath) ?? false);

/** A formula draws as one piece that cannot wrap; a control word is about one symbol. */
const mathSymbols = (tex: string): number =>
  normalizeInlineMathContent(tex)
    .replace(/\\[a-zA-Z]+/g, "x")
    .replace(/[\s{}^_\\]/g, "").length;

/** The text of a cell with a space at each line break, so a break ends a word. */
const wordsText = (node: MarkdownNode): string => {
  if (node.type === "line_break" || node.type === "soft_break") return " ";
  if (node.content) return node.content;
  return (node.children ?? []).map(wordsText).join("");
};

const longestWordChars = (node: MarkdownNode | undefined): number => {
  if (!node) return 0;
  if (node.type === "math_inline") {
    return Math.min(mathSymbols(node.content ?? readTextContent(node)), MAX_WORD_CHARS);
  }
  if (hasMath(node)) {
    return Math.max(0, ...(node.children ?? []).map(longestWordChars));
  }
  let longest = 0;
  for (const word of wordsText(node).split(/\s+/)) {
    longest = Math.max(longest, Math.min(word.length, MAX_WORD_CHARS));
  }
  return longest;
};

/**
 * Estimates, per column, the width that keeps its longest word on one line.
 * The table uses it as each column's flex basis and minimum width, so words never break.
 */
export const estimateWordWidths = (
  headers: readonly MarkdownNode[],
  rows: readonly (readonly MarkdownNode[])[],
  columnCount: number,
  charWidth: number,
  padding: number,
  headerCharWidth = charWidth,
): number[] =>
  Array.from({ length: columnCount }, (_, col) => {
    let chars = 0;
    for (const row of rows) chars = Math.max(chars, longestWordChars(row[col]));
    return Math.max(longestWordChars(headers[col]) * headerCharWidth, chars * charWidth) + padding;
  });
