import type { HeadingLevel, MarkdownNode, TableCellAlign } from "../headless";

/** One HTML tag as written: `<a href="x">`, `</a>` or `<br/>`. */
export type HtmlTag = {
  name: string;
  closing: boolean;
  selfClosing: boolean;
  attributes: Readonly<Record<string, string>>;
};

type HtmlElement = { name: string; attributes: Readonly<Record<string, string>>; children: HtmlChild[] };
type HtmlChild = HtmlElement | string;


const NAMED_ENTITIES: ReadonlyMap<string, string> = new Map([
  ["amp", "&"],
  ["lt", "<"],
  ["gt", ">"],
  ["quot", '"'],
  ["apos", "'"],
  ["nbsp", " "],
]);

const ENTITY = /&(#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z]+);/g;

/** Decodes the entities HTML needs to write its own syntax, and numeric ones. Others stay as written. */
export const decodeHtmlEntities = (text: string): string => {
  if (!text.includes("&")) return text;
  return text.replace(ENTITY, (source, body: string) => {
    if (body[0] !== "#") return NAMED_ENTITIES.get(body) ?? source;
    const hex = body[1] === "x" || body[1] === "X";
    const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
    const valid = code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);
    return String.fromCodePoint(valid ? code : 0xfffd);
  });
};

const TAG_NAME = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)/;
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/** Reads one tag. Null for text that is not a tag, such as a comment. */
export const parseHtmlTag = (html: string): HtmlTag | null => {
  const match = TAG_NAME.exec(html);
  if (!match || !html.endsWith(">")) return null;
  const closing = match[1] === "/";
  const selfClosing = html.endsWith("/>");
  const body = html.slice(match[0].length, html.length - (selfClosing ? 2 : 1));
  // No prototype: an attribute named `__proto__` or `constructor` is only an attribute.
  const attributes = Object.create(null) as Record<string, string>;
  if (!closing) {
    for (const attribute of body.matchAll(ATTRIBUTE)) {
      const name = attribute[1]!.toLowerCase();
      // The first value of a repeated attribute wins, as in a browser.
      if (!(name in attributes)) {
        attributes[name] = decodeHtmlEntities(attribute[2] ?? attribute[3] ?? attribute[4] ?? "");
      }
    }
  }
  return { name: match[2]!.toLowerCase(), closing, selfClosing, attributes };
};

/** The index after the tag that starts at `start`, or -1 when it does not close. A `>` in a quoted value is not the end. */
const tagEnd = (html: string, start: number): number => {
  let quote = "";
  for (let index = start + 1; index < html.length; index += 1) {
    const char = html[index]!;
    if (quote) {
      if (char === quote) quote = "";
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === ">") {
      return index + 1;
    }
  }
  return -1;
};

// Deeper nesting is read as flat, so that the conversion and the views it makes stay shallow.
const MAX_HTML_DEPTH = 32;
const VOID_TAGS: ReadonlySet<string> = new Set(["br", "hr", "img", "input", "meta", "link", "wbr", "source", "col"]);
// Content that is not text for a reader.
const DROPPED_TAGS: ReadonlySet<string> = new Set(["script", "style", "template", "head", "title", "noscript"]);
// An open tag of the key closes an open tag in the value: `<li>` ends the `<li>` before it.
// Tag names come from the document, so every table of names is a Map: a plain object
// would also answer for `constructor` and other inherited names.
const IMPLIED_END: ReadonlyMap<string, readonly string[]> = new Map([
  ["li", ["li"]],
  ["tr", ["tr", "td", "th"]],
  ["td", ["td", "th"]],
  ["th", ["td", "th"]],
  ["p", ["p"]],
  ["summary", ["summary"]],
]);

/** A piece of HTML: text, or one tag with its place in the source. */
export type HtmlToken = { text: string } | { tag: HtmlTag; start: number; end: number };

/**
 * Splits HTML into text and tags in one pass. Comments and the content of scripts and
 * styles are left out, so a tag written inside them is not a tag.
 */
