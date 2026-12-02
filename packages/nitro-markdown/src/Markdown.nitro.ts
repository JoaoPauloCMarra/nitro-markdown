import { Android, iOS, type HybridObject } from "nitro-core";

export * from "#nitro/MarkdownParser";

export interface ParserOptions {
  gfm?: boolean;
  math?: boolean;
  html?: boolean;
  /**
   * Also read `\( … \)` as inline math and `\[ … \]` as display math, as
   * OpenAI models write them. Needs `math`. Defaults to false, because
   * converted HTML often holds `\[` and `\]` as escaped brackets.
   */
  latexDelimiters?: boolean;
  /**
   * Footnotes: `[^1]` in the text and `[^1]: note` on a line of its own. The
   * notes that the text refers to come at the end, in a `footnote_section`.
   * Defaults to false.
   */
  footnotes?: boolean;
  /** `==text==` is a `highlight` node. Defaults to false. */
  highlight?: boolean;
  /** `++text++` is an `insert` node. Defaults to false. */
  insert?: boolean;
  /** `^text^` is a `superscript` node. Defaults to false. */
  superscript?: boolean;
  /**
   * `~text~` is a `subscript` node. Defaults to false, because GFM reads one
   * tilde as strikethrough. `~~text~~` stays strikethrough.
   */
  subscript?: boolean;
  /**
   * Include `beg`/`end` source ranges in the returned AST.
   * Defaults to true for the public parser API. Set false when the caller
   * does not map nodes back to the source text; native parsing then skips the
   * UTF-16 offset map and omits those fields.
   */
  sourceOffsets?: boolean;
  /**
   * Maximum accepted input length in UTF-8 bytes.
   * Defaults to a hard cap of 10,485,760 bytes. Values above the hard
   * cap are clamped to it. Oversized inputs fail with a typed error instead
   * of being parsed.
   */
  maxInputLength?: number;
  /**
   * Freeze parsed AST nodes and child arrays before returning them.
   * Defaults to false for compatibility with the historical mutable AST.
   */
  freezeAst?: boolean;
}

@iOS({
  language: "c++",
  implementation: {
    className: "HybridMarkdownParser",
    include: '"HybridMarkdownParser.hpp"',
  },
})
@Android({
  language: "c++",
  implementation: {
    className: "HybridMarkdownParser",
    include: '"HybridMarkdownParser.hpp"',
  },
})
export declare class MarkdownParser extends HybridObject {
  public constructor();
  parse(text: string): string;
  parseWithOptions(text: string, options: ParserOptions): string;
  extractPlainText(text: string): string;
  extractPlainTextWithOptions(text: string, options: ParserOptions): string;
}
