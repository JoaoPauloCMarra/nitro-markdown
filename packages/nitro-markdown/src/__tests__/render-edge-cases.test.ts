import { describe, expect, it, jest } from "bun:test";
import { createElement } from "react";
import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import type { MarkdownNode } from "../headless";
import { Markdown, type MarkdownProps } from "../markdown";
import { toColor } from "../render/text-runs";
import type { MarkdownTextRun } from "../specs/MarkdownTextView.nitro";
import { darkMarkdownTheme } from "../theme";
import "./setup";

const text = (content: string): MarkdownNode => ({ type: "text", content });
const paragraph = (...children: MarkdownNode[]): MarkdownNode => ({ type: "paragraph", children });
const image = (alt: string): MarkdownNode => ({ type: "image", href: `https://img.example/${alt}.png`, alt });
const item = (...children: MarkdownNode[]): MarkdownNode => ({ type: "list_item", children });

const render = async (blocks: MarkdownNode[], props?: Partial<MarkdownProps>): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  // Async: the image loader resolves inside `act`.
  await act(async () => {
    renderer = create(
      createElement(Markdown, { children: "", sourceAst: { type: "document", children: blocks }, ...props }),
    );
  });
  return renderer!;
};

const textViews = (renderer: ReactTestRenderer): ReactTestInstance[] =>
  renderer.root.findAll((node) => typeof node.type === "string" && Array.isArray(node.props.runs));
const runsOf = (view: ReactTestInstance): MarkdownTextRun[] => view.props.runs;
const allText = (renderer: ReactTestRenderer): string[] =>
  textViews(renderer).map((view) => runsOf(view).map((run) => run.text).join(""));
const views = (renderer: ReactTestRenderer, match: (layout: Record<string, unknown>) => boolean) =>
  renderer.root.findAll((node) => node.type === ("View" as never) && match(node.props.layout ?? {}));

describe("GitHub alerts", () => {
  const alert: MarkdownNode = {
    type: "blockquote",
    children: [paragraph(text("[!WARNING]"), { type: "soft_break" }, text("Careful."))],
  };

  it("shows a title in the color of the kind and hides the marker", async () => {
    const renderer = await render([alert]);
    expect(allText(renderer)).toEqual(["Warning", "Careful."]);
    const [title] = textViews(renderer);
    expect(runsOf(title!)[0]).toEqual(
      expect.objectContaining({ color: toColor("#9a6700", 0), fontWeight: 600, italic: false }),
    );
  });

  it("takes the accent from the theme", async () => {
    const renderer = await render([alert], { theme: darkMarkdownTheme });
    expect(runsOf(textViews(renderer)[0]!)[0]?.color).toBe(toColor("#d29922", 0));
  });

  it("keeps a plain quote as it is", async () => {
    const renderer = await render([{ type: "blockquote", children: [paragraph(text("A quote."))] }]);
    expect(allText(renderer)).toEqual(["A quote."]);
  });
});

