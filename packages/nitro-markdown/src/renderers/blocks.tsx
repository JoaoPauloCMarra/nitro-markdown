import { useCallback, useEffect, useMemo, useState, type FC, type ReactNode } from "react";
import { Linking } from "nitro-ui-core";
import { Image as NativeImage, View } from "nitro-ui-renderer";
import { ImageLoader, type Image as LoadedImage } from "nitro-ui-renderer/hybrids";
import { useMarkdownContext, type LinkPressHandler } from "../MarkdownContext";
import { MarkdownTextView } from "../render/MarkdownTextView";
import {
  applyTextStyle,
  plainTextBlock,
  toColor,
  type TextAttributes,
  type TextBlock,
} from "../render/text-runs";
import type { MarkdownLayoutStyle, MarkdownNodeStyle, MarkdownTheme, MarkdownViewStyle as StyleProps } from "../theme";
import { defaultHighlighter, type CodeHighlighter } from "../utils/code-highlight";
import { isDev } from "../utils/dev";
import { getAllowedExternalHref, getAllowedImageHref } from "../utils/link-security";

const LINE_HEIGHT_RATIO = 1.6;
const HEADING_LINE_HEIGHT_RATIO = 1.3;
const CHECKBOX_SIZE = 18;

/** Merges a node style's view part over the renderer's defaults. */
export const blockLayout = (
  base: MarkdownLayoutStyle,
  nodeStyle: MarkdownNodeStyle | undefined,
): MarkdownLayoutStyle => (nodeStyle?.layout ? { ...base, ...nodeStyle.layout } : base);

export const blockStyle = (
  base: StyleProps | undefined,
  nodeStyle: MarkdownNodeStyle | undefined,
): StyleProps | undefined => (nodeStyle?.style ? { ...base, ...nodeStyle.style } : base);

/** Runs the link handler, then opens an allowed link (http, https, mailto, tel, sms) unless it returned false. */
export const pressLink = async (
  href: string,
  onLinkPress: LinkPressHandler | undefined,
): Promise<void> => {
  try {
    const shouldOpen = (await Promise.resolve(onLinkPress?.(href))) !== false;
    const allowed = getAllowedExternalHref(href);
    if (!shouldOpen || !allowed) return;
    await Linking.openURL(allowed);
  } catch (error) {
    if (isDev()) console.warn("[NitroMarkdown] Link press handler failed:", error);
  }
};

type TextBlockViewProps = {
  block: TextBlock;
  lineHeight: number;
  textAlign?: "left" | "center" | "right";
  /** Lets the user select and copy the text. */
  selectable?: boolean;
  layout?: MarkdownLayoutStyle;
  style?: StyleProps;
};

/** The native text view for one paragraph, heading or cell. */
export const TextBlockView: FC<TextBlockViewProps> = ({
  block,
  lineHeight,
  textAlign,
  selectable,
  layout,
  style,
}) => {
  const { onLinkPress } = useMarkdownContext();
  const { links } = block;
  const handleLinkPress = useCallback(
    (index: number) => {
      const href = links[index];
      if (href !== undefined) void pressLink(href, onLinkPress);
    },
    [links, onLinkPress],
  );
  if (block.runs.length === 0) return null;
  return (
    <MarkdownTextView
      runs={block.runs}
      lineHeight={lineHeight}
      textAlign={textAlign ?? "left"}
      accessibilityText={block.text}
      {...(selectable ? { selectable } : {})}
      {...(links.length > 0 ? { onLinkPress: handleLinkPress } : {})}
      {...(layout ? { layout } : {})}
      {...(style ? { style } : {})}
    />
  );
};

export const lineHeightFor = (attributes: TextAttributes, style: MarkdownNodeStyle | undefined) =>
  style?.lineHeight ?? Math.round(attributes.fontSize * LINE_HEIGHT_RATIO);

export const headingAttributes = (
  base: TextAttributes,
  theme: MarkdownTheme,
  level: number,
  style: MarkdownNodeStyle | undefined,
): TextAttributes => {
  const sizes = theme.fontSizes;
  const fontSize = [sizes.h1, sizes.h2, sizes.h3, sizes.h4, sizes.h5, sizes.h6][
    Math.min(Math.max(level, 1), 6) - 1
  ]!;
  const weight = theme.headingWeight;
  return applyTextStyle(
    {
      ...base,
      fontSize,
      fontWeight: weight === undefined ? 700 : weight === "normal" ? 400 : weight === "bold" ? 700 : weight,
      color: toColor(theme.colors.heading, base.color),
      fontFamily: theme.fontFamilies.heading ?? base.fontFamily,
    },
    style,
  );
};

