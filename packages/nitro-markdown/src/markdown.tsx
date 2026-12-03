"use no memo";
import { useCallback, useEffect, useMemo, useRef, useState, type FC, type ReactNode } from "react";
import {
  List,
  View,
  createListDataSource,
  type ListDataSource,
  type ListProps,

} from "nitro-ui-renderer";
import type { MarkdownNode } from "./headless";
import type { AlertKind } from "./render/block-model";
import {
  cloneInternalAst,
  cloneMarkdownNode,
  isInternalAst,
  type InternalAstCloneCache,
} from "./utils/freeze-ast";
import { readFlattenedText } from "./utils/text-content";
import type { ParserOptions } from "./Markdown.nitro";
import {
  MarkdownContext,
  type CustomRenderers,
  type LinkPressHandler,
  type MarkdownContextValue,
  type TableOptions,
} from "./MarkdownContext";
import { NodeRenderer, footnoteNoteRenderer } from "./node-renderer";
import { FootnoteNoteContext } from "./renderers/blocks";
import { groupHtmlDetails } from "./utils/html-details";
import { MarkdownTextView } from "./render/MarkdownTextView";
import { baseTextAttributes, plainTextBlock, toColor } from "./render/text-runs";
import {
  defaultMarkdownTheme,
  minimalMarkdownTheme,
  mergeThemes,
  type MarkdownLayoutStyle,
  type MarkdownViewStyle,
  type PartialMarkdownTheme,
  type NodeStyleOverrides,
  type StylingStrategy,
} from "./theme";
import type { CodeHighlighter } from "./utils/code-highlight";
import type { UrlSafetyOptions } from "./utils/link-security";
import {
  applyAfterParsePlugins,
  applyBeforeParsePlugins,
  getParserOptionsKey,
  hashString,
  materializeMarkdownNode,
  useStableParserOptions,
  parseWithNativeParser,
  safeOnError,
  sortPluginsByPriority,
  warnInDev,
  ERROR_PHASE,
  type MarkdownErrorPhase,
} from "./utils/parse-pipeline";
import { reuseStableAstNodes } from "./utils/incremental-ast";

export type { MarkdownErrorPhase } from "./utils/parse-pipeline";

type ParseAstCacheEntry = {
  text: string;
  ast: MarkdownNode;
};

const MAX_PARSE_CACHE_ENTRIES = 32;
const MAX_CACHEABLE_TEXT_LENGTH = 24_000;
const EMPTY_RENDERERS: CustomRenderers = {};

export type ParseCacheStats = {
  hits: number;
  misses: number;
  evictions: number;
  size: number;
};

export type AstTransform = (ast: MarkdownNode) => MarkdownNode;
/** Options for the native `List` that holds a virtualized document. */
export type MarkdownVirtualizationOptions = Pick<
  ListProps<{ block: MarkdownNode }>,
  "estimatedItemSize" | "contentPadding" | "showsVerticalScrollIndicator"
> & {
  /**
   * Keeps the end of the document in view while it grows, as a chat does.
   * The list stops following when the user drags it. Defaults to false.
   */
  followEnd?: boolean;
};

type BlockItems = { block: MarkdownNode; end: null };

// The row after the last block. Its key never changes, so the list follows it
// until the user drags; an anchor on the last block would change with each block.
const END_ROW = { key: "end", type: "end", data: null } as const;
const END_ANCHOR = { type: "end", key: "end", alignment: 1 } as const;
// The end row has no content, so a new snapshot never rebinds it.
const isSameEnd = (): boolean => true;
const renderEndRow = () => <View layout={{ height: 1 }} />;

export type MarkdownPlugin = {
  /**
   * Optional plugin name used for diagnostics and debugging.
   */
  name?: string;
  /**
   * Optional plugin version metadata for diagnostics.
   */
  version?: string | number;
  /**
   * Execution priority. Higher values run first (default: 0).
   */
  priority?: number;
  /**
   * Optional text preprocessor executed before native parsing.
   * Should return a full markdown string.
   */
  beforeParse?: (markdown: string) => string;
  /**
   * Optional AST postprocessor executed after native parsing.
   * The callback receives an isolated AST. It is mutable by default and frozen
   * when `options.freezeAst` is true.
   */
  afterParse?: AstTransform;
};

export type MarkdownParseCompleteResult = {
  raw: string;
  ast: MarkdownNode;
  text: string;
  /**
   * Per-instance parse cache counters for the current parse cycle.
   */
  cacheStats?: ParseCacheStats;
};

