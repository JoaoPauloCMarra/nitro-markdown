import { createContext, memo, useContext, useMemo, type FC, type ReactElement, type ReactNode } from "react";
import { View } from "nitro-ui-renderer";
import type { MarkdownNode } from "./headless";
import { readTextContent } from "./utils/text-content";
import {
  useMarkdownContext,
  type CustomRenderer,
  type NodeRendererProps,
} from "./MarkdownContext";
import {
  isHtmlComment,
  isLooseItem,
  isMediaNode,
  isMediaSeparator,
  leadingText,
  orderedMarkerWidth,
  readAlert,
  readDefinitionList,
  stripHeadingId,
} from "./render/block-model";
import {
  applyTextStyle,
  baseTextAttributes,
  displayMathBlock,
  flattenInline,
  isInlineNode,
  isRtlText,
  plainTextBlock,
  toColor,
  type TextAttributes,
} from "./render/text-runs";
import {
  Blockquote,
  CodeBlock,
  HorizontalRule,
  Image,
  ListItem,
  TaskListItem,
  TextBlockView,
  blockLayout,
  blockStyle,
  headingAttributes,
  headingLineHeight,
  lineHeightFor,
} from "./renderers/blocks";
import { TableRenderer } from "./renderers/table";
import type { MarkdownNodeStyle } from "./theme";

/** Text attributes inherited from the enclosing blocks (a quote, a table header). */
export const TextAttributesContext = createContext<TextAttributes | null>(null);

export const useTextAttributes = (): TextAttributes => {
  const inherited = useContext(TextAttributesContext);
  const { theme, styles } = useMarkdownContext();
  return useMemo(
    () => inherited ?? applyTextStyle(baseTextAttributes(theme), styles?.text),
    [inherited, theme, styles],
  );
};

type InlineGroupProps = {
  nodes: readonly MarkdownNode[];
  start: number;
  end: number;
  attributes: TextAttributes;
  lineHeight: number;
  nodeStyle?: MarkdownNodeStyle;
  inListItem: boolean;
  /** Paragraph spacing; false inside list items and cells. */
  spaced: boolean;
};

const InlineGroupComponent: FC<InlineGroupProps> = ({
  nodes,
  start,
  end,
  attributes,
  lineHeight,
  nodeStyle,
  spaced,
}) => {
  const { theme, styles } = useMarkdownContext();
  const block = useMemo(
    () => flattenInline(nodes, attributes, theme, styles, start, end),
    [nodes, attributes, theme, styles, start, end],
  );
  const layout = blockLayout(spaced ? { marginBottom: theme.spacing.l } : {}, nodeStyle);
  const style = blockStyle(undefined, nodeStyle);
  return (
    <TextBlockView
      block={block}
      lineHeight={lineHeight}
      {...(nodeStyle?.textAlign ? { textAlign: nodeStyle.textAlign } : {})}
      layout={layout}
      {...(style ? { style } : {})}
    />
  );
};

const InlineGroup = memo(InlineGroupComponent);

type ChildOptions = {
  depth: number;
  inListItem: boolean;
  attributes: TextAttributes;
  lineHeight: number;
  nodeStyle?: MarkdownNodeStyle;
  spaced: boolean;
};

/**
 * Renders a node's children: each run of inline nodes becomes one native
 * text view, and each block child renders on its own.
 */
const renderChildren = (
  children: readonly MarkdownNode[] | undefined,
  options: ChildOptions,
): ReactNode[] => {
  if (!children || children.length === 0) return [];
  const elements: ReactNode[] = [];
  let groupStart = 0;
  const flush = (end: number) => {
    if (groupStart >= end) return;
    elements.push(
      <InlineGroup
        key={`inline-${groupStart}`}
        nodes={children}
        start={groupStart}
        end={end}
        attributes={options.attributes}
        lineHeight={options.lineHeight}
        inListItem={options.inListItem}
        spaced={options.spaced}
        {...(options.nodeStyle ? { nodeStyle: options.nodeStyle } : {})}
      />,
    );
  };
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index]!;
    if (isMediaNode(child)) {
      // Images next to each other, such as badges, share one row.
      let end = index + 1;
      for (let next = end; next < children.length; next += 1) {
        if (isMediaNode(children[next]!)) end = next + 1;
        else if (!isMediaSeparator(children[next]!)) break;
      }
      if (end > index + 1 || child.type !== "image") {
        flush(index);
        elements.push(
          <MediaRow key={`media-${index}`} nodes={children} start={index} end={end} depth={options.depth} inListItem={options.inListItem} />,
        );
        index = end - 1;
        groupStart = end;
        continue;
      }
    }
    if (isInlineNode(child)) continue;
    flush(index);
    groupStart = index + 1;
    elements.push(
      <NodeRenderer key={`${child.type}-${index}`} node={child} depth={options.depth + 1} inListItem={options.inListItem} />,
    );
  }
  flush(children.length);
  return elements;
};

