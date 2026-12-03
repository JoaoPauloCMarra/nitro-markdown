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

/**
 * Advance widths in em of the regular system font: SF Pro on iOS (measured at
 * 14 pt) and Roboto on Android, rounded up to the wider of the two, in a few
 * classes. The classes also hold the semibold of a header divided by its
 * scale.
 */
const GLYPH_EM = (() => {
  const table = new Array<number>(128).fill(0.64); // Digits and most symbols.
  const set = (chars: string, em: number) => {
    for (const char of chars) table[char.charCodeAt(0)] = em;
  };
  set("abcdeghknopqsuvxyz", 0.61);
  set("ABCDEFGHJKLNOPQRSTUVXYZ&w", 0.78);
  set("mMW%@", 0.96);
  set("-*\"?`1", 0.51);
  set("frt()[]{}/\\", 0.39);
  set("ijlI!|',.:;", 0.32);
  return table;
})();
/** A glyph outside ASCII. A line can break between CJK glyphs, which are about 1 em. */
const OTHER_GLYPH_EM = 0.78;
/** One symbol of a formula at the size of the text. */
const MATH_SYMBOL_EM = 0.6;
/** The system monospaced fonts draw every glyph at 0.6 em, and a code span is never larger than its cell text. */
const CODE_GLYPH_EM = 0.61;
/** A bold glyph of SF Pro at 14 pt is up to 1.094 times its class width (`"`). Roboto bold is not measured. */
const BOLD_GLYPH_SCALE = 1.1;
/** About 20 glyphs. A longer word breaks, so its column does not take the screen. */
const MAX_WORD_EM = 12;

const glyphsEm = (text: string): number => {
  let em = 0;
  for (let index = 0; index < text.length; index += 1) {
    em += GLYPH_EM[text.charCodeAt(index)] ?? OTHER_GLYPH_EM;
  }
  return em;
};

const hasMath = (node: MarkdownNode): boolean =>
  node.type === "math_inline" || (node.children?.some(hasMath) ?? false);

/** A formula draws as one piece that cannot wrap; a control word is about one symbol. */
const mathSymbols = (tex: string): number =>
  normalizeInlineMathContent(tex)
    .replace(/\\[a-zA-Z]+/g, "x")
    .replace(/[\s{}^_\\]/g, "").length;

/**
 * A line break ends a word, a code span draws in the monospaced font, and bold
 * text in wider glyphs. `scale` is how much wider the glyphs of the cell are.
 */
const longestTextWordEm = (node: MarkdownNode, scale: number): number => {
  let longest = 0;
  let word = 0;
  const endWord = () => {
    longest = Math.max(longest, word);
    word = 0;
  };
  const visit = (current: MarkdownNode, code: boolean, bold: boolean): void => {
    if (current.type === "line_break" || current.type === "soft_break") {
      endWord();
      return;
    }
    const inCode = code || current.type === "code_inline";
    const inBold = bold || current.type === "bold";
    if (!current.content) {
      for (const child of current.children ?? []) visit(child, inCode, inBold);
      return;
    }
    const glyphScale = inBold ? Math.max(scale, BOLD_GLYPH_SCALE) : scale;
    for (const [index, part] of current.content.split(/\s/).entries()) {
      if (index > 0) endWord();
      word += inCode ? part.length * CODE_GLYPH_EM : glyphsEm(part) * glyphScale;
    }
  };
  visit(node, false, false);
  endWord();
  return Math.min(longest, MAX_WORD_EM);
};

const longestWordEm = (node: MarkdownNode | undefined, scale: number): number => {
  if (!node) return 0;
  if (node.type === "math_inline") {
    return Math.min(mathSymbols(node.content ?? readTextContent(node)) * MATH_SYMBOL_EM, MAX_WORD_EM);
  }
  if (hasMath(node)) {
    const childScale = node.type === "bold" ? Math.max(scale, BOLD_GLYPH_SCALE) : scale;
    return Math.max(0, ...(node.children ?? []).map((child) => longestWordEm(child, childScale)));
  }
  return longestTextWordEm(node, scale);
};

/**
 * Estimates, per column, the width that keeps its longest word on one line.
 * The table uses it as each column's flex basis and minimum width, so words never break.
 * `headerScale` is how much wider the glyphs of a header cell are.
 */
export const estimateWordWidths = (
  headers: readonly MarkdownNode[],
  rows: readonly (readonly MarkdownNode[])[],
  columnCount: number,
  fontSize: number,
  padding: number,
  headerScale = 1,
): number[] =>
  Array.from({ length: columnCount }, (_, col) => {
    let em = 0;
    for (const row of rows) em = Math.max(em, longestWordEm(row[col], 1));
    return Math.max(longestWordEm(headers[col], headerScale), em) * fontSize + padding;
  });