describe("images", () => {
  it("draws an image at its own size, capped at the width of its parent", async () => {
    const renderer = await render([paragraph(image("photo"))]);
    const [native] = renderer.root.findAllByType("Image" as never);
    expect(native?.props.layout).toEqual(expect.objectContaining({ width: 1, maxWidth: "100%", aspectRatio: 1 }));
    expect(native?.props.gestureRecognizers).toBeUndefined();
  });

  it("makes an image inside a link open the link on a tap", async () => {
    const onLinkPress = jest.fn(() => false);
    const renderer = await render(
      [paragraph({ type: "link", href: "https://ci.example/run", children: [image("badge")] })],
      { onLinkPress },
    );
    const [native] = renderer.root.findAllByType("Image" as never);
    expect(native?.props.gestureRecognizers).toHaveLength(1);
    await act(async () => {
      native?.props.gestureRecognizers[0].onTap();
    });
    expect(onLinkPress).toHaveBeenCalledWith("https://ci.example/run");
  });

  it("puts images next to each other in one row that wraps", async () => {
    const renderer = await render([
      paragraph(text("Badges: "), image("a"), text(" "), image("b"), { type: "soft_break" }, image("c"), text(" done")),
    ]);
    const rows = views(renderer, (layout) => layout.flexWrap === "wrap");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.findAllByType("Image" as never)).toHaveLength(3);
    // The text before and after the images keeps its own text views.
    expect(allText(renderer)).toEqual(["Badges:", "done"]);
  });

  it("splits the text around one image without repeating or indenting it", async () => {
    const renderer = await render([paragraph(text("Before "), image("one"), text(" after."))]);
    expect(allText(renderer)).toEqual(["Before", "after."]);
    expect(renderer.root.findAllByType("Image" as never)).toHaveLength(1);
    expect(views(renderer, (layout) => layout.flexWrap === "wrap")).toHaveLength(0);
  });

  it("shows the alt text of an image in a table cell", async () => {
    const cell = (...children: MarkdownNode[]): MarkdownNode => ({ type: "table_cell", children });
    const renderer = await render([
      {
        type: "table",
        children: [{ type: "table_head", children: [{ type: "table_row", children: [cell(image("icon"))] }] }],
      },
    ]);
    expect(allText(renderer)).toEqual(["icon"]);
  });
});

describe("lists", () => {
  it("gives the paragraphs of a loose item space between them", async () => {
    const loose = await render([
      { type: "list", ordered: false, children: [item(paragraph(text("a")), paragraph(text("b")))] },
    ]);
    const tight = await render([{ type: "list", ordered: false, children: [item(text("a"))] }]);
    expect(views(loose, (layout) => layout.flex === 1 && typeof layout.gap === "number")).toHaveLength(1);
    expect(views(tight, (layout) => layout.flex === 1 && typeof layout.gap === "number")).toHaveLength(0);
  });

  it("stops indenting after five nested levels, so deep text keeps its width", async () => {
    const nest = (levels: number): MarkdownNode => ({
      type: "list",
      ordered: false,
      children: [item(text(`level ${levels}`), ...(levels > 1 ? [nest(levels - 1)] : []))],
    });
    const renderer = await render([nest(9)]);
    const margins = views(renderer, (layout) => typeof layout.marginLeft === "number").map(
      (view) => view.props.layout.marginLeft,
    );
    // Eight nested lists: five indent by the list margin, three start under the marker (22 + 8).
    expect(margins).toEqual([8, 8, 8, 8, 8, -30, -30, -30]);
    expect(allText(renderer).filter((value) => value.startsWith("level"))).toHaveLength(9);
  });

  it("sizes the marker column of an ordered list to its widest number", async () => {
    const list = (count: number, ordered: boolean): MarkdownNode => ({
      type: "list",
      ordered,
      start: 1,
      children: Array.from({ length: count }, (_, index) => item(text(`item ${index}`))),
    });
    const markers = (renderer: ReactTestRenderer) =>
      textViews(renderer).filter((view) => typeof view.props.layout?.minWidth === "number");
    const short = markers(await render([list(9, true)]));
    const long = markers(await render([list(10, true)]));
    const bullets = markers(await render([list(10, false)]));
    expect(short[0]?.props.layout.minWidth).toBe(22);
    expect(long[0]?.props.layout.minWidth).toBeGreaterThan(22);
    // Every marker of one list has the same width, and numbers end at its right edge.
    expect(new Set(long.map((view) => view.props.layout.minWidth)).size).toBe(1);
    expect(long[9]?.props.textAlign).toBe("right");
    expect(bullets[0]?.props.textAlign).toBe("center");
  });
});

describe("display math", () => {
  it("keeps space above a formula that follows a table", async () => {
    const renderer = await render([
      { type: "table", children: [] },
      { type: "math_block", content: "\\frac{a}{b}" },
    ]);
    const [formula] = textViews(renderer).filter((view) => runsOf(view).some((run) => run.math === "display"));
    expect(formula?.props.layout).toEqual(expect.objectContaining({ marginTop: 12, marginBottom: 16 }));
  });
});