/**
 * For a list inside a list item: how deep the outer list is (-1 outside a list) and the
 * width of the marker column of its items. Past `MAX_LIST_INDENT_LEVELS` a nested list
 * starts under the marker of its item instead of after it, so the text of a deep list
 * keeps its width. Two contexts of numbers: an equal value re-renders no item.
 */
const ListLevelContext = createContext(-1);
const ListMarkerColumnContext = createContext(0);

export const MAX_LIST_INDENT_LEVELS = 5;
const BULLET_COLUMN = 22;
const CHECKBOX_COLUMN = 18;

/** Where an image is: in a row of images, and in which link. */
type MediaPlacement = { linkHref?: string };

const MediaContext = createContext<MediaPlacement | null>(null);

type MediaRowProps = { nodes: readonly MarkdownNode[]; start: number; end: number; depth: number; inListItem: boolean };

/** A wrapping row of images. An image inside a link opens the link on a tap. */
const MediaRowComponent: FC<MediaRowProps> = ({ nodes, start, end, depth, inListItem }) => {
  const { theme } = useMarkdownContext();
  const images: ReactNode[] = [];
  for (let index = start; index < end; index += 1) {
    const node = nodes[index]!;
    if (!isMediaNode(node)) continue;
    // A link with no destination has nothing to open: its image is a plain image.
    const linkHref = node.type === "link" && node.href ? node.href : undefined;
    const placement: MediaPlacement = linkHref === undefined ? {} : { linkHref };
    (node.type === "image" ? [node] : (node.children ?? [])).forEach((image, imageIndex) => {
      if (image.type !== "image") return;
      images.push(
        <MediaContext.Provider key={`${index}-${imageIndex}`} value={placement}>
          <NodeRenderer node={image} depth={depth + 1} inListItem={inListItem} />
        </MediaContext.Provider>,
      );
    });
  }
  return (
    <View
      layout={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: theme.spacing.s,
        marginVertical: theme.spacing.m,
      }}
    >
      {images}
    </View>
  );
};

const MediaRow = memo(MediaRowComponent);

const customRendererProps = (node: MarkdownNode) => ({
  ...(node.type === "heading" && { level: (node.level ?? 1) as 1 | 2 | 3 | 4 | 5 | 6 }),
  ...(node.type === "link" && { href: node.href ?? "", ...(node.title ? { title: node.title } : {}) }),
  ...(node.type === "image" && {
    url: node.href ?? "",
    ...(node.alt ? { alt: node.alt } : {}),
    ...(node.title ? { title: node.title } : {}),
  }),
  ...(node.type === "code_block" && {
    content: node.content ?? readTextContent(node),
    ...(node.language ? { language: node.language } : {}),
  }),
  ...(node.type === "code_inline" && { content: node.content ?? "" }),
  ...((node.type === "math_inline" || node.type === "math_block") && {
    content: node.content ?? readTextContent(node),
  }),
  ...(node.type === "list" && {
    ordered: node.ordered ?? false,
    ...(node.start === undefined ? {} : { start: node.start }),
  }),
  ...(node.type === "task_list_item" && { checked: node.checked ?? false }),
});

const listMarker = (ordered: boolean, start: number, index: number, depth: number): string => {
  if (ordered) return `${start + index}.`;
  return depth > 2 ? "◦" : "•";
};

