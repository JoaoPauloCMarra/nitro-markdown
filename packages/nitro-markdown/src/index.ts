export {
  MarkdownParserModule,
  parseMarkdown,
  parseMarkdownWithOptions,
  parseMarkdownSession,
  extractPlainText,
  extractPlainTextWithOptions,
  getTextContent,
  getFlattenedText,
  stripSourceOffsets,
  MarkdownError,
  MAX_PARSE_INPUT_LENGTH,
} from "./headless";
export type {
  MarkdownNode,
  MarkdownNodeWithSourceOffsets,
  MarkdownNodeWithoutSourceOffsets,
  MarkdownNodeType,
  HeadingLevel,
  TableCellAlign,
  ParserOptions,
  MarkdownParser,
  MarkdownErrorCode,
  MarkdownErrorSource,
} from "./headless";

export { Markdown } from "./markdown";
export type {
  MarkdownProps,
  AstTransform,
  MarkdownPlugin,
  MarkdownErrorPhase,
  MarkdownParseCompleteResult,
  MarkdownVirtualizationOptions,
  ParseCacheStats,
} from "./markdown";
export { MarkdownStream, useMarkdownStreamState } from "./markdown-stream";
export type {
  MarkdownStreamProps,
  MarkdownStreamRenderProps,
  MarkdownStreamState,
  MarkdownStreamSourceAstDisabledReason,
  MarkdownStreamSourceAstStatus,
  UseMarkdownStreamStateOptions,
} from "./markdown-stream";

export { useMarkdownContext, MarkdownContext } from "./MarkdownContext";
export type {
  CustomRenderer,
  CustomRenderers,
  CustomRendererProps,
  NodeRendererProps,
  BaseCustomRendererProps,
  EnhancedRendererProps,
  HeadingRendererProps,
  LinkRendererProps,
  ImageRendererProps,
  CodeBlockRendererProps,
  InlineCodeRendererProps,
  ListRendererProps,
  TaskListItemRendererProps,
  MathRendererProps,
  LinkPressHandler,
  MarkdownContextValue,
  CustomRendererPropsByNode,
  MarkdownRenderers,
  TableOptions,
} from "./MarkdownContext";

export {
  defaultMarkdownTheme,
  darkMarkdownTheme,
  minimalMarkdownTheme,
  mergeThemes,
} from "./theme";
export type {
  MarkdownTheme,
  PartialMarkdownTheme,
  NodeStyleOverrides,
  StylingStrategy,
  MarkdownFontWeight,
  MarkdownTextStyle,
  MarkdownNodeStyle,
  MarkdownLayoutStyle,
  MarkdownViewStyle,
} from "./theme";

export {
  Blockquote,
  Details,
  CodeBlock,
  HorizontalRule,
  Image,
  ListItem,
  TaskListItem,
  TextBlockView,
  pressLink,
} from "./renderers/blocks";
export { TableRenderer } from "./renderers/table/index";
export { NodeRenderer, useTextAttributes } from "./node-renderer";
export { MarkdownTextView } from "./render/MarkdownTextView";
export type { MarkdownTextViewProps } from "./render/MarkdownTextView";
export {
  applyTextStyle,
  baseTextAttributes,
  flattenInline,
  displayMathBlock,
  plainTextBlock,
} from "./render/text-runs";
export { FOOTNOTE_HREF_PREFIX } from "./render/text-runs";
export type { TextAttributes, TextBlock } from "./render/text-runs";
export type { MarkdownBaseline, MarkdownTextAlign, MarkdownTextRun } from "./specs/MarkdownTextView.nitro";
export { DEFAULT_EMOJI_SHORTCODES, emojiShortcodes } from "./plugins/emoji-shortcodes";
export { htmlToAst } from "./utils/html-to-ast";
export type { AlertKind } from "./render/block-model";

export { createMarkdownSession } from "./MarkdownSession";
export type { MarkdownSession } from "./MarkdownSession";
export type {
  StreamBlockMode,
  StreamViewRequest,
} from "./specs/MarkdownSession.nitro";
export { useMarkdownSession, useStream } from "./use-markdown-stream";
export type { MarkdownSessionController } from "./use-markdown-stream";

export type {
  HighlightedToken,
  TokenType,
  CodeHighlighter,
} from "./utils/code-highlight";
export {
  defaultHighlighter,
  SUPPORTED_HIGHLIGHT_LANGUAGES,
} from "./utils/code-highlight";
export type { UrlSafetyOptions } from "./utils/link-security";
