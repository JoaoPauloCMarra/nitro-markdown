import { useMemo, type FC } from "react";
import { Platform } from "nitro-ui-core";
import { ScrollView, ScrollViewContent, View } from "nitro-ui-renderer";
import type { MarkdownNode } from "../../headless";
import { useMarkdownContext } from "../../MarkdownContext";
import { applyTextStyle, flattenInline, toColor, type TextAttributes } from "../../render/text-runs";
import type { MarkdownLayoutStyle } from "../../theme";
import { TextBlockView, blockLayout, blockStyle, lineHeightFor } from "../blocks";
import { estimateColumnWidths, estimateWordWidths, extractTableData } from "./table-utils";

export const DEFAULT_MIN_COLUMN_WIDTH = 60;
const CELL_PADDING: MarkdownLayoutStyle = { paddingVertical: 10, paddingHorizontal: 10 };
// Average glyph width of the system font, as a fraction of its size.
const CHAR_WIDTH_RATIO = 0.6;
// Header cells use weight 600, whose glyphs are about 5% wider.
const HEADER_CHAR_WIDTH_RATIO = 0.63;

// Resolves one edge like Yoga: the edge, then the axis, then `padding`. Percentages count as 0.
const paddingOf = (layout: MarkdownLayoutStyle, edge: "paddingLeft" | "paddingRight"): number => {
  const value = layout[edge] ?? layout.paddingHorizontal ?? layout.padding;
  return typeof value === "number" ? value : 0;
};

// A column with no alignment follows the direction of the text in each cell.
const alignOf = (align: string | undefined): "left" | "center" | "right" | undefined =>
  align === "left" || align === "center" || align === "right" ? align : undefined;

type TableCellProps = {
  cell: MarkdownNode | undefined;
  weight: number;
  basis: number;
  minWidth: number;
  align: "left" | "center" | "right" | undefined;
  attributes: TextAttributes;
};

const TableCell: FC<TableCellProps> = ({ cell, weight, basis, minWidth, align, attributes }) => {
  const { theme, styles } = useMarkdownContext();
  const block = useMemo(
    () => flattenInline(cell?.children ?? [], attributes, theme, styles),
    [cell, attributes, theme, styles],
  );
  return (
    <View
      layout={blockLayout(
        {
          // With an auto flex basis, Yoga starts from `width`.
          width: basis,
          flexGrow: weight,
          flexShrink: 1,
          minWidth,
          ...CELL_PADDING,
        },
        styles?.table_cell,
      )}
      style={blockStyle(undefined, styles?.table_cell)}
    >
      <TextBlockView
        block={block}
        lineHeight={lineHeightFor(attributes, styles?.table_cell)}
        {...(align ? { textAlign: align } : {})}
      />
    </View>
  );
};

type TableRendererProps = { node: MarkdownNode; attributes: TextAttributes };

/**
 * A table that fills the available width. Each column starts at the width of
 * its longest word and shares spare width in proportion to its longest cell.
 * Columns never go below their longest word or `tableOptions.minColumnWidth`;
 * when they do not fit, the table scrolls horizontally. Cells wrap. On Android
 * the table fits its parent instead, and columns only keep the minimum width.
 */
export const TableRenderer: FC<TableRendererProps> = ({ node, attributes }) => {
  const { theme, styles, tableOptions } = useMarkdownContext();
  const minWidth = tableOptions?.minColumnWidth ?? DEFAULT_MIN_COLUMN_WIDTH;
  const { headers, rows, alignments } = useMemo(() => extractTableData(node), [node]);
  const columnCount = rows.reduce((count, row) => Math.max(count, row.length), headers.length);
  const weights = useMemo(
    () => estimateColumnWidths(headers, rows, columnCount, minWidth),
    [headers, rows, columnCount, minWidth],
  );
  const cellAttributes = useMemo(
    () => applyTextStyle({ ...attributes, fontSize: theme.fontSizes.s }, styles?.table_cell),
    [attributes, theme, styles],
  );
  const cellLayout = styles?.table_cell?.layout;
  const bases = useMemo(() => {
    const layout = cellLayout ? { ...CELL_PADDING, ...cellLayout } : CELL_PADDING;
    return estimateWordWidths(
      headers,
      rows,
      columnCount,
      cellAttributes.fontSize * CHAR_WIDTH_RATIO,
      paddingOf(layout, "paddingLeft") + paddingOf(layout, "paddingRight"),
      cellAttributes.fontSize * HEADER_CHAR_WIDTH_RATIO,
    );
  }, [headers, rows, columnCount, cellAttributes.fontSize, cellLayout]);
  // TODO: Android ScrollView cannot scroll sideways (https://github.com/margelo/nitro-ui/issues/904).
  // Until a NitroUI release fixes it, Android tables fit their parent and long words may break.
  const scrollsHorizontally = Platform.OS !== "android";
  // A column never shrinks below the configured minimum, nor below its longest word where the table scrolls.
  const columnMinWidths = useMemo(
    () => bases.map((basis) => (scrollsHorizontally ? Math.max(minWidth, basis) : minWidth)),
    [bases, minWidth, scrollsHorizontally],
  );
  const tableMinWidth = columnMinWidths.reduce((sum, width) => sum + width, 0);
  const headerAttributes = useMemo(
    () => ({
      ...cellAttributes,
      fontWeight: 600,
      color: toColor(theme.colors.tableHeaderText ?? theme.colors.text, cellAttributes.color),
    }),
    [cellAttributes, theme],
  );
  const border = theme.colors.tableBorder ?? "transparent";
  const renderRow = (cells: readonly MarkdownNode[], header: boolean, index: number) => (
    <View
      key={header ? "head" : index}
      layout={{ flexDirection: "row" }}
      style={{
        background:
          (header
            ? theme.colors.tableHeader
            : index % 2 === 0
              ? theme.colors.tableRowEven
              : theme.colors.tableRowOdd) ?? "transparent",
      }}
    >
      {Array.from({ length: columnCount }, (_, col) => (
        <TableCell
          key={col}
          cell={cells[col]}
          weight={weights[col] ?? minWidth}
          basis={bases[col] ?? minWidth}
          minWidth={columnMinWidths[col] ?? minWidth}
          align={alignOf(alignments[col])}
          attributes={header ? headerAttributes : cellAttributes}
        />
      ))}
    </View>
  );
  const separator = (key: string) => <View key={key} layout={{ height: 1 }} style={{ background: border }} />;

  const children = [];
  if (headers.length > 0) {
    children.push(renderRow(headers, true, 0));
    if (rows.length > 0) children.push(separator("head-separator"));
  }
  rows.forEach((row, index) => {
    if (index > 0) children.push(separator(`separator-${index}`));
    children.push(renderRow(row, false, index));
  });

  return (
    <View
      layout={blockLayout({ marginVertical: theme.spacing.s, borderWidth: 1, overflow: "hidden" }, styles?.table)}
      style={blockStyle({ borderColor: border, cornerRadius: theme.borderRadius.m }, styles?.table)}
    >
      {/* Yoga fits row-direction scroll content to the parent, so the content
          needs an explicit minimum width to scroll horizontally. */}
      {scrollsHorizontally ? (
        <ScrollView layout={{ flex: 0, flexDirection: "row" }}>
          <ScrollViewContent layout={{ flexGrow: 1, flexShrink: 0, minWidth: tableMinWidth }}>
            {children}
          </ScrollViewContent>
        </ScrollView>
      ) : (
        children
      )}
    </View>
  );
};