export const headingLineHeight = (attributes: TextAttributes, style: MarkdownNodeStyle | undefined) =>
  style?.lineHeight ?? Math.round(attributes.fontSize * HEADING_LINE_HEIGHT_RATIO);

type ContainerProps = { children?: ReactNode; nodeStyle?: MarkdownNodeStyle };

export const Blockquote: FC<ContainerProps> = ({ children, nodeStyle }) => {
  const { theme } = useMarkdownContext();
  return (
    <View
      layout={blockLayout({ flexDirection: "row", marginVertical: theme.spacing.m }, nodeStyle)}
      style={blockStyle(
        { background: theme.colors.surfaceLight ?? "transparent", cornerRadius: theme.borderRadius.s },
        nodeStyle,
      )}
    >
      <View layout={{ width: 4 }} style={{ background: theme.colors.blockquote ?? "transparent" }} />
      <View
        layout={{
          flex: 1,
          paddingLeft: theme.spacing.l,
          paddingRight: theme.spacing.m,
          paddingVertical: theme.spacing.m,
        }}
      >
        {children}
      </View>
    </View>
  );
};

export const HorizontalRule: FC<{ nodeStyle?: MarkdownNodeStyle }> = ({ nodeStyle }) => {
  const { theme } = useMarkdownContext();
  return (
    <View
      layout={blockLayout({ height: 1, marginVertical: theme.spacing.xl }, nodeStyle)}
      style={blockStyle({ background: theme.colors.border ?? "transparent" }, nodeStyle)}
    />
  );
};

const resolveHighlighter = (
  highlightCode: boolean | CodeHighlighter | undefined,
): CodeHighlighter | null =>
  highlightCode === true ? defaultHighlighter : typeof highlightCode === "function" ? highlightCode : null;

type CodeBlockProps = {
  content: string;
  language?: string;
  attributes: TextAttributes;
  nodeStyle?: MarkdownNodeStyle;
};

/** Code keeps its line breaks and wraps long lines. */
export const CodeBlock: FC<CodeBlockProps> = ({ content, language, attributes, nodeStyle }) => {
  const { theme, highlightCode, onError } = useMarkdownContext();
  const codeAttributes = useMemo(
    () =>
      applyTextStyle(
        {
          ...attributes,
          monospace: true,
          fontFamily: theme.fontFamilies.mono ?? "",
          fontSize: theme.fontSizes.s,
          fontWeight: 400,
          italic: false,
          color: toColor(theme.colors.code ?? theme.colors.text, attributes.color),
          background: 0,
        },
        nodeStyle,
      ),
    [attributes, theme, nodeStyle],
  );
  const text = content.replace(/\n$/, "");
  const block = useMemo<TextBlock>(() => {
    const highlighter = resolveHighlighter(highlightCode);
    if (!highlighter || !language) return plainTextBlock(text, codeAttributes);
    try {
      const colors = theme.colors.codeTokenColors ?? {};
      const runs: TextBlock["runs"] = [];
      for (const token of highlighter(language, text)) {
        const color = toColor(colors[token.type], codeAttributes.color);
        const previous = runs[runs.length - 1];
        if (previous && previous.color === color) previous.text += token.text;
        else runs.push({ ...codeAttributes, color, text: token.text, link: -1, math: "none" });
      }
      return { runs, links: [], text };
    } catch (error) {
      onError?.(error, "transform");
      return plainTextBlock(text, codeAttributes);
    }
  }, [highlightCode, language, text, codeAttributes, theme, onError]);

  return (
    <View
      layout={blockLayout(
        { padding: theme.spacing.l, marginVertical: theme.spacing.m, borderWidth: 1 },
        nodeStyle,
      )}
      style={blockStyle(
        {
          background: theme.colors.codeBackground ?? "transparent",
          borderColor: theme.colors.border ?? "transparent",
          cornerRadius: theme.borderRadius.m,
        },
        nodeStyle,
      )}
    >
      {theme.showCodeLanguage && language ? (
        <TextBlockView
          block={plainTextBlock(language.toUpperCase(), {
            ...codeAttributes,
            fontSize: theme.fontSizes.xs,
            fontWeight: 600,
            color: toColor(theme.colors.codeLanguage, codeAttributes.color),
          })}
          lineHeight={0}
          layout={{ marginBottom: theme.spacing.s }}
        />
      ) : null}
      <TextBlockView block={block} lineHeight={nodeStyle?.lineHeight ?? Math.round(codeAttributes.fontSize * 1.5)} selectable />
    </View>
  );
};