const NodeRendererComponent: FC<NodeRendererProps> = ({ node, depth, inListItem }) => {
  const { renderers, theme, styles, definitionLists } = useMarkdownContext();
  const attributes = useTextAttributes();
  const media = useContext(MediaContext);
  const outerListLevel = useContext(ListLevelContext);
  const outerMarkerColumn = useContext(ListMarkerColumnContext);
  const alert = useMemo(() => (node.type === "blockquote" ? readAlert(node) : null), [node]);
  const definitionList = useMemo(
    () => (definitionLists && node.type === "paragraph" ? readDefinitionList(node) : null),
    [definitionLists, node],
  );
  const bodyLineHeight = lineHeightFor(attributes, styles?.paragraph ?? styles?.text);
  const children = (options?: Partial<ChildOptions>) =>
    renderChildren(node.children, {
      depth,
      inListItem,
      attributes,
      lineHeight: bodyLineHeight,
      spaced: !inListItem,
      ...options,
    });

  const customRenderer = renderers[node.type] as CustomRenderer | undefined;
  if (customRenderer) {
    const result = customRenderer({
      node,
      children: children(),
      Renderer: NodeRenderer,
      ...customRendererProps(node),
    });
    if (result !== undefined) return result as ReactElement | null;
  }

  switch (node.type) {
    case "document": {
      const blocks = node.children ?? [];
      if (canGroupDocumentBlocks(blocks, styles?.document)) {
        const groups: ReactNode[] = [];
        for (let start = 0; start < blocks.length; start += BLOCK_GROUP_SIZE) {
          groups.push(
            <BlockGroup key={start} nodes={blocks} start={start} end={Math.min(start + BLOCK_GROUP_SIZE, blocks.length)} depth={depth} />,
          );
        }
        return <View layout={{ width: "100%" }}>{groups}</View>;
      }
      return (
        <View layout={blockLayout({ width: "100%" }, styles?.document)} style={blockStyle(undefined, styles?.document)}>
          {children({ nodeStyle: undefined })}
        </View>
      );
    }

    case "paragraph": {
      const paragraphAttributes = applyTextStyle(attributes, styles?.paragraph);
      if (definitionList) {
        const lineHeight = lineHeightFor(paragraphAttributes, styles?.paragraph ?? styles?.text);
        const group = { depth, inListItem, lineHeight, spaced: false };
        return (
          <View layout={inListItem ? {} : { marginBottom: theme.spacing.l }}>
            {renderChildren(definitionList.term, { ...group, attributes: { ...paragraphAttributes, fontWeight: 700 } })}
            {definitionList.definitions.map((definition, index) => (
              <View key={index} layout={{ marginLeft: theme.spacing.xl, marginTop: theme.spacing.xs }}>
                {renderChildren(definition, { ...group, attributes: paragraphAttributes })}
              </View>
            ))}
          </View>
        );
      }
      return (
        <>
          {children({
            attributes: paragraphAttributes,
            lineHeight: lineHeightFor(paragraphAttributes, styles?.paragraph ?? styles?.text),
            ...(styles?.paragraph ? { nodeStyle: styles.paragraph } : {}),
          })}
        </>
      );
    }

    case "heading": {
      const style = styles?.heading;
      const level = node.level ?? 1;
      const headingAttrs = headingAttributes(attributes, theme, level, style);
      const block = flattenInline(stripHeadingId(node.children ?? []), headingAttrs, theme, styles);
      const layout = blockLayout({ marginTop: theme.spacing.xl, marginBottom: theme.spacing.m }, style);
      const viewStyle = blockStyle(undefined, style);
      return (
        <TextBlockView
          block={block}
          lineHeight={headingLineHeight(headingAttrs, style)}
          {...(style?.textAlign ? { textAlign: style.textAlign } : {})}
          layout={layout}
          {...(viewStyle ? { style: viewStyle } : {})}
        />
      );
    }

    case "blockquote": {
      // An alert keeps the body text color; its accent marks it.
      const quoteAttributes = applyTextStyle(
        alert
          ? attributes
          : { ...attributes, color: toColor(theme.colors.textMuted ?? theme.colors.text, attributes.color) },
        styles?.blockquote,
      );
      const quoteChildren = { attributes: quoteAttributes, spaced: false };
      return (
        <Blockquote
          {...(styles?.blockquote ? { nodeStyle: styles.blockquote } : {})}
          {...(alert ? { alert: alert.kind, attributes: quoteAttributes } : {})}
        >
          <TextAttributesContext.Provider value={quoteAttributes}>
            {/* A list in the quote counts its own levels: it must stay inside the quote. */}
            <ListLevelContext.Provider value={-1}>
              {alert
                ? renderChildren(alert.children, { depth, inListItem, lineHeight: bodyLineHeight, ...quoteChildren })
                : children(quoteChildren)}
            </ListLevelContext.Provider>
          </TextAttributesContext.Provider>
        </Blockquote>
      );
    }

    case "code_block":
      return (
        <CodeBlock
          content={node.content ?? readTextContent(node)}
          attributes={attributes}
          {...(node.language ? { language: node.language } : {})}
          {...(styles?.code_block ? { nodeStyle: styles.code_block } : {})}
        />
      );

    case "math_block": {
      const style = styles?.math_block;
      const mathAttributes = applyTextStyle({ ...attributes, fontSize: theme.fontSizes.xl }, style);
      const viewStyle = blockStyle(undefined, style);
      return (
        <TextBlockView
          block={displayMathBlock(node.content ?? readTextContent(node), mathAttributes)}
          // The formula sets the line height, so a tall one is never clipped.
          lineHeight={0}
          textAlign={style?.textAlign ?? "center"}
          layout={blockLayout({ marginBottom: theme.spacing.l }, style)}
          {...(viewStyle ? { style: viewStyle } : {})}
        />
      );
    }

    case "html_block": {
      if (isHtmlComment(node.content ?? "")) return null;
      const htmlAttributes = applyTextStyle(
        {
          ...attributes,
          monospace: true,
          fontFamily: theme.fontFamilies.mono ?? "",
          fontSize: theme.fontSizes.s,
          color: toColor(theme.colors.textMuted, attributes.color),
        },
        styles?.html_block,
      );
      return (
        <TextBlockView
          block={plainTextBlock((node.content ?? "").replace(/\n$/, ""), htmlAttributes)}
          lineHeight={Math.round(htmlAttributes.fontSize * 1.5)}
          layout={blockLayout({ marginBottom: theme.spacing.l }, styles?.html_block)}
        />
      );
    }

    case "horizontal_rule":
      return <HorizontalRule {...(styles?.horizontal_rule ? { nodeStyle: styles.horizontal_rule } : {})} />;

    case "image":
      return (
        <Image
          url={node.href ?? ""}
          attributes={attributes}
          {...(node.alt ? { alt: node.alt } : {})}
          {...(media ? { inRow: true } : {})}
          {...(media?.linkHref === undefined ? {} : { linkHref: media.linkHref })}
          {...(styles?.image ? { nodeStyle: styles.image } : {})}
        />
      );

    case "list": {
      const ordered = node.ordered ?? false;
      const start = node.start ?? 1;
      const nested = inListItem;
      const markerWidth = ordered
        ? orderedMarkerWidth(start, node.children?.length ?? 0, attributes.fontSize)
        : undefined;
      const level = outerListLevel + 1;
      const nestedMargin = level > MAX_LIST_INDENT_LEVELS ? -outerMarkerColumn : theme.spacing.s;
      const hasTasks = node.children?.some((item) => item.type === "task_list_item") ?? false;
      // The widest marker column of the items: a deeper list may start under it.
      const markerColumn =
        Math.max(markerWidth ?? BULLET_COLUMN, hasTasks ? CHECKBOX_COLUMN : 0) + theme.spacing.s;
      return (
        <View
          layout={blockLayout(
            nested ? { marginLeft: nestedMargin } : { marginBottom: theme.spacing.m },
            styles?.list,
          )}
          style={blockStyle(undefined, styles?.list)}
        >
          <ListLevelContext.Provider value={level}>
            <ListMarkerColumnContext.Provider value={markerColumn}>
            {(node.children ?? []).map((item, index) =>
              item.type === "task_list_item" ? (
                <NodeRenderer key={index} node={item} depth={depth + 1} inListItem />
              ) : (
                <ListItem
                  key={index}
                  marker={listMarker(ordered, start, index, depth)}
                  {...(markerWidth === undefined ? {} : { markerWidth })}
                  loose={isLooseItem(item)}
                  rtl={isRtlText(leadingText(item))}
                  attributes={attributes}
                  {...(styles?.list_item ? { nodeStyle: styles.list_item } : {})}
                >
                  <NodeRenderer node={item} depth={depth + 1} inListItem />
                </ListItem>
              ),
            )}
            </ListMarkerColumnContext.Provider>
          </ListLevelContext.Provider>
        </View>
      );
    }

    case "list_item":
      return <>{children({ inListItem: true, spaced: false })}</>;

    case "task_list_item":
      return (
        <TaskListItem
          checked={node.checked ?? false}
          loose={isLooseItem(node)}
          rtl={isRtlText(leadingText(node))}
          attributes={attributes}
          {...(styles?.task_list_item ? { nodeStyle: styles.task_list_item } : {})}
        >
          {children({ inListItem: true, spaced: false })}
        </TaskListItem>
      );

    case "footnote_section":
      return (
        <View layout={blockLayout({ marginTop: theme.spacing.l }, styles?.footnote_section)} style={blockStyle(undefined, styles?.footnote_section)}>
          <HorizontalRule />
          {(node.children ?? []).map((child, index) => (
            <NodeRenderer key={index} node={child} depth={depth + 1} inListItem={false} />
          ))}
        </View>
      );

    case "footnote_definition": {
      // Notes are one theme step smaller than the text they belong to.
      const noteAttributes = applyTextStyle(
        {
          ...attributes,
          fontSize: theme.fontSizes.s,
          color: toColor(theme.colors.textMuted ?? theme.colors.text, attributes.color),
        },
        styles?.footnote_definition,
      );
      return (
        <ListItem
          marker={`${node.start ?? ""}.`}
          markerWidth={orderedMarkerWidth(node.start ?? 1, 1, noteAttributes.fontSize)}
          attributes={noteAttributes}
          {...(styles?.footnote_definition ? { nodeStyle: styles.footnote_definition } : {})}
        >
          {children({
            inListItem: true,
            spaced: false,
            attributes: noteAttributes,
            lineHeight: lineHeightFor(noteAttributes, styles?.footnote_definition),
          })}
        </ListItem>
      );
    }

    case "table":
      return <TableRenderer node={node} attributes={attributes} />;

    default:
      // Inline nodes outside a text block (a custom renderer's Renderer call).
      if (isInlineNode(node)) {
        return (
          <InlineGroup
            nodes={[node]}
            start={0}
            end={1}
            attributes={attributes}
            lineHeight={bodyLineHeight}
            inListItem={inListItem}
            spaced={false}
          />
        );
      }
      return null;
  }
};

