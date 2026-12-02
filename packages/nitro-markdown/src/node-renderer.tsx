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
  applyTextStyle,
  baseTextAttributes,
  displayMathBlock,
  flattenInline,
  isInlineNode,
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
  const { renderers, theme, styles } = useMarkdownContext();
  const attributes = useTextAttributes();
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
      const block = flattenInline(node.children ?? [], headingAttrs, theme, styles);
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
      const quoteAttributes = applyTextStyle(
        { ...attributes, color: toColor(theme.colors.textMuted ?? theme.colors.text, attributes.color) },
        styles?.blockquote,
      );
      return (
        <Blockquote {...(styles?.blockquote ? { nodeStyle: styles.blockquote } : {})}>
          <TextAttributesContext.Provider value={quoteAttributes}>
            {children({ attributes: quoteAttributes, spaced: false })}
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
          {...(styles?.image ? { nodeStyle: styles.image } : {})}
        />
      );

    case "list": {
      const ordered = node.ordered ?? false;
      const start = node.start ?? 1;
      const nested = inListItem;
      return (
        <View
          layout={blockLayout(
            nested ? { marginLeft: theme.spacing.s } : { marginBottom: theme.spacing.m },
            styles?.list,
          )}
          style={blockStyle(undefined, styles?.list)}
        >
          {(node.children ?? []).map((item, index) =>
            item.type === "task_list_item" ? (
              <NodeRenderer key={index} node={item} depth={depth + 1} inListItem />
            ) : (
              <ListItem
                key={index}
                marker={listMarker(ordered, start, index, depth)}
                attributes={attributes}
                {...(styles?.list_item ? { nodeStyle: styles.list_item } : {})}
              >
                <NodeRenderer node={item} depth={depth + 1} inListItem />
              </ListItem>
            ),
          )}
        </View>
      );
    }

    case "list_item":
      return <>{children({ inListItem: true, spaced: false })}</>;

    case "task_list_item":
      return (
        <TaskListItem
          checked={node.checked ?? false}
          attributes={attributes}
          {...(styles?.task_list_item ? { nodeStyle: styles.task_list_item } : {})}
        >
          {children({ inListItem: true, spaced: false })}
        </TaskListItem>
      );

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
