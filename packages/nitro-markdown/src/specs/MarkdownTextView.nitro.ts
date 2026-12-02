import { Android, iOS } from "nitro-core";
import type { View } from "nitro-ui-renderer/hybrids";

export * from "#nitro/MarkdownTextView";

/** One styled piece of a paragraph. Runs draw in order as one text block. */
export interface MarkdownTextRun {
  text: string;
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
  /** Text read by screen readers. Empty reads the runs. */
  accessibilityText: string;
  onLinkPress?: (index: number) => void;
}
