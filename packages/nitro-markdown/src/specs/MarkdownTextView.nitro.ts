import { Android, iOS } from "nitro-core";
import type { View } from "nitro-ui-renderer/hybrids";

export * from "#nitro/MarkdownTextView";

/**
 * How a run draws. `inline` and `display` draw `text` as a TeX formula in that
 * TeX style; TeX that does not parse shows as its source.
 */
export type MarkdownMathMode = "none" | "inline" | "display";

/** Where a run sits on its line. Raised and lowered text keeps the line height. */
export type MarkdownBaseline = "normal" | "superscript" | "subscript";

/** One styled piece of a paragraph. Runs draw in order as one text block. */
export interface MarkdownTextRun {
  /** The text, or the TeX source of a math run. */
  text: string;
  math: MarkdownMathMode;
  baseline: MarkdownBaseline;
  /** 0xRRGGBBAA. */
  color: number;
  fontSize: number;
  /** 100 to 900. */
  fontWeight: number;
  italic: boolean;
  monospace: boolean;
  /** A font family name. Empty uses the system font. */
  fontFamily: string;
  strikethrough: boolean;
  underline: boolean;
  /** 0xRRGGBBAA, or 0 for none. */
  background: number;
  /** Index into the link table of the paragraph, or -1. */
  link: number;
}

export type MarkdownTextAlign = "left" | "center" | "right";

@iOS({ language: "swift", implementation: { className: "HybridMarkdownTextView" } })
@Android({ language: "kotlin", implementation: { className: "HybridMarkdownTextView" } })
export declare class MarkdownTextView extends View {
  public constructor();
  runs: MarkdownTextRun[];
  /** Line height in points. 0 uses the font's natural line height. */
  lineHeight: number;
  textAlign: MarkdownTextAlign;
  /** Lets the user select and copy the text. */
  selectable: boolean;
  /** Text read by screen readers. Empty reads the runs. */
  accessibilityText: string;
  onLinkPress?: (index: number) => void;
}