export const tokenizeHtml = (html: string): HtmlToken[] => {
  const tokens: HtmlToken[] = [];
  const lower = html.toLowerCase();
  let index = 0;
  while (index < html.length) {
    const open = html.indexOf("<", index);
    if (open < 0) {
      tokens.push({ text: html.slice(index) });
      break;
    }
    if (open > index) tokens.push({ text: html.slice(index, open) });
    if (html.startsWith("<!--", open)) {
      const end = html.indexOf("-->", open + 4);
      index = end < 0 ? html.length : end + 3;
      continue;
    }
    const end = tagEnd(html, open);
    if (end < 0) {
      // No tag can end after this point, so the rest is text. Without this, each
      // later `<` would scan to the end again.
      tokens.push({ text: html.slice(open) });
      break;
    }
    const tag = parseHtmlTag(html.slice(open, end));
    if (!tag) {
      // A `<` that starts no tag is text.
      tokens.push({ text: "<" });
      index = open + 1;
      continue;
    }
    tokens.push({ tag, start: open, end });
    index = end;
    if (!tag.closing && !tag.selfClosing && DROPPED_TAGS.has(tag.name)) {
      const close = lower.indexOf(`</${tag.name}`, index);
      index = close < 0 ? html.length : close;
    }
  }
  return tokens;
};

/** Builds a tree of the tags in `html`. It never fails: tags that do not match are closed or ignored. */
const parseHtml = (html: string): HtmlChild[] => {
  const root: HtmlElement = { name: "", attributes: {}, children: [] };
  const stack: HtmlElement[] = [root];
  const top = () => stack[stack.length - 1]!;
  for (const token of tokenizeHtml(html)) {
    if ("text" in token) {
      top().children.push(token.text);
      continue;
    }
    const { tag } = token;
    if (tag.closing) {
      // An end tag closes the nearest open tag of its name. With none, it is ignored.
      let match = stack.length - 1;
      while (match > 0 && stack[match]!.name !== tag.name) match -= 1;
      if (match > 0) stack.length = match;
      continue;
    }
    if (IMPLIED_END.get(tag.name)?.includes(top().name) && stack.length > 1) stack.pop();
    const element: HtmlElement = { name: tag.name, attributes: tag.attributes, children: [] };
    top().children.push(element);
    if (tag.selfClosing || VOID_TAGS.has(tag.name)) continue;
    // Past the depth limit a tag is flat: its content goes to the element it is in.
    if (stack.length < MAX_HTML_DEPTH) stack.push(element);
  }
  return root.children;
};

const INLINE_WRAPPERS: ReadonlyMap<string, MarkdownNode["type"]> = new Map([
  ["b", "bold"],
  ["strong", "bold"],
  ["i", "italic"],
  ["em", "italic"],
  ["cite", "italic"],
  ["var", "italic"],
  ["s", "strikethrough"],
  ["del", "strikethrough"],
  ["strike", "strikethrough"],
  ["u", "insert"],
  ["ins", "insert"],
  ["mark", "highlight"],
  ["sub", "subscript"],
  ["sup", "superscript"],
]);
const CODE_TAGS: ReadonlySet<string> = new Set(["code", "kbd", "samp", "tt"]);
const BLOCK_TAGS: ReadonlySet<string> = new Set([
  "address", "article", "aside", "blockquote", "center", "details", "div", "dl", "dd", "dt", "figcaption", "figure",
  "footer", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "li", "main", "nav", "ol", "p", "pre", "section",
  "summary", "table", "ul",
]);

const textOf = (children: readonly HtmlChild[]): string =>
  children.map((child) => (typeof child === "string" ? decodeHtmlEntities(child) : textOf(child.children))).join("");

const alignOf = (attributes: Readonly<Record<string, string>>): TableCellAlign | undefined => {
  const align = attributes.align?.toLowerCase();
  return align === "left" || align === "center" || align === "right" ? align : undefined;
};