describe("extensions", () => {
  it("renders the footnote section with a numbered, smaller note", async () => {
    const renderer = await render([
      paragraph(text("Fact"), { type: "footnote_reference", content: "a", start: 1 }),
      {
        type: "footnote_section",
        children: [{ type: "footnote_definition", start: 1, title: "a", children: [text("The source.")] }],
      },
    ]);
    expect(allText(renderer)).toEqual(["Fact1", "1.", "The source."]);
    const note = textViews(renderer)[2]!;
    expect(runsOf(note)[0]?.fontSize).toBe(14);
  });

  it("opens the note under the text on a press of its reference, and closes it on the next", async () => {
    const onLinkPress = jest.fn();
    const renderer = await render(
      [
        paragraph(text("Fact"), { type: "footnote_reference", content: "a", start: 1 }),
        paragraph(text("Next")),
        {
          type: "footnote_section",
          children: [{ type: "footnote_definition", start: 1, title: "a", children: [text("The source.")] }],
        },
      ],
      { onLinkPress },
    );
    const press = async () => {
      await act(async () => {
        textViews(renderer)[0]?.props.onLinkPress(0);
      });
    };
    await press();
    expect(onLinkPress).toHaveBeenCalledWith("#footnote-a");
    expect(allText(renderer)).toEqual(["Fact1", "1.", "The source.", "Next", "1.", "The source."]);
    await press();
    expect(allText(renderer)).toEqual(["Fact1", "Next", "1.", "The source."]);
  });

  it("does not open the note when onLinkPress returns false", async () => {
    const renderer = await render(
      [
        paragraph(text("Fact"), { type: "footnote_reference", content: "a", start: 1 }),
        {
          type: "footnote_section",
          children: [{ type: "footnote_definition", start: 1, title: "a", children: [text("The source.")] }],
        },
      ],
      { onLinkPress: () => false },
    );
    await act(async () => {
      textViews(renderer)[0]?.props.onLinkPress(0);
    });
    expect(allText(renderer)).toEqual(["Fact1", "1.", "The source."]);
  });

  it("takes alert titles in another language", async () => {
    const renderer = await render(
      [{ type: "blockquote", children: [paragraph(text("[!NOTE]"), { type: "soft_break" }, text("Corpo."))] }],
      { alertTitles: { note: "Nota" } },
    );
    expect(allText(renderer)).toEqual(["Nota", "Corpo."]);
  });

  it("indents a list inside a right-to-left item from the right", async () => {
    const renderer = await render([
      {
        type: "list",
        ordered: false,
        children: [item(text("عنصر"), { type: "list", ordered: false, children: [item(text("فرعي"))] })],
      },
    ]);
    expect(views(renderer, (layout) => layout.marginRight === 8)).toHaveLength(1);
    expect(views(renderer, (layout) => layout.marginLeft === 8)).toHaveLength(0);
  });

  it("renders a definition list with a bold term and indented definitions", async () => {
    const list = [paragraph(text("Term"), { type: "soft_break" }, text(": One"), { type: "line_break" }, text(": Two"))];
    // Off by default: chat text can have a line that starts with a colon.
    expect(allText(await render(list))).toEqual(["Term : One\n: Two"]);
    const renderer = await render(list, { definitionLists: true });
    expect(allText(renderer)).toEqual(["Term", "One", "Two"]);
    expect(runsOf(textViews(renderer)[0]!)[0]?.fontWeight).toBe(700);
    expect(views(renderer, (layout) => layout.marginLeft === 24)).toHaveLength(2);
  });

  it("hides the id of a heading", async () => {
    const renderer = await render([{ type: "heading", level: 2, children: [text("Install {#install}")] }]);
    expect(allText(renderer)).toEqual(["Install"]);
  });

  it("puts the marker of a right-to-left list item at the right", async () => {
    const renderer = await render([
      { type: "list", ordered: false, children: [item(text("عنصر")), item(text("item"))] },
    ]);
    const rows = views(renderer, (layout) => layout.alignItems === "flex-start");
    expect(rows.map((row) => row.props.layout.flexDirection)).toEqual(["row-reverse", "row"]);
  });
});