const getCachedParsedAst = (
  text: string,
  options: ParserOptions | undefined,
  cache: Map<string, ParseAstCacheEntry>,
  stats: { hits: number; misses: number; evictions: number },
  freezeAst: boolean,
  cloneAst = true,
): MarkdownNode => {
  if (text.length > MAX_CACHEABLE_TEXT_LENGTH) {
    return parseWithNativeParser(text, options);
  }

  const cacheKey = `${getParserOptionsKey(options)}|${text.length}|${hashString(text)}`;
  const cachedEntry = cache.get(cacheKey);
  if (cachedEntry?.text === text) {
    stats.hits += 1;
    cache.delete(cacheKey);
    cache.set(cacheKey, cachedEntry);
    return cloneAst
      ? materializeMarkdownNode(cachedEntry.ast, freezeAst)
      : cachedEntry.ast;
  }

  stats.misses += 1;
  const parsedNode = parseWithNativeParser(text, options);
  cache.set(cacheKey, {
    text,
    ast: cloneAst ? materializeMarkdownNode(parsedNode, true) : parsedNode,
  });
  if (cache.size > MAX_PARSE_CACHE_ENTRIES) {
    const oldestCacheKey = cache.keys().next().value;
    if (typeof oldestCacheKey === "string") {
      cache.delete(oldestCacheKey);
      stats.evictions += 1;
    }
  }

  return cloneAst ? materializeMarkdownNode(parsedNode, freezeAst) : parsedNode;
};

export type MarkdownProps = {
  /**
   * The markdown string to parse and render.
   */
  children: string;
  /**
   * Parser options to enable GFM, math, or raw HTML AST support.
   */
  options?: ParserOptions;
  /**
   * Optional parser plugins for preprocessing and AST postprocessing.
   */
  plugins?: MarkdownPlugin[];
  /**
   * Optional pre-parsed AST.
   * When provided, native parse is skipped and this tree is rendered instead.
   */
  sourceAst?: MarkdownNode;
  /**
   * Enables internal parse AST cache keyed by parser options and markdown.
   * Disable to force native parse on each parse cycle.
   * @default true
   */
  parseCache?: boolean;
  /**
   * Optional transform applied after parsing and before rendering.
   * The transformed AST is also returned in `onParseComplete`.
   * The callback receives an isolated AST. It is mutable by default and frozen
   * when `options.freezeAst` is true.
   */
  astTransform?: AstTransform;
  /**
   * Deprecated callback retained for source compatibility. It fires in the
   * effect phase after the current AST has rendered; use `onParseComplete` for
   * completed parse data or `MarkdownStream` for asynchronous parse state.
   */
  onParsingInProgress?: () => void;
  /**
   * Callback fired when parsing completes.
   */
  onParseComplete?: (result: MarkdownParseCompleteResult) => void;
  /**
   * Called when a parse error or plugin error occurs.
   * @param error - The thrown error.
   * @param phase - Where the error occurred.
   * @param pluginName - The plugin name, if applicable.
   */
  onError?: (
    error: Error,
    phase: MarkdownErrorPhase,
    pluginName?: string,
  ) => void;
  /**
   * Custom renderers for specific markdown node types.
   * Each renderer receives { node, children, Renderer } plus type-specific props.
   */
  renderers?: CustomRenderers;
  /**
   * Custom theme tokens to override default styles.
   */
  theme?: PartialMarkdownTheme;
  /**
   * Style overrides for specific node types.
   * Applied after internal styles, allowing fine-grained customization.
   * @example
   * ```tsx
   * <Markdown styles={{ heading: { color: 'red' }, code_block: { borderRadius: 0 } }}>
   *   {content}
   * </Markdown>
   * ```
   */
  styles?: NodeStyleOverrides;
  /**
   * Styling strategy for the component.
   * - "opinionated": Balanced defaults with spacing and neutral colors (default)
   * - "minimal": Bare minimum styling for a clean slate
   */
  stylingStrategy?: StylingStrategy;
  /**
   * Layout of the container view.
   */
  layout?: MarkdownLayoutStyle;
  /**
   * Style of the container view.
   */
  style?: MarkdownViewStyle;
  /**
   * Optional link press handler.
   * Return false to prevent the default openURL behavior.
   */
  onLinkPress?: LinkPressHandler;
  /**
   * Enables top-level block virtualization for very large markdown documents.
   * The document then renders in a native `List`, which scrolls and fills its
   * parent: use it when Markdown is the primary scroll container on screen.
   * - `true`: always virtualize when block threshold is met
   * - `"auto"`: virtualize only when threshold is met (recommended for large docs)
   * - `false`: disable virtualization (default)
   */
  virtualize?: boolean | "auto";
  /**
   * Minimum number of top-level blocks before virtualization is activated.
   * Helps avoid List overhead on small documents.
   */
  virtualizationMinBlocks?: number;
  /**
   * Optional List tuning for virtualization.
   */
  virtualization?: MarkdownVirtualizationOptions;
  /**
   * Optional configuration for the table renderer.
   */
  tableOptions?: TableOptions;
  /**
   * Draws a line that is followed by lines that start with `: ` as a
   * definition list: a bold term and indented definitions. Defaults to false,
   * because chat and log text can have such lines.
   */
  definitionLists?: boolean;
  /** The titles of GitHub alerts, for a language other than English. An unset kind keeps its English title. */
  alertTitles?: Partial<Record<AlertKind, string>>;
  imageOptions?: UrlSafetyOptions;
  /**
   * Enable built-in syntax highlighting for code blocks.
   * Pass `true` to use the built-in tokenizer, or a custom highlighter function.
   */
  highlightCode?: boolean | CodeHighlighter;
  /**
   * Localized text shown when parsing fails.
   * @default "Error parsing markdown"
   */
  errorText?: string;
};

