"use no memo";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FC,
  type ReactNode,
} from "react";
import { Linking } from "nitro-ui-core";
import { Image as NativeImage, TapGestureRecognizer, View } from "nitro-ui-renderer";
import { ImageLoader, type Image as LoadedImage } from "nitro-ui-renderer/hybrids";
import { useMarkdownContext, type LinkPressHandler } from "../MarkdownContext";
import { MarkdownTextView } from "../render/MarkdownTextView";
import type { AlertKind } from "../render/block-model";
import {
  FOOTNOTE_HREF_PREFIX,
  applyTextStyle,
  isRtlText,
  plainTextBlock,
  toColor,
  type TextAttributes,
  type TextBlock,
} from "../render/text-runs";
import {
  defaultMarkdownTheme,
  type MarkdownLayoutStyle,
  type MarkdownNodeStyle,
  type MarkdownTheme,
  type MarkdownViewStyle as StyleProps,
} from "../theme";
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

/** Draws the footnote with a label, for the note that opens under a pressed reference. */
export const FootnoteNoteContext = createContext<((label: string) => ReactNode) | null>(null);

/** The native text view for one paragraph, heading or cell. */
export const TextBlockView: FC<TextBlockViewProps> = ({
  block,
  lineHeight,
  textAlign,
  selectable,
  layout,
  style,
}) => {
  const { onLinkPress, theme } = useMarkdownContext();
  const renderNote = useContext(FootnoteNoteContext);
  // The label of the footnote that shows under this text.
  const [openNote, setOpenNote] = useState<string | null>(null);
  const { links } = block;
  const handleLinkPress = useCallback(
    (index: number) => {
      const href = links[index];
      if (href === undefined) return;
      if (!renderNote || !href.startsWith(FOOTNOTE_HREF_PREFIX)) {
        void pressLink(href, onLinkPress);
        return;
      }
      const label = href.slice(FOOTNOTE_HREF_PREFIX.length);
      // The view cannot scroll its parent to the note, so the note opens here.
      void Promise.resolve(onLinkPress?.(href)).then(
        (result) => {
          if (result !== false) setOpenNote((current) => (current === label ? null : label));
        },
        (error: unknown) => {
          if (isDev()) console.warn("[NitroMarkdown] Link press handler failed:", error);
        },
      );
    },
    [links, onLinkPress, renderNote],
  );
  if (block.runs.length === 0) return null;
  const text = (
    <MarkdownTextView
      runs={block.runs}
      lineHeight={lineHeight}
      // Text that starts in a right-to-left script starts at the right edge.
      textAlign={textAlign ?? (isRtlText(block.text) ? "right" : "left")}
      accessibilityText={block.text}
      {...(selectable ? { selectable } : {})}
      {...(links.length > 0 ? { onLinkPress: handleLinkPress } : {})}
      {...(layout ? { layout } : {})}
      {...(style ? { style } : {})}
    />
  );
  const note = openNote !== null && renderNote ? renderNote(openNote) : null;
  if (!note) return text;
  return (
    <>
      {text}
      <View
        layout={{ paddingHorizontal: theme.spacing.m, paddingTop: theme.spacing.s, marginBottom: theme.spacing.s }}
        style={{ background: theme.colors.surfaceLight ?? "transparent", cornerRadius: theme.borderRadius.s }}
      >
        {note}
      </View>
    </>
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

const ALERT_TITLES: Record<AlertKind, string> = {
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
};

type BlockquoteProps = {
  children?: ReactNode;
  nodeStyle?: MarkdownNodeStyle;
  /** Makes the quote a GitHub alert: an accent bar and a title in the color of its kind. */
  alert?: AlertKind;
  /** The text attributes of the quote, for the alert title. */
  attributes?: TextAttributes;
};

export const Blockquote: FC<BlockquoteProps> = ({ children, nodeStyle, alert, attributes }) => {
  const { theme, alertTitles } = useMarkdownContext();
  // A theme without alert colors uses the default palette.
  const accent = alert
    ? (theme.colors.alerts?.[alert] ?? defaultMarkdownTheme.colors.alerts?.[alert])
    : theme.colors.blockquote;
  const title = useMemo(
    () =>
      alert && attributes
        ? plainTextBlock(alertTitles?.[alert] ?? ALERT_TITLES[alert], {
            ...attributes,
            fontWeight: 600,
            italic: false,
            color: toColor(accent, attributes.color),
          })
        : null,
    [alert, attributes, accent, alertTitles],
  );
  return (
    <View
      layout={blockLayout({ flexDirection: "row", marginVertical: theme.spacing.m }, nodeStyle)}
      style={blockStyle(
        { background: theme.colors.surfaceLight ?? "transparent", cornerRadius: theme.borderRadius.s },
        nodeStyle,
      )}
    >
      <View layout={{ width: 4 }} style={{ background: accent ?? "transparent" }} />
      <View
        layout={{
          flex: 1,
          paddingLeft: theme.spacing.l,
          paddingRight: theme.spacing.m,
          paddingVertical: theme.spacing.m,
        }}
      >
        {title && attributes ? (
          <TextBlockView
            block={title}
            lineHeight={lineHeightFor(attributes, undefined)}
            layout={{ marginBottom: theme.spacing.xs }}
          />
        ) : null}
        {children}
      </View>
    </View>
  );
};

type DetailsProps = {
  summary: TextBlock;
  /** Shows the content from the start, as the `open` attribute does. */
  open: boolean;
  attributes: TextAttributes;
  children?: ReactNode;
  nodeStyle?: MarkdownNodeStyle;
};

const DETAILS_MARKER_WIDTH = 22;

/** An HTML `<details>`: a summary line that shows and hides the content on a tap. */
export const Details: FC<DetailsProps> = ({ summary, open, attributes, children, nodeStyle }) => {
  const { theme } = useMarkdownContext();
  const [shown, setShown] = useState(open);
  // A stream can add the `open` attribute after the first render.
  useEffect(() => setShown(open), [open]);
  const tap = useMemo(() => {
    const recognizer = new TapGestureRecognizer();
    recognizer.onTap = () => setShown((current) => !current);
    return recognizer;
  }, []);
  const marker = useMemo(
    () => plainTextBlock(shown ? "▾" : "▸", { ...attributes, color: toColor(theme.colors.accent, attributes.color) }),
    [shown, attributes, theme],
  );
  const lineHeight = lineHeightFor(attributes, undefined);
  return (
    <View
      layout={blockLayout({ marginBottom: theme.spacing.l }, nodeStyle)}
      style={blockStyle(undefined, nodeStyle)}
    >
      <View gestureRecognizers={[tap]} layout={{ flexDirection: "row", alignItems: "flex-start" }}>
        <TextBlockView
          block={marker}
          lineHeight={lineHeight}
          textAlign="center"
          layout={{ minWidth: DETAILS_MARKER_WIDTH, marginRight: theme.spacing.s }}
        />
        <View layout={{ flex: 1, minWidth: 0 }}>
          <TextBlockView block={summary} lineHeight={lineHeight} />
        </View>
      </View>
      {shown ? (
        <View layout={{ marginLeft: DETAILS_MARKER_WIDTH + theme.spacing.s, marginTop: theme.spacing.s }}>
          {children}
        </View>
      ) : null}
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
          textAlign="left"
          layout={{ marginBottom: theme.spacing.s }}
        />
      ) : null}
      <TextBlockView
        block={block}
        lineHeight={nodeStyle?.lineHeight ?? Math.round(codeAttributes.fontSize * 1.5)}
        // Code reads left to right in every language.
        textAlign="left"
        selectable
      />
    </View>
  );
};