// Not a type guard: an element that is not a block is still an element.
const isBlock = (child: HtmlChild): boolean => typeof child !== "string" && BLOCK_TAGS.has(child.name);

const inlineNodes = (children: readonly HtmlChild[]): MarkdownNode[] => {
  const nodes: MarkdownNode[] = [];
  for (const child of children) {
    if (typeof child === "string") {
      // HTML joins white space, line breaks included, into one space.
      const content = decodeHtmlEntities(child.replace(/\s+/g, " "));
      const previous = nodes[nodes.length - 1];
      // Text on both sides of a tag that shows nothing is one piece of text.
      if (previous?.type === "text") nodes[nodes.length - 1] = { ...previous, content: `${previous.content ?? ""}${content}` };
      else if (content.length > 0) nodes.push({ type: "text", content });
      continue;
    }
    if (DROPPED_TAGS.has(child.name)) continue;
    const wrapper = INLINE_WRAPPERS.get(child.name);
    if (child.name === "br") {
      nodes.push({ type: "line_break" });
    } else if (child.name === "img") {
      nodes.push({
        type: "image",
        href: child.attributes.src ?? "",
        ...(child.attributes.alt ? { alt: child.attributes.alt } : {}),
        ...(child.attributes.title ? { title: child.attributes.title } : {}),
      });
    } else if (child.name === "a") {
      const linked = inlineNodes(child.children);
      // An anchor with no `href` is a name, not a link.
      if (child.attributes.href === undefined) nodes.push(...linked);
      else nodes.push({ type: "link", href: child.attributes.href, children: linked });
    } else if (CODE_TAGS.has(child.name)) {
      nodes.push({ type: "code_inline", content: textOf(child.children) });
    } else if (wrapper) {
      nodes.push({ type: wrapper, children: inlineNodes(child.children) });
    } else {
      // A tag with no meaning here (`<span>`, `<font>`) shows its text.
      for (const node of inlineNodes(child.children)) {
        const previous = nodes[nodes.length - 1];
        if (node.type === "text" && previous?.type === "text") {
          nodes[nodes.length - 1] = { ...previous, content: `${previous.content ?? ""}${node.content ?? ""}` };
        } else {
          nodes.push(node);
        }
      }
    }
  }
  return nodes;
};

const trimEdges = (nodes: MarkdownNode[]): MarkdownNode[] => {
  const first = nodes[0];
  if (first?.type === "text") nodes[0] = { ...first, content: (first.content ?? "").trimStart() };
  const last = nodes[nodes.length - 1];
  if (last?.type === "text") nodes[nodes.length - 1] = { ...last, content: (last.content ?? "").trimEnd() };
  return nodes.filter((node) => node.type !== "text" || (node.content ?? "").length > 0);
};

const tableRows = (table: HtmlElement): { head: MarkdownNode[]; body: MarkdownNode[] } => {
  const head: MarkdownNode[] = [];
  const body: MarkdownNode[] = [];
  const visit = (element: HtmlElement, inHead: boolean): void => {
    for (const child of element.children) {
      if (typeof child === "string") continue;
      if (child.name === "tr") {
        const cells = child.children.filter(
          (cell): cell is HtmlElement => typeof cell !== "string" && (cell.name === "td" || cell.name === "th"),
        );
        // A row of `<th>` is a head row, also without `<thead>`.
        const isHeader = inHead || (cells.length > 0 && cells.every((cell) => cell.name === "th"));
        const row: MarkdownNode = {
          type: "table_row",
          children: cells.map((cell) => {
            const align = alignOf(cell.attributes);
            return {
              type: "table_cell",
              isHeader,
              ...(align ? { align } : {}),
              children: trimEdges(inlineNodes(cell.children)),
            };
          }),
        };
        // The table renderer draws one head row.
        (isHeader && head.length === 0 ? head : body).push(row);
      } else if (child.name === "thead" || child.name === "tbody" || child.name === "tfoot") {
        visit(child, child.name === "thead");
      }
    }
  };
  visit(table, false);
  return { head, body };
};

