import { registerView, viewPropsSetters, type SharedViewProps } from "nitro-ui-renderer";
import {
  MarkdownTextView as MarkdownTextViewHybrid,
  type MarkdownTextAlign,
  type MarkdownTextRun,
} from "../specs/MarkdownTextView.nitro";
import { sameRuns } from "./text-runs";

export type MarkdownTextViewProps = Omit<SharedViewProps, "children"> & {
  runs: MarkdownTextRun[];
  /** Line height in points; 0 uses the font's line height. */
  lineHeight?: number;
  textAlign?: MarkdownTextAlign;
  /** Lets the user select and copy the text. */
  selectable?: boolean;
  /** Screen reader text; empty reads the runs. */
  accessibilityText?: string;
  /** Receives the index of the pressed run's link. */
  onLinkPress?: (index: number) => void;
};

declare module "nitro-ui-renderer" {
  interface ViewDefinitionMap {
    NitroMarkdownText: { view: MarkdownTextViewHybrid; props: MarkdownTextViewProps };
  }
}

const lastRuns = new WeakMap<MarkdownTextViewHybrid, MarkdownTextRun[]>();

/** One native text view that draws styled runs: the text of a paragraph, heading or cell. */
export const MarkdownTextView = registerView(
  "NitroMarkdownText",
  () => new MarkdownTextViewHybrid(),
  {
    ...viewPropsSetters,
    runs(view, value) {
      // A re-render of the same content builds equal runs again. Setting them
      // makes the native view lay out and draw its text again.
      const previous = lastRuns.get(view);
      if (previous && sameRuns(previous, value)) return;
      lastRuns.set(view, value);
      view.runs = value;
    },
    lineHeight(view, value) {
      view.lineHeight = value ?? 0;
    },
    textAlign(view, value) {
      view.textAlign = value ?? "left";
    },
    selectable(view, value) {
      view.selectable = value ?? false;
    },
    accessibilityText(view, value) {
      view.accessibilityText = value ?? "";
    },
    onLinkPress(view, value) {
      view.onLinkPress = value;
    },
  },
);