type ListItemProps = {
  marker: string;
  /** The width of the marker column; the numbers of an ordered list end at its right edge. */
  markerWidth?: number;
  /** An item of a loose list: its paragraphs get space between them. */
  loose?: boolean;
  /** A right-to-left item: the marker is at the right of the text. */
  rtl?: boolean;
  attributes: TextAttributes;
  children?: ReactNode;
  nodeStyle?: MarkdownNodeStyle;
};

export const ListItem: FC<ListItemProps> = ({ marker, markerWidth, loose, rtl, attributes, children, nodeStyle }) => {
  const { theme } = useMarkdownContext();
  const markerBlock = useMemo(
    () => plainTextBlock(marker, { ...attributes, color: toColor(theme.colors.accent, attributes.color) }),
    [marker, attributes, theme],
  );
  return (
    <View
      layout={blockLayout(
        { flexDirection: rtl ? "row-reverse" : "row", alignItems: "flex-start", marginBottom: theme.spacing.s },
        nodeStyle,
      )}
      style={blockStyle(undefined, nodeStyle)}
    >
      <TextBlockView
        block={markerBlock}
        lineHeight={lineHeightFor(attributes, undefined)}
        textAlign={markerWidth === undefined ? "center" : "right"}
        layout={{ minWidth: markerWidth ?? 22, ...(rtl ? { marginLeft: theme.spacing.s } : { marginRight: theme.spacing.s }) }}
      />
      <View layout={itemBodyLayout(theme, loose)}>{children}</View>
    </View>
  );
};