export const NodeRenderer = memo(
  NodeRendererComponent,
  (previous, next) =>
    previous.node === next.node &&
    previous.depth === next.depth &&
    previous.inListItem === next.inListItem,
) as FC<NodeRendererProps>;

export const BLOCK_GROUP_SIZE = 32;

// Never add a block-count threshold here: a document that switches between
// the flat and the grouped tree while it grows remounts every block.
const canGroupDocumentBlocks = (blocks: readonly MarkdownNode[], documentStyle: unknown): boolean => {
  if (documentStyle) return false;
  for (const block of blocks) {
    if (isInlineNode(block)) return false;
  }
  return true;
};

type BlockGroupProps = { nodes: readonly MarkdownNode[]; start: number; end: number; depth: number };

const BlockGroupComponent: FC<BlockGroupProps> = ({ nodes, start, end, depth }) => {
  const elements: ReactNode[] = [];
  for (let index = start; index < end; index += 1) {
    const child = nodes[index]!;
    elements.push(<NodeRenderer key={`${child.type}-${index}`} node={child} depth={depth + 1} inListItem={false} />);
  }
  return <View>{elements}</View>;
};

const BlockGroup = memo(BlockGroupComponent, (previous, next) => {
  if (previous.start !== next.start || previous.end !== next.end || previous.depth !== next.depth) {
    return false;
  }
  for (let index = next.start; index < next.end; index += 1) {
    if (previous.nodes[index] !== next.nodes[index]) return false;
  }
  return true;
});