const blockNode = (element: HtmlElement): MarkdownNode[] => {
  const { name, attributes, children } = element;
  if (/^h[1-6]$/.test(name)) {
    return [{ type: "heading", level: Number(name[1]) as HeadingLevel, children: trimEdges(inlineNodes(children)) }];
  }
  switch (name) {
    case "hr":
      return [{ type: "horizontal_rule" }];
    case "blockquote":
      return [{ type: "blockquote", children: blockNodes(children) }];
    case "pre": {
      const code = children.find((child): child is HtmlElement => typeof child !== "string" && child.name === "code");
      const language = /(?:^|\s)language-([\w+-]+)/.exec(code?.attributes.class ?? "")?.[1];
      return [
        {
          type: "code_block",
          content: textOf(children).replace(/^\n/, ""),
          ...(language ? { language } : {}),
        },
      ];
    }
    case "ul":
    case "ol": {
      const start = Number.parseInt(attributes.start ?? "", 10);
      return [
        {
          type: "list",
          ordered: name === "ol",
          ...(name === "ol" ? { start: Number.isFinite(start) ? start : 1 } : {}),
          children: children
            .filter((child): child is HtmlElement => typeof child !== "string" && child.name === "li")
            .map((item) => ({ type: "list_item", children: itemNodes(item.children) })),
        },
      ];
    }
    case "table": {
      const { head, body } = tableRows(element);
      return [
        {
          type: "table",
          children: [
            ...(head.length > 0 ? [{ type: "table_head" as const, children: head }] : []),
            { type: "table_body", children: body },
          ],
        },
      ];
    }
    case "details": {
      const summary = children.find(
        (child): child is HtmlElement => typeof child !== "string" && child.name === "summary",
      );
      return [
        {
          type: "details",
          // `checked` is the `open` attribute: the content shows from the start.
          checked: attributes.open !== undefined,
          children: [
            { type: "details_summary", children: summary ? trimEdges(inlineNodes(summary.children)) : [] },
            ...blockNodes(children.filter((child) => child !== summary)),
          ],
        },
      ];
    }
    default: {
      // A container (`<p>`, `<div>`, `<center>`): its content, with its alignment.
      const align = name === "center" ? "center" : alignOf(attributes);
      const blocks = blockNodes(children);
      return align ? blocks.map((block) => (block.type === "paragraph" ? { ...block, align } : block)) : blocks;
    }
  }
};

/** The blocks of a run of HTML children: inline content between blocks is a paragraph. */
const blockNodes = (children: readonly HtmlChild[]): MarkdownNode[] => {
  const blocks: MarkdownNode[] = [];
  let inline: HtmlChild[] = [];
  const flush = (): void => {
    const nodes = trimEdges(inlineNodes(inline));
    inline = [];
    if (nodes.length > 0) blocks.push({ type: "paragraph", children: nodes });
  };
  for (const child of children) {
    if (typeof child !== "string" && isBlock(child)) {
      flush();
      blocks.push(...blockNode(child));
    } else if (typeof child === "string" || !DROPPED_TAGS.has(child.name)) {
      inline.push(child);
    }
  }
  flush();
  return blocks;
};

/** The content of a list item. An item with only text is tight: its text is not a paragraph. */
const itemNodes = (children: readonly HtmlChild[]): MarkdownNode[] =>
  children.some(isBlock) ? blockNodes(children) : trimEdges(inlineNodes(children));

/**
 * Turns a block of HTML into Markdown nodes: headings, paragraphs, lists, tables, quotes,
 * code, images, links, `<details>` and the inline tags. Tags with no meaning show their
 * text, and scripts and styles are left out. Nothing in the HTML runs.
 */
export const htmlToAst = (html: string): MarkdownNode[] => blockNodes(parseHtml(html));