describe("virtualized documents", () => {
  it("gives the List one row for a details element that spans blocks", async () => {
    const { createListDataSource } = await import("nitro-ui-renderer");
    const created = createListDataSource as unknown as { mock: { results: { value: { replaceData: { mock: { calls: unknown[][] } } } }[] } };
    const before = created.mock.results.length;
    await render(
      [
        { type: "html_block", content: "<details>\n<summary>More</summary>\n" },
        paragraph(text("Hidden")),
        { type: "html_block", content: "</details>\n" },
        paragraph(text("After")),
      ],
      { virtualize: true },
    );
    const source = created.mock.results[before]?.value;
    const rows = source?.replaceData.mock.calls.at(-1)?.[0] as { data: MarkdownNode }[];
    expect(rows.map((row) => row.data.type)).toEqual(["details", "paragraph"]);
  });
});

describe("text direction", () => {
  it("starts right-to-left text at the right edge and keeps code at the left", async () => {
    const renderer = await render([
      paragraph(text("مرحبا بالعالم")),
      paragraph(text("Hello مرحبا")),
      { type: "code_block", content: "مرحبا = 1" },
    ]);
    expect(textViews(renderer).map((view) => view.props.textAlign)).toEqual(["right", "left", "left"]);
  });

  it("keeps an explicit alignment", async () => {
    const renderer = await render([paragraph(text("مرحبا"))], { styles: { paragraph: { textAlign: "center" } } });
    expect(textViews(renderer)[0]?.props.textAlign).toBe("center");
  });
});

describe("HTML", () => {
  it("renders nothing for a comment and breaks the line at <br>", async () => {
    const renderer = await render([
      { type: "html_block", content: "<!-- hidden -->\n" },
      paragraph(text("a"), { type: "html_inline", content: "<!-- note -->" }, text("b"), { type: "html_inline", content: "<br>" }, text("c")),
      { type: "html_block", content: "<div>shown</div>\n" },
    ]);
    expect(allText(renderer)).toEqual(["ab\nc", "shown"]);
  });

  it("draws an HTML block as the nodes it stands for", async () => {
    const renderer = await render([
      { type: "html_block", content: "<h3>Title</h3><ul><li>one</li><li>two</li></ul>" },
      { type: "html_block", content: "<table><tr><th>A</th></tr><tr><td>1</td></tr></table>" },
      { type: "html_block", content: "<p align=\"center\">Centered</p>" },
    ]);
    expect(allText(renderer)).toEqual(["Title", "•", "one", "•", "two", "A", "1", "Centered"]);
    expect(textViews(renderer)[7]?.props.textAlign).toBe("center");
  });

  it("shows the content of a details element after a tap on its summary", async () => {
    const renderer = await render([
      { type: "html_block", content: "<details>\n<summary>More</summary>\n" },
      paragraph(text("Hidden")),
      { type: "html_block", content: "</details>\n" },
    ]);
    expect(allText(renderer)).toEqual(["▸", "More"]);
    const summaryRow = renderer.root.findAll((node) => node.type === ("View" as never) && node.props.gestureRecognizers)[0];
    await act(async () => {
      summaryRow?.props.gestureRecognizers[0].onTap();
    });
    expect(allText(renderer)).toEqual(["▾", "More", "Hidden"]);
    await act(async () => {
      summaryRow?.props.gestureRecognizers[0].onTap();
    });
    expect(allText(renderer)).toEqual(["▸", "More"]);
  });
});