type ListItemProps = {
  marker: string;
  attributes: TextAttributes;
  children?: ReactNode;
  nodeStyle?: MarkdownNodeStyle;
};

export const ListItem: FC<ListItemProps> = ({ marker, attributes, children, nodeStyle }) => {
  const { theme } = useMarkdownContext();
  const markerBlock = useMemo(
    () => plainTextBlock(marker, { ...attributes, color: toColor(theme.colors.accent, attributes.color) }),
    [marker, attributes, theme],
  );
  return (
    <View
      layout={blockLayout(
        { flexDirection: "row", alignItems: "flex-start", marginBottom: theme.spacing.s },
        nodeStyle,
      )}
      style={blockStyle(undefined, nodeStyle)}
    >
      <TextBlockView
        block={markerBlock}
        lineHeight={lineHeightFor(attributes, undefined)}
        textAlign="center"
        layout={{ minWidth: 22, marginRight: theme.spacing.s }}
      />
      <View layout={{ flex: 1, minWidth: 0 }}>{children}</View>
    </View>
  );
};

type TaskListItemProps = {
  checked: boolean;
  attributes: TextAttributes;
  children?: ReactNode;
  nodeStyle?: MarkdownNodeStyle;
};

export const TaskListItem: FC<TaskListItemProps> = ({ checked, attributes, children, nodeStyle }) => {
  const { theme } = useMarkdownContext();
  const accent = theme.colors.accent ?? "#2563eb";
  const lineHeight = lineHeightFor(attributes, undefined);
  return (
    <View
      layout={blockLayout(
        { flexDirection: "row", alignItems: "flex-start", marginBottom: theme.spacing.s },
        nodeStyle,
      )}
      style={blockStyle(undefined, nodeStyle)}
    >
      <View
        layout={{
          width: CHECKBOX_SIZE,
          height: CHECKBOX_SIZE,
          borderWidth: 2,
          marginRight: theme.spacing.s,
          marginTop: Math.max(0, (lineHeight - CHECKBOX_SIZE) / 2),
          alignItems: "center",
          justifyContent: "center",
        }}
        style={{ borderColor: accent, cornerRadius: 4, ...(checked ? { background: accent } : {}) }}
      >
        {checked ? (
          <View layout={{ width: 8, height: 8 }} style={{ background: theme.colors.surface ?? "#ffffff", cornerRadius: 2 }} />
        ) : null}
      </View>
      <View layout={{ flex: 1, minWidth: 0 }}>{children}</View>
    </View>
  );
};

type ImageState =
  | { status: "loading" }
  | { status: "loaded"; image: LoadedImage }
  | { status: "failed" };

type MarkdownImageProps = {
  url: string;
  alt?: string;
  attributes: TextAttributes;
  nodeStyle?: MarkdownNodeStyle;
};

/** A remote image, loaded with fetch; shows its alt text while loading and when it fails. */
export const Image: FC<MarkdownImageProps> = ({ url, alt, attributes, nodeStyle }) => {
  const { theme, imageOptions } = useMarkdownContext();
  const href = getAllowedImageHref(url, imageOptions);
  const [state, setState] = useState<ImageState>({ status: "loading" });

  useEffect(() => {
    if (!href) return;
    let active = true;
    setState({ status: "loading" });
    const loader = new ImageLoader(async () => {
      const response = await fetch(href);
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${href}`);
      return response.arrayBuffer();
    });
    loader.loadImage().then(
      (image) => {
        if (active) setState({ status: "loaded", image });
      },
      () => {
        if (active) setState({ status: "failed" });
      },
    );
    return () => {
      active = false;
    };
  }, [href]);

  const layoutBase: MarkdownLayoutStyle = { marginVertical: theme.spacing.m };
  if (href && state.status === "loaded" && state.image.width > 0 && state.image.height > 0) {
    return (
      <NativeImage
        image={state.image}
        resizeMode="contain"
        layout={blockLayout(
          { ...layoutBase, width: "100%", aspectRatio: state.image.width / state.image.height },
          nodeStyle,
        )}
        style={blockStyle({ cornerRadius: theme.borderRadius.m }, nodeStyle)}
      />
    );
  }
  const label = alt ? alt : href ? "" : url;
  if (!label) return <View layout={blockLayout({ ...layoutBase, height: 0 }, nodeStyle)} />;
  return (
    <TextBlockView
      block={plainTextBlock(label, {
        ...attributes,
        italic: true,
        color: toColor(theme.colors.textMuted, attributes.color),
      })}
      lineHeight={lineHeightFor(attributes, undefined)}
      layout={blockLayout(layoutBase, nodeStyle)}
    />
  );
};
