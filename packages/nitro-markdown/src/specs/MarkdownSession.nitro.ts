import { Android, iOS, type HybridObject } from "nitro-core";
import type { ParserOptions } from "../Markdown.nitro";

export * from "#nitro/MarkdownSession";

export type MarkdownSessionListener = (from: number, to: number) => void;

/**
 * What to do with a block at the end of a stream that has not finished
 * arriving. `"progressive"` shows what can render; `"hidden"` waits for the
 * whole block.
 */
export type StreamBlockMode = "progressive" | "hidden";

export interface StreamViewRequest {
  /** Tables. Default `"progressive"`. */
  tables?: StreamBlockMode;
  /** Fenced code blocks. Default `"progressive"`. */
  codeBlocks?: StreamBlockMode;
  /** A line that is only an image or a link. Default `"progressive"`. */
  media?: StreamBlockMode;
  /**
   * Close or hold back inline syntax that is still being typed at the end
   * (`**bold`, `` `code ``, `[label](https://…`). Has no effect when
   * `ParserOptions.html` is true. Default `true`.
   */
  repair?: boolean;
}

@iOS({
  language: "c++",
  implementation: {
    className: "HybridMarkdownSession",
    include: '"HybridMarkdownSession.hpp"',
  },
})
@Android({
  language: "c++",
  implementation: {
    className: "HybridMarkdownSession",
    include: '"HybridMarkdownSession.hpp"',
  },
})
export declare class MarkdownSession extends HybridObject {
  public constructor();
  append(chunk: string): number;
  clear(): void;
  getAllText(): string;
  getLength(): number;
  /**
   * Reads [from, to) in JavaScript UTF-16 code units. An index inside a
   * surrogate pair throws an `invalid_range` error instead of rounding.
   */
  getTextRange(from: number, to: number): string;

  /**
   * Parses the current native buffer without copying the full document
   * through JavaScript. This is used by the streaming renderer.
   */
  parse(): string;
  /** Parses the current native buffer with parser options. */
  parseWithOptions(options: ParserOptions): string;
  /**
   * Parses the buffer as it should show while it is still streaming: the
   * finished blocks as written, then the last block without the parts that
   * have not finished arriving and with its open inline syntax repaired.
   * Returns the JSON string
   * `{"modified":boolean,"plainTail":boolean,"openCodeFence":boolean,"document":MarkdownNode}`.
   * When `modified` is false, `document` is what `parseWithOptions` returns.
   */
  parseStreamView(options: ParserOptions, request: StreamViewRequest): string;

  highlightPosition: number;

  /**
   * Registers a range listener. Calls reach JavaScript asynchronously, after
   * the mutating call returns. Returns a function that removes the listener.
   */
  addListener(listener: MarkdownSessionListener): () => void;

  /**
   * Replaces the entire buffer with new text and notifies listeners with (0, newLength).
   */
  reset(text: string): void;
  /**
   * Replaces the text in [from, to) JavaScript UTF-16 code units with the
   * given text. An index inside a surrogate pair throws an `invalid_range`
   * error instead of rounding.
   * Returns the new total buffer length.
   */
  replace(from: number, to: number, text: string): number;
}