export const Markdown: FC<MarkdownProps> = ({
  children,
  options,
  plugins,
  sourceAst,
  parseCache = true,
  astTransform,
  renderers = EMPTY_RENDERERS,
  theme: userTheme,
  styles: nodeStyles,
  stylingStrategy = "opinionated",
  layout,
  style,
  onParsingInProgress,
  onParseComplete,
  onLinkPress,
  onError,
  virtualize = false,
  virtualizationMinBlocks = 40,
  virtualization,
  tableOptions,
  definitionLists,
  alertTitles,
  imageOptions,
  highlightCode,
  errorText = "Error parsing markdown",
}) => {
  const stableParserOptions = useStableParserOptions(options);

  // Callback refs avoid re-parsing when callback identities change.
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onParseCompleteRef = useRef(onParseComplete);
  onParseCompleteRef.current = onParseComplete;
  const hasParseCompleteHandler = onParseComplete !== undefined;
  const hasCustomRenderers = renderers !== EMPTY_RENDERERS;

  const parseAstCacheRef = useRef<Map<string, ParseAstCacheEntry> | null>(null);
  const validatedSourceAstRef = useRef<MarkdownNode | null>(null);
  // The last AST from the parser. The next parse keeps its unchanged nodes, so
  // a block whose node stays does not render again when the text grows.
  const previousParsedAstRef = useRef<MarkdownNode | null>(null);
  const internalAstClonesRef = useRef<InternalAstCloneCache>(new WeakMap());
  const cacheStatsRef = useRef({ hits: 0, misses: 0, evictions: 0 });
  if (parseAstCacheRef.current === null) {
    parseAstCacheRef.current = new Map();
    cacheStatsRef.current = { hits: 0, misses: 0, evictions: 0 };
  }

  const parseResult = useMemo(() => {
    try {
      let safeSourceAst: MarkdownNode | undefined;
      if (
        sourceAst &&
        isInternalAst(sourceAst) &&
        !astTransform &&
        (!plugins || plugins.length === 0) &&
        !hasParseCompleteHandler
      ) {
        const internalAst =
          !hasCustomRenderers || stableParserOptions?.freezeAst === true
            ? sourceAst
            : cloneInternalAst(sourceAst, internalAstClonesRef.current);
        validatedSourceAstRef.current = null;
        return { ast: internalAst };
      }
      if (sourceAst) {
        const clonedSourceAst = cloneMarkdownNode(sourceAst);
        const previousSourceAst = validatedSourceAstRef.current;
        safeSourceAst = previousSourceAst
          ? reuseStableAstNodes(previousSourceAst, clonedSourceAst)
          : clonedSourceAst;
        validatedSourceAstRef.current = safeSourceAst;
      } else {
        validatedSourceAstRef.current = null;
      }
      const sortedPlugins = sortPluginsByPriority(plugins);
      const hasAstTransforms =
        Boolean(astTransform) ||
        sortedPlugins?.some((plugin) => plugin.afterParse) === true;
      const canUseRenderFastPath =
        !safeSourceAst &&
        !astTransform &&
        !hasParseCompleteHandler &&
        !hasAstTransforms &&
        (!plugins || plugins.length === 0) &&
        !hasCustomRenderers &&
        stableParserOptions?.freezeAst !== true;
      const canOmitRenderOffsets =
        canUseRenderFastPath &&
        stableParserOptions?.sourceOffsets === undefined;
      const markdownToParse = safeSourceAst
        ? children
        : applyBeforeParsePlugins(children, sortedPlugins, onErrorRef.current);
      const parserOptions = canOmitRenderOffsets
        ? { ...stableParserOptions, sourceOffsets: false }
        : stableParserOptions;
      let parsedAst = safeSourceAst
        ? safeSourceAst
        : parseCache
          ? getCachedParsedAst(
              markdownToParse,
              parserOptions,
              parseAstCacheRef.current!,
              cacheStatsRef.current,
              parserOptions?.freezeAst === true,
              !canUseRenderFastPath,
            )
          : parseWithNativeParser(markdownToParse, parserOptions);
      // With a transform, an afterParse plugin or a frozen AST, the result
      // below is a new copy, so there are no nodes to keep.
      if (!safeSourceAst && !hasAstTransforms && parserOptions?.freezeAst !== true) {
        const previousParsedAst = previousParsedAstRef.current;
        if (previousParsedAst) parsedAst = reuseStableAstNodes(previousParsedAst, parsedAst);
        // A render that React drops can still leave its AST here. That costs at
        // most some blocks that render again: reuse compares the content of
        // each node, so it never keeps a wrong one.
        previousParsedAstRef.current = parsedAst;
      } else {
        previousParsedAstRef.current = null;
      }
      parsedAst = applyAfterParsePlugins(
        parsedAst,
        sortedPlugins,
        onErrorRef.current,
        parserOptions?.freezeAst === true,
      );

      let ast = parsedAst;
      if (astTransform) {
        try {
          const nextAst = astTransform(
            materializeMarkdownNode(
              parsedAst,
              parserOptions?.freezeAst === true,
            ),
          );
          ast = materializeMarkdownNode(
            nextAst,
            parserOptions?.freezeAst === true,
          );
        } catch (error) {
          warnInDev(
            "[nitro-markdown] astTransform threw; falling back to parsed AST.",
            error,
          );
          safeOnError(onErrorRef.current, error, ERROR_PHASE.TRANSFORM);
          ast = parsedAst;
        }
      }

      return {
        ast:
          parserOptions?.freezeAst === true || hasAstTransforms
            ? materializeMarkdownNode(
                ast,
                parserOptions?.freezeAst === true,
              )
            : ast,
      };
    } catch (parseError) {
      safeOnError(onErrorRef.current, parseError, ERROR_PHASE.PARSE);
      return {
        ast: null,
      };
    }
  }, [
    children,
    stableParserOptions,
    sourceAst,
    parseCache,
    astTransform,
    plugins,
    hasCustomRenderers,
    hasParseCompleteHandler,
  ]);

  useEffect(() => {
    onParsingInProgress?.();
  }, [
    children,
    stableParserOptions,
    onParsingInProgress,
  ]);

  useEffect(() => {
    const handleParseComplete = onParseCompleteRef.current;
    if (!parseResult.ast || !handleParseComplete) return;

    const cacheStats: ParseCacheStats = parseCache
      ? {
          hits: cacheStatsRef.current.hits,
          misses: cacheStatsRef.current.misses,
          evictions: cacheStatsRef.current.evictions,
          size: parseAstCacheRef.current?.size ?? 0,
        }
      : {
          hits: 0,
          misses: 0,
          evictions: 0,
          size: 0,
        };

    handleParseComplete({
      raw: children,
      ast: parseResult.ast,
      text: readFlattenedText(parseResult.ast),
      ...(parseCache ? { cacheStats } : {}),
    });
  }, [children, hasParseCompleteHandler, parseResult.ast, parseCache]);

  const theme = useMemo(() => {
    const base =
      stylingStrategy === "minimal"
        ? minimalMarkdownTheme
        : defaultMarkdownTheme;
    return mergeThemes(base, userTheme);
  }, [userTheme, stylingStrategy]);

  const reportRenderError = useCallback(
    (error: unknown, phase: MarkdownErrorPhase) =>
      safeOnError(onErrorRef.current, error, phase),
    [],
  );
  const contextValue = useMemo<MarkdownContextValue>(
    () => ({
      renderers,
      theme,
      stylingStrategy,
      onError: reportRenderError,
      ...(nodeStyles ? { styles: nodeStyles } : {}),
      ...(onLinkPress ? { onLinkPress } : {}),
      ...(tableOptions ? { tableOptions } : {}),
      ...(definitionLists ? { definitionLists } : {}),
      ...(alertTitles ? { alertTitles } : {}),
      ...(imageOptions ? { imageOptions } : {}),
      ...(highlightCode === undefined ? {} : { highlightCode }),
    }),
    [
      renderers,
      theme,
      nodeStyles,
      stylingStrategy,
      onLinkPress,
      tableOptions,
      definitionLists,
      alertTitles,
      imageOptions,
      highlightCode,
      reportRenderError,
    ],
  );

  // Memoized so the virtualized List replaces its data only when the parse changes.
  const topLevelBlocks = useMemo<readonly MarkdownNode[]>(() => {
    const ast = parseResult.ast;
    if (!ast) return [];
    // The same grouping as the document renderer: a `<details>` is one row.
    return ast.type === "document" ? groupHtmlDetails(ast.children ?? []) : [ast];
  }, [parseResult.ast]);
  const footnoteNote = useMemo(
    () => (parseResult.ast?.type === "document" ? footnoteNoteRenderer(parseResult.ast) : null),
    [parseResult.ast],
  );
  const shouldVirtualizeBySetting =
    virtualize === true ||
    (virtualize === "auto" && topLevelBlocks.length >= virtualizationMinBlocks);
  const shouldVirtualize =
    parseResult.ast !== null && shouldVirtualizeBySetting;

  const containerLayout: MarkdownLayoutStyle = {
    width: "100%",
    flexShrink: 1,
    ...(shouldVirtualize ? { flex: 1 } : {}),
    ...layout,
  };

  if (!parseResult.ast) {
    const errorAttributes = {
      ...baseTextAttributes(theme),
      monospace: true,
      fontSize: theme.fontSizes.s,
      color: toColor("#f87171", 0),
    };
    return (
      <View layout={containerLayout} {...(style ? { style } : {})}>
        <MarkdownTextView runs={plainTextBlock(errorText, errorAttributes).runs} accessibilityText={errorText} />
      </View>
    );
  }

  return (
    <MarkdownContext.Provider value={contextValue}>
      <View layout={containerLayout} {...(style ? { style } : {})}>
        {shouldVirtualize ? (
          <VirtualizedBlocks
            blocks={topLevelBlocks}
            contextValue={contextValue}
            footnoteNote={footnoteNote}
            {...(virtualization ? { options: virtualization } : {})}
          />
        ) : (
          <NodeRenderer node={parseResult.ast} depth={0} inListItem={false} />
        )}
      </View>
    </MarkdownContext.Provider>
  );
};

