import "./setup";
import { describe, expect, it } from "bun:test";
import type { MarkdownNode } from "../headless";
import { groupHtmlDetails } from "../utils/html-details";
import { decodeHtmlEntities, htmlToAst, parseHtmlTag } from "../utils/html-to-ast";

const text = (content: string): MarkdownNode => ({ type: "text", content });
const paragraph = (...children: MarkdownNode[]): MarkdownNode => ({ type: "paragraph", children });
const html = (content: string): MarkdownNode => ({ type: "html_block", content });

describe("parseHtmlTag", () => {
  it("reads the name, the kind and the attributes", () => {
    expect(parseHtmlTag('<A HREF="https://a.b/?x=1&amp;y=2" title=\'t > u\' data-x=1 hidden>')).toEqual({
      name: "a",
      closing: false,
      selfClosing: false,
      attributes: { href: "https://a.b/?x=1&y=2", title: "t > u", "data-x": "1", hidden: "" },
    });
    expect(parseHtmlTag("</sub >")).toEqual(expect.objectContaining({ name: "sub", closing: true }));
    expect(parseHtmlTag("<br/>")).toEqual(expect.objectContaining({ name: "br", selfClosing: true }));
  });

  it("is null for text that is not a tag", () => {
    for (const source of ["<!-- c -->", "<?php ?>", "< b>", "<1>", "plain", "<b"]) {
      expect(parseHtmlTag(source)).toBeNull();
    }
  });
});

describe("decodeHtmlEntities", () => {
  it("decodes the entities of HTML syntax and numbers, and keeps others", () => {
    expect(decodeHtmlEntities("&lt;a&gt; &amp; &quot;q&quot; &#169; &#x1F600; &#0; &copy; &")).toBe(
      '<a> & "q" © 😀 � &copy; &',
    );
  });
});

describe("htmlToAst", () => {
  it("turns block tags into the Markdown nodes they stand for", () => {
    expect(
      htmlToAst(
        '<h2>Title</h2>\n<p>One <b>bold</b> and <a href="https://a.b">link</a>.<br>Next <code>x &lt; y</code></p>\n<hr>\n<blockquote><p>Quote</p></blockquote>',
      ),
    ).toEqual([
      { type: "heading", level: 2, children: [text("Title")] },
      paragraph(
        text("One "),
        { type: "bold", children: [text("bold")] },
        text(" and "),
        { type: "link", href: "https://a.b", children: [text("link")] },
        text("."),
        { type: "line_break" },
        text("Next "),
        { type: "code_inline", content: "x < y" },
      ),
      { type: "horizontal_rule" },
      { type: "blockquote", children: [paragraph(text("Quote"))] },
    ]);
  });

  it("reads lists, with tight items and implied end tags", () => {
    expect(htmlToAst("<ol start=3><li>one<li>two <i>b</i><ul><li>deep</li></ul></ol>")).toEqual([
      {
        type: "list",
        ordered: true,
        start: 3,
        children: [
          { type: "list_item", children: [text("one")] },
          {
            type: "list_item",
            children: [
              paragraph(text("two "), { type: "italic", children: [text("b")] }),
              { type: "list", ordered: false, children: [{ type: "list_item", children: [text("deep")] }] },
            ],
          },
        ],
      },
    ]);
  });

  it("reads a table with a head row and cell alignment", () => {
    const [table] = htmlToAst(
      '<table><tr><th>A</th><th align="right">B</th></tr><tr><td>1</td><td>2</td></tr></table>',
    );
    expect(table).toEqual({
      type: "table",
      children: [
        {
          type: "table_head",
          children: [
            {
              type: "table_row",
              children: [
                { type: "table_cell", isHeader: true, children: [text("A")] },
                { type: "table_cell", isHeader: true, align: "right", children: [text("B")] },
              ],
            },
          ],
        },
        {
          type: "table_body",
          children: [
            {
              type: "table_row",
              children: [
                { type: "table_cell", isHeader: false, children: [text("1")] },
                { type: "table_cell", isHeader: false, children: [text("2")] },
              ],
            },
          ],
        },
      ],
    });
  });

  it("reads code blocks, images and alignment", () => {
    expect(
      htmlToAst(
        '<pre><code class="language-ts">\nconst a = 1 &lt; 2;\n</code></pre><p align="center"><img src="a.png" alt="Logo" width="80"></p>',
      ),
    ).toEqual([
      { type: "code_block", content: "const a = 1 < 2;\n", language: "ts" },
      { ...paragraph({ type: "image", href: "a.png", alt: "Logo" }), align: "center" },
    ]);
  });

  it("reads details with a summary, and the open attribute", () => {
    expect(htmlToAst("<details open><summary>More <b>info</b></summary><p>Body</p></details>")).toEqual([
      {
        type: "details",
        checked: true,
        children: [
          { type: "details_summary", children: [text("More "), { type: "bold", children: [text("info")] }] },
          paragraph(text("Body")),
        ],
      },
    ]);
  });

  it("shows the text of unknown tags and leaves out comments, scripts and styles", () => {
    expect(
      htmlToAst('<div><span class="x">kept</span> <font color=red>too</font><!-- no --><script>alert(1)</script><style>p{}</style></div>'),
    ).toEqual([paragraph(text("kept too"))]);
    expect(htmlToAst("<!-- only a comment -->")).toEqual([]);
  });

  it("never fails on broken HTML", () => {
    for (const source of ["<p>open", "</p>close", "<b><i>x</b></i>", "a < b <", '<a href="x>y', "<<<>>>", "<table><td>x", ""]) {
      expect(Array.isArray(htmlToAst(source))).toBe(true);
    }
    expect(htmlToAst("<p>open")).toEqual([paragraph(text("open"))]);
    expect(htmlToAst("a < b")).toEqual([paragraph(text("a < b"))]);
  });

  it("reads tag and entity names that are also names of Object members as plain names", () => {
    for (const name of ["constructor", "toString", "hasOwnProperty", "valueOf"]) {
      expect(htmlToAst(`<${name}>x</${name}>`)).toEqual([paragraph(text("x"))]);
    }
    expect(decodeHtmlEntities("&constructor; &toString; &__proto__;")).toBe("&constructor; &toString; &__proto__;");
    const attributes = parseHtmlTag('<a __proto__="p" constructor="c" href="h">')?.attributes;
    // The names are own keys of an object with no prototype: nothing is inherited or replaced.
    expect(Object.keys(attributes ?? {}).sort()).toEqual(["__proto__", "constructor", "href"]);
    expect(Object.getPrototypeOf(attributes)).toBeNull();
    expect(attributes?.href).toBe("h");
    expect(parseHtmlTag("<a>")?.attributes.href).toBeUndefined();
    expect(parseHtmlTag("<a>")?.attributes.constructor).toBeUndefined();
  });

  it("reads long hostile inputs in bounded time", () => {
    const inputs = [
      `${"<div>".repeat(20000)}x${"<a href='".repeat(2000)}${"<".repeat(20000)}`,
      // Tags that never close: each `<` must not scan to the end of the input.
      "<x".repeat(100000),
      "<a ".repeat(50000),
      '<a "'.repeat(50000),
      `<a href="${"x".repeat(200000)}`,
      "&#".repeat(100000),
      "<b>".repeat(100000),
      "</i>".repeat(50000),
    ];
    for (const input of inputs) {
      const started = performance.now();
      htmlToAst(input);
      expect(performance.now() - started).toBeLessThan(1000);
    }
  });
});

