import { StrictMode, createElement } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { createListDataSource } from "nitro-ui-renderer";
import { Markdown } from "../markdown";
import type { MarkdownNode } from "../headless";
import { ImageLoader as ImageLoaderClass } from "nitro-ui-renderer/hybrids";
import { mockParser } from "./setup";

const ImageLoader = ImageLoaderClass as unknown as jest.Mock;

const LONG_TEXT = "Paragraph text that repeats.\n\n".repeat(1_000);

describe("Markdown re-render stability", () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    mockParser.parse.mockClear();
    mockParser.parseWithOptions.mockClear();
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  const parseCalls = () =>
    mockParser.parse.mock.calls.length + mockParser.parseWithOptions.mock.calls.length;

  it("does not re-parse when inline onParseComplete and renderers change identity", () => {
    const completions: string[] = [];
    const renderTree = () =>
      createElement(Markdown, {
        onParseComplete: (result) => completions.push(result.raw),
        renderers: { heading: ({ children }) => children },
        children: LONG_TEXT,
      });

    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(renderTree());
    });
    act(() => {
      renderer!.update(renderTree());
    });
    act(() => {
      renderer!.update(renderTree());
    });

    expect(parseCalls()).toBe(1);
    expect(completions).toHaveLength(1);
  });

  it("calls the latest onParseComplete when the text changes", () => {
    const first = jest.fn();
    const second = jest.fn();
    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(
        createElement(Markdown, { onParseComplete: first, children: "one" }),
      );
    });
    act(() => {
      renderer!.update(
        createElement(Markdown, { onParseComplete: second, children: "one" }),
      );
    });
    act(() => {
      renderer!.update(
        createElement(Markdown, { onParseComplete: second, children: "two" }),
      );
    });

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenLastCalledWith(
      expect.objectContaining({ raw: "two" }),
    );
  });

  it("keys virtualized blocks by type and index so growing blocks keep their key", () => {
    const makeAst = (end: number): MarkdownNode => ({
      type: "document",
      beg: 0,
      end,
      children: [
        { type: "paragraph", beg: 0, end: 10, children: [{ type: "text", content: "a" }] },
        { type: "paragraph", beg: 12, end, children: [{ type: "text", content: "b" }] },
      ],
    });
    const render = (end: number, text: string) =>
      createElement(Markdown, { virtualize: true, sourceAst: makeAst(end), children: text });

    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(render(20, "a\n\nb"));
    });
    const source = renderer!.root.findByType("List" as never).props.dataSource as {
      replaceData: jest.Mock;
    };
    act(() => {
      renderer!.update(render(25, "a\n\nbbbbbb"));
    });

    const keysOf = (call: unknown[]) => (call[0] as { key: string }[]).map((item) => item.key);
    expect(source.replaceData.mock.calls.map(keysOf)).toEqual([
      ["paragraph:0", "paragraph:1"],
      ["paragraph:0", "paragraph:1"],
    ]);
  });

  it("does not replace List data when a re-render keeps the same non-document root", () => {
    const sourceAst: MarkdownNode = {
      type: "paragraph",
      children: [{ type: "text", content: "a" }],
    };
    const render = (onLinkPress: () => void) =>
      createElement(Markdown, { virtualize: true, sourceAst, onLinkPress, children: "a" });

    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(render(() => {}));
    });
    act(() => {
      renderer!.update(render(() => {}));
    });

    const source = renderer!.root.findByType("List" as never).props.dataSource as {
      replaceData: jest.Mock;
    };
    expect(source.replaceData).toHaveBeenCalledTimes(1);
  });

  it("never feeds a released List data source after a StrictMode remount", () => {
    const sources: { released: boolean; replaceData: jest.Mock }[] = [];
    (createListDataSource as unknown as jest.Mock).mockImplementation(() => {
      const source = {
        released: false,
        replaceData: jest.fn(() => {
          if (source.released) throw new Error("ListDataSource has been released.");
        }),
        release: jest.fn(() => {
          source.released = true;
        }),
      };
      sources.push(source);
      return source;
    });
    const sourceAst: MarkdownNode = {
      type: "document",
      children: [{ type: "paragraph", children: [{ type: "text", content: "a" }] }],
    };

    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(
        createElement(StrictMode, null, createElement(Markdown, { virtualize: true, sourceAst, children: "a" })),
      );
    });

    const live = renderer!.root.findByType("List" as never).props.dataSource as (typeof sources)[number];
    expect(live.released).toBe(false);
    expect(live.replaceData).toHaveBeenCalled();
    act(() => renderer!.unmount());
    expect(sources.every((source) => source.released)).toBe(true);
  });

  it("enforces an empty image host allowlist on initial and updated renders", async () => {
    const url = "https://assets.example.com/fixture.png";
    const sourceAst: MarkdownNode = {
      type: "document",
      children: [{ type: "image", href: url, alt: "Fixture" }],
    };
    const render = (allowedHosts?: string[]) =>
      createElement(Markdown, {
        sourceAst,
        children: "",
        ...(allowedHosts ? { imageOptions: { allowedHosts } } : {}),
      });
    ImageLoader.mockClear();

    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(render([]));
    });

    try {
      expect(ImageLoader).not.toHaveBeenCalled();
      expect(renderer!.root.findAllByType("Image" as never)).toHaveLength(0);

      await act(async () => {
        renderer!.update(render());
      });
      expect(ImageLoader).toHaveBeenCalledTimes(1);
      expect(renderer!.root.findAllByType("Image" as never)).toHaveLength(1);

      await act(async () => {
        renderer!.update(render([]));
      });
      expect(ImageLoader).toHaveBeenCalledTimes(1);
      expect(renderer!.root.findAllByType("Image" as never)).toHaveLength(0);
    } finally {
      act(() => renderer!.unmount());
    }
  });

  it.each([
    ["with custom renderers", true],
    ["on the default path", false],
  ])("renders only the new block when the text grows, %s", (_name, custom) => {
    const rendered: string[] = [];
    // A paragraph renderer sees each paragraph that renders. It keeps its
    // identity, as renderers in real code do.
    const renderers = {
      paragraph: ({ node }: { node: MarkdownNode }) => {
        rendered.push(node.children?.[0]?.content ?? "");
        return undefined;
      },
    };
    const render = (children: string) =>
      createElement(Markdown, { children, ...(custom ? { renderers } : {}) });

    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(render("First.\n\nSecond."));
    });
    const textViews = () => renderer!.root.findAllByType("NitroMarkdownText" as never);
    const firstRuns = textViews()[0]!.props.runs as unknown;
    rendered.length = 0;
    act(() => {
      renderer!.update(render("First.\n\nSecond.\n\nThird."));
    });

    try {
      expect(textViews()).toHaveLength(3);
      // The first paragraph kept its node, so it kept its runs and did not render again.
      expect(textViews()[0]!.props.runs).toBe(firstRuns);
      if (custom) expect(rendered).toEqual(["Third."]);
    } finally {
      act(() => renderer!.unmount());
    }
  });

  it.each([
    ["with custom renderers", true],
    ["on the default path", false],
  ])("shows an edit in the middle of the text and keeps the other blocks, %s", (_name, custom) => {
    const renderers = { paragraph: () => undefined };
    const render = (children: string) =>
      createElement(Markdown, { children, ...(custom ? { renderers } : {}) });

    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(render("First.\n\nSecond.\n\nThird."));
    });
    const textViews = () => renderer!.root.findAllByType("NitroMarkdownText" as never);
    const runsOf = () => textViews().map((view) => view.props.runs as { text: string }[]);
    const before = runsOf();
    // The edit keeps the length, so the blocks after it keep their offsets too.
    act(() => {
      renderer!.update(render("First.\n\nEdited.\n\nThird."));
    });

    try {
      const after = runsOf();
      expect(after.map((runs) => runs.map((run) => run.text).join(""))).toEqual(["First.", "Edited.", "Third."]);
      expect(after[0]).toBe(before[0]);
      expect(after[2]).toBe(before[2]);
    } finally {
      act(() => renderer!.unmount());
    }
  });

  it.each([
    ["with custom renderers", true],
    ["on the default path", false],
  ])("shows a block inserted in the middle and keeps the blocks before it, %s", (_name, custom) => {
    const renderers = { paragraph: () => undefined };
    const render = (children: string) =>
      createElement(Markdown, { children, ...(custom ? { renderers } : {}) });

    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(render("First.\n\nThird."));
    });
    const textViews = () => renderer!.root.findAllByType("NitroMarkdownText" as never);
    const runsOf = () => textViews().map((view) => view.props.runs as { text: string }[]);
    const before = runsOf();
    // Blocks match by position, so the blocks after the insert are compared
    // with other blocks. They must still show their own text.
    act(() => {
      renderer!.update(render("First.\n\nSecond.\n\nThird."));
    });

    try {
      const after = runsOf();
      expect(after.map((runs) => runs.map((run) => run.text).join(""))).toEqual(["First.", "Second.", "Third."]);
      expect(after[0]).toBe(before[0]);
    } finally {
      act(() => renderer!.unmount());
    }
  });

  const renderTexts = (renderer: ReactTestRenderer) =>
    renderer.root
      .findAllByType("NitroMarkdownText" as never)
      .map((view) => view.props.runs as { text: string }[]);
  const joined = (runs: { text: string }[][]) => runs.map((parts) => parts.map((run) => run.text).join(""));

  it("keeps the node of each unchanged block when the text grows, on the default path", () => {
    const asts: MarkdownNode[] = [];
    const render = (children: string) =>
      createElement(Markdown, { children, onParseComplete: (result) => asts.push(result.ast) });

    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(render("First.\n\nSecond."));
    });
    act(() => {
      renderer!.update(render("First.\n\nSecond.\n\nThird."));
    });

    try {
      const [before, after] = asts;
      expect(after?.children).toHaveLength(3);
      expect(after?.children?.[0]).toBe(before?.children?.[0]);
      expect(after?.children?.[1]).toBe(before?.children?.[1]);
    } finally {
      act(() => renderer!.unmount());
    }
  });

  it("keeps the other blocks when the last block is deleted", () => {
    const render = (children: string) => createElement(Markdown, { children });

    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(render("First.\n\nSecond.\n\nThird."));
    });
    const before = renderTexts(renderer!);
    act(() => {
      renderer!.update(render("First.\n\nSecond."));
    });

    try {
      const after = renderTexts(renderer!);
      expect(joined(after)).toEqual(["First.", "Second."]);
      expect(after[0]).toBe(before[0]);
      expect(after[1]).toBe(before[1]);
    } finally {
      act(() => renderer!.unmount());
    }
  });

  it("renders the blocks after an edit again when the edit moves their source offsets", () => {
    const render = (children: string) => createElement(Markdown, { children, options: { sourceOffsets: true } });

    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(render("First.\n\nSecond.\n\nThird."));
    });
    const before = renderTexts(renderer!);
    act(() => {
      renderer!.update(render("First.\n\nSecond, longer.\n\nThird."));
    });

    try {
      const after = renderTexts(renderer!);
      expect(joined(after)).toEqual(["First.", "Second, longer.", "Third."]);
      expect(after[0]).toBe(before[0]);
      // The last block has new offsets, so its node is new and it renders again.
      expect(after[2]).not.toBe(before[2]);
    } finally {
      act(() => renderer!.unmount());
    }
  });

  it.each([
    ["a frozen AST", { options: { freezeAst: true } }],
    ["astTransform", { astTransform: (ast: MarkdownNode) => ast }],
  ])("shows every block when the text grows, with %s", (_name, props) => {
    const asts: MarkdownNode[] = [];
    const render = (children: string) =>
      createElement(Markdown, { children, onParseComplete: (result) => asts.push(result.ast), ...props });

    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(render("First.\n\nSecond."));
    });
    act(() => {
      renderer!.update(render("First.\n\nSecond.\n\nThird."));
    });

    try {
      expect(joined(renderTexts(renderer!))).toEqual(["First.", "Second.", "Third."]);
      // These paths copy the AST, so no node of the last parse is kept.
      const [before, after] = asts;
      expect(after?.children?.[0]).not.toBe(before?.children?.[0]);
      if ("options" in props) expect(Object.isFrozen(after?.children?.[0])).toBe(true);
    } finally {
      act(() => renderer!.unmount());
    }
  });

  it("runs afterParse plugins on every block when the text grows", () => {
    const seen: string[] = [];
    // The plugin writes the block count into the title of each block. Every
    // block must show the new count after the text grows.
    const plugins = [
      {
        name: "count",
        afterParse: (ast: MarkdownNode) => ({
          ...ast,
          children: ast.children?.map((child) => ({ ...child, title: String(ast.children?.length) })),
        }),
      },
    ];
    const renderers = {
      paragraph: ({ node }: { node: MarkdownNode }) => {
        seen.push(`${node.children?.[0]?.content ?? ""} ${node.title}`);
        return undefined;
      },
    };
    const render = (children: string) => createElement(Markdown, { children, plugins, renderers });

    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(render("First.\n\nSecond."));
    });
    seen.length = 0;
    act(() => {
      renderer!.update(render("First.\n\nSecond.\n\nThird."));
    });

    try {
      expect(seen).toEqual(["First. 3", "Second. 3", "Third. 3"]);
    } finally {
      act(() => renderer!.unmount());
    }
  });
});