const itemBodyLayout = (theme: MarkdownTheme, loose: boolean | undefined): MarkdownLayoutStyle =>
  loose ? { flex: 1, minWidth: 0, gap: theme.spacing.m } : { flex: 1, minWidth: 0 };

type TaskListItemProps = {
  checked: boolean;
  loose?: boolean;
  rtl?: boolean;
  attributes: TextAttributes;
  children?: ReactNode;
  nodeStyle?: MarkdownNodeStyle;
};

export const TaskListItem: FC<TaskListItemProps> = ({ checked, loose, rtl, attributes, children, nodeStyle }) => {
  const { theme } = useMarkdownContext();
  const accent = theme.colors.accent ?? "#3b3f8c";
  const lineHeight = lineHeightFor(attributes, undefined);
  return (
    <View
      layout={blockLayout(
        { flexDirection: rtl ? "row-reverse" : "row", alignItems: "flex-start", marginBottom: theme.spacing.s },
        nodeStyle,
      )}
      style={blockStyle(undefined, nodeStyle)}
    >
      <View
        layout={{
          width: CHECKBOX_SIZE,
          height: CHECKBOX_SIZE,
          borderWidth: 2,
          ...(rtl ? { marginLeft: theme.spacing.s } : { marginRight: theme.spacing.s }),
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
      <View layout={itemBodyLayout(theme, loose)}>{children}</View>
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
  /** The link the image is in: a tap opens it. */
  linkHref?: string;
  /** An image in a row of images has no margin of its own. */
  inRow?: boolean;
  attributes: TextAttributes;
  nodeStyle?: MarkdownNodeStyle;
};

/**
 * A remote image, loaded with fetch; shows its alt text while loading and when it fails.
 * It draws at its own size and shrinks to the width of its parent, so a small image stays sharp.
 */
export const Image: FC<MarkdownImageProps> = ({ url, alt, linkHref, inRow, attributes, nodeStyle }) => {
  const { theme, imageOptions, onLinkPress } = useMarkdownContext();
  const href = getAllowedImageHref(url, imageOptions);
  const [state, setState] = useState<ImageState>({ status: "loading" });
  // One recognizer per link: a new `onLinkPress` function must not make a new native object.
  const linkPress = useRef(onLinkPress);
  linkPress.current = onLinkPress;
  const tap = useMemo(() => {
    if (linkHref === undefined) return null;
    const recognizer = new TapGestureRecognizer();
    recognizer.onTap = () => void pressLink(linkHref, linkPress.current);
    return recognizer;
  }, [linkHref]);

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

  const layoutBase: MarkdownLayoutStyle = inRow ? {} : { marginVertical: theme.spacing.m };
  if (href && state.status === "loaded" && state.image.width > 0 && state.image.height > 0) {
    return (
      <NativeImage
        image={state.image}
        resizeMode="contain"
        layout={blockLayout(
          {
            ...layoutBase,
            width: state.image.width,
            maxWidth: "100%",
            aspectRatio: state.image.width / state.image.height,
          },
          nodeStyle,
        )}
        style={blockStyle({ cornerRadius: theme.borderRadius.m }, nodeStyle)}
        {...(tap ? { gestureRecognizers: [tap] } : {})}
      />
    );
  }
  const label = alt ? alt : href ? "" : url;
  if (!label) return <View layout={blockLayout({ ...layoutBase, height: 0 }, nodeStyle)} />;
  const labelAttributes: TextAttributes = {
    ...attributes,
    italic: true,
    color: toColor(theme.colors.textMuted, attributes.color),
  };
  // The alt text of a linked image is the link while the image is not there.
  const block: TextBlock =
    linkHref === undefined
      ? plainTextBlock(label, labelAttributes)
      : {
          runs: [
            {
              ...labelAttributes,
              color: toColor(theme.colors.link, labelAttributes.color),
              underline: true,
              text: label,
              link: 0,
              math: "none",
            },
          ],
          links: [linkHref],
          text: label,
        };
  return (
    <TextBlockView
      block={block}
      lineHeight={lineHeightFor(attributes, undefined)}
      layout={blockLayout(layoutBase, nodeStyle)}
    />
  );
};