type VirtualizedBlocksProps = {
  blocks: readonly MarkdownNode[];
  contextValue: MarkdownContextValue;
  /** Draws a footnote by label, for the note that opens under a pressed reference. */
  footnoteNote: ((label: string) => ReactNode) | null;
  options?: MarkdownVirtualizationOptions;
};

// Rows whose block node kept its identity (see reuseStableAstNodes) skip their update.
const isSameBlock = (
  previous: { data: MarkdownNode },
  next: { data: MarkdownNode },
): boolean => previous.data === next.data;

/** Top-level blocks in a native List; each row renders in its own React root. */
const VirtualizedBlocks: FC<VirtualizedBlocksProps> = ({ blocks, contextValue, footnoteNote, options }) => {
  // The effect that creates a source is the one that releases it, so a remount
  // (StrictMode, Fast Refresh) never reuses a released source.
  const [source, setSource] = useState<ListDataSource<BlockItems> | null>(null);
  useEffect(() => {
    const created = createListDataSource<BlockItems>({
      isContentEqualByType: { block: isSameBlock, end: isSameEnd },
    });
    setSource(created);
    return () => created.release();
  }, []);

  const followEnd = options?.followEnd ?? false;
  useEffect(() => {
    const rows = blocks.map((node, index) => ({ key: `${node.type}:${index}`, type: "block" as const, data: node }));
    source?.replaceData(followEnd ? [...rows, END_ROW] : rows);
  }, [blocks, source, followEnd]);

  // A row is a separate React root, so the context must be provided again inside it.
  const renderers = useMemo(
    () => ({
      block: ({ item }: { item: { data: MarkdownNode } }) => (
        <MarkdownContext.Provider value={contextValue}>
          <FootnoteNoteContext.Provider value={footnoteNote}>
            <NodeRenderer node={item.data} depth={0} inListItem={false} />
          </FootnoteNoteContext.Provider>
        </MarkdownContext.Provider>
      ),
      end: renderEndRow,
    }),
    [contextValue, footnoteNote],
  );

  if (!source) return null;
  return (
    <List
      dataSource={source}
      renderers={renderers}
      layout={{ flex: 1 }}
      {...(followEnd ? { anchorItem: END_ANCHOR } : {})}
      showsVerticalScrollIndicator={options?.showsVerticalScrollIndicator ?? false}
      {...(options?.estimatedItemSize === undefined ? {} : { estimatedItemSize: options.estimatedItemSize })}
      {...(options?.contentPadding ? { contentPadding: options.contentPadding } : {})}
    />
  );
};