describe("groupHtmlDetails", () => {
  const body = paragraph(text("Hidden **content**"));

  it("joins a details element that spans blocks, with the Markdown inside", () => {
    const children = [html("<details>\n<summary>Click</summary>\n"), body, html("</details>\n"), paragraph(text("after"))];
    const grouped = groupHtmlDetails(children);
    expect(grouped).toEqual([
      {
        type: "details",
        checked: false,
        children: [{ type: "details_summary", children: [text("Click")] }, body],
      },
      paragraph(text("after")),
    ]);
    // The Markdown inside keeps its identity, and a second call gives the same nodes.
    expect(grouped[0]?.children?.[1]).toBe(body);
    expect(groupHtmlDetails(children)).toBe(grouped);
  });

  it("keeps HTML after the closing tag and takes an element that never closes to the end", () => {
    expect(groupHtmlDetails([html("<details><summary>S</summary>\n"), body, html("<p>last</p></details><p>after</p>")])).toEqual([
      {
        type: "details",
        checked: false,
        children: [{ type: "details_summary", children: [text("S")] }, body, paragraph(text("last"))],
      },
      html("<p>after</p>"),
    ]);
    const open = groupHtmlDetails([html("<details>\n<summary>S</summary>\n"), body]);
    expect(open).toHaveLength(1);
    expect(open[0]?.children).toHaveLength(2);
  });

  it("does not count a details tag inside a comment, a script or a quoted value", () => {
    const after = paragraph(text("after"));
    for (const content of [
      "<details><summary>a</summary>b</details><!-- <details> -->",
      '<details title="<details>"><summary>a</summary>b</details>',
      "<details><summary>a</summary>b</details><script>'<details>'</script>",
    ]) {
      const children = [html(content), after];
      // The element closes in its own block, so the next block is not inside it.
      expect(groupHtmlDetails(children)).toBe(children);
    }
  });

  it("groups 20,000 blocks of opening tags in bounded time", () => {
    const children = Array.from({ length: 20000 }, () => html("<details>\n"));
    const started = performance.now();
    groupHtmlDetails(children);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it("nests, and returns children with no such element as they are", () => {
    const nested = groupHtmlDetails([
      html("<details><summary>Outer</summary>\n"),
      html("<details><summary>Inner</summary>\n"),
      body,
      html("</details>\n"),
      html("</details>\n"),
    ]);
    expect(nested).toHaveLength(1);
    // The outer content still holds the inner blocks; rendering it groups them.
    expect(groupHtmlDetails(nested[0]!.children!.slice(1))[0]?.type).toBe("details");
    const plain = [paragraph(text("a")), html("<div>x</div>"), html("<details><summary>s</summary>b</details>")];
    expect(groupHtmlDetails(plain)).toBe(plain);
  });
});
