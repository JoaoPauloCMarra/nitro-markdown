import { createRef } from 'react'
import { ScrollView, ScrollViewContent, type ViewRef } from 'nitro-ui-renderer'
import { describe, expect, fn, it, render, waitFor } from 'nitro-ui-harness'
import {
  Markdown,
  MarkdownStream,
  createMarkdownSession,
  parseMarkdownWithOptions,
  useMarkdownSession,
  type MarkdownNode,
  type MarkdownSessionController,
  type ParserOptions,
} from 'nitro-markdown'
import { ALL_EDGE_CASES, EDGE_PLUGINS, EDGE_SECTIONS, type EdgeSection } from '../src/edge-cases'

type FramedView = { getFrame(): { width: number; height: number } }

const heightOf = (ref: { current: FramedView | null }): number => ref.current?.getFrame().height ?? 0

const DEFAULT_OPTIONS: ParserOptions = { gfm: true, math: true }
const optionsOf = (section: EdgeSection): ParserOptions => section.options ?? DEFAULT_OPTIONS

const walk = (node: MarkdownNode, visit: (node: MarkdownNode) => void): void => {
  visit(node)
  node.children?.forEach((child) => walk(child, visit))
}

const nodesOf = (markdown: string, type: MarkdownNode['type'], options: ParserOptions = DEFAULT_OPTIONS) => {
  const found: MarkdownNode[] = []
  walk(parseMarkdownWithOptions(markdown, options), (node) => {
    if (node.type === type) found.push(node)
  })
  return found
}

const textOf = (node: MarkdownNode): string => {
  let text = ''
  walk(node, (child) => {
    if (child.type === 'text' || child.type === 'code_inline') text += child.content ?? ''
  })
  return text
}

const chunksOf = (text: string, size: number): string[] => {
  const points = Array.from(text)
  const chunks: string[] = []
  for (let index = 0; index < points.length; index += size) chunks.push(points.slice(index, index + size).join(''))
  return chunks
}

describe('edge cases: native parser', () => {
  it('starts a table right after a paragraph line', () => {
    const ast = parseMarkdownWithOptions('Plans:\n| Plan | Price |\n|---|---|\n| Free | $0 |', DEFAULT_OPTIONS)
    expect(ast.children?.map((node) => node.type)).toEqual(['paragraph', 'table'])
    // A line whose cell count differs from the delimiter row stays text.
    expect(nodesOf('text\na | b | c\n|---|---|', 'table').length).toBe(0)
  })

  it('reads \\( \\) and \\[ \\] as math only when asked', () => {
    const markdown = 'Inline \\(a^2\\) and f\\(x\\).\n\n\\[\nE = mc^2\n\\]\n\n`\\(code\\)`'
    const latex = { ...DEFAULT_OPTIONS, latexDelimiters: true }
    expect(nodesOf(markdown, 'math_inline', latex).map(textOf)).toEqual(['a^2', 'x'])
    expect(nodesOf(markdown, 'math_block', latex).map((node) => textOf(node).trim())).toEqual(['E = mc^2'])
    expect(nodesOf(markdown, 'code_inline', latex)[0]?.content).toBe('\\(code\\)')
    expect(nodesOf(markdown, 'math_inline').length).toBe(0)
    expect(textOf(parseMarkdownWithOptions('Open \\(x and \\[y', latex))).toBe('Open (x and [y')
  })

  it('keeps source offsets inside the text with rewritten math delimiters', () => {
    const markdown = 'é \\(α + β\\) 你好 \\[x\\] 🌍'
    const ast = parseMarkdownWithOptions(markdown, { ...DEFAULT_OPTIONS, latexDelimiters: true })
    walk(ast, (node) => {
      expect((node.beg ?? 0) <= (node.end ?? 0)).toBe(true)
      expect((node.end ?? 0) <= markdown.length).toBe(true)
    })
    expect(ast.end).toBe(markdown.length)
  })

  it('decodes entities in text and in link attributes, not in code', () => {
    const ast = parseMarkdownWithOptions(
      '&amp; &lt; &copy; &#169; &#x1F600; &nope; [a&amp;b](https://x.com/?a=1&amp;b=2 "T &copy;") `&amp;`',
      DEFAULT_OPTIONS,
    )
    expect(textOf(ast)).toBe('& < © © 😀 &nope; a&b &amp;')
    const [link] = nodesOf('[a](https://x.com/?a=1&amp;b=2 "T &copy;")', 'link')
    expect(link?.href).toBe('https://x.com/?a=1&b=2')
    expect(link?.title).toBe('T ©')
  })

  it('ends a bare link before the sentence punctuation and keeps balanced parentheses', () => {
    const hrefs = nodesOf(
      'See https://a.com/path. And https://en.wikipedia.org/wiki/Markdown_(disambiguation), (https://b.com/x)! https://c.com/q: ok',
      'link',
    ).map((node) => node.href)
    expect(hrefs).toEqual([
      'https://a.com/path',
      'https://en.wikipedia.org/wiki/Markdown_(disambiguation)',
      'https://b.com/x',
      'https://c.com/q',
    ])
  })

  it('gives a line break for <br> and keeps an escaped or coded tag', () => {
    const ast = parseMarkdownWithOptions('| A |\n|---|\n| one<br>two |\n\na<br/>b \\<br> `<br>`', DEFAULT_OPTIONS)
    expect(nodesOf('| A |\n|---|\n| one<br>two |\n\na<br/>b', 'line_break').length).toBe(2)
    expect(textOf(ast)).toBe('Aonetwoab <br> <br>')
  })

  it('reads footnotes, highlight, insert, superscript and subscript only when asked', () => {
    const markdown = 'A[^n] ==h== ++i++ x^2^ H~2~O mc^2 and 2^10\n\n[^n]: The **note**.\n[^unused]: no'
    const all = { ...DEFAULT_OPTIONS, footnotes: true, highlight: true, insert: true, superscript: true, subscript: true }
    const types = (options: ParserOptions) => {
      const found = new Set<string>()
      walk(parseMarkdownWithOptions(markdown, options), (node) => found.add(node.type))
      return found
    }
    const on = types(all)
    for (const type of ['footnote_reference', 'footnote_section', 'footnote_definition', 'highlight', 'insert', 'superscript', 'subscript']) {
      expect(on.has(type)).toBe(true)
    }
    const off = types(DEFAULT_OPTIONS)
    for (const type of ['footnote_reference', 'footnote_section', 'highlight', 'insert', 'superscript', 'subscript']) {
      expect(off.has(type)).toBe(false)
    }
    const [reference] = nodesOf(markdown, 'footnote_reference', all)
    expect(reference?.content).toBe('n')
    expect(reference?.start).toBe(1)
    // One note is used; the other is left out. Raised text holds no space.
    expect(nodesOf(markdown, 'footnote_definition', all).map((node) => node.title)).toEqual(['n'])
    expect(nodesOf(markdown, 'superscript', all).map(textOf)).toEqual(['2'])
  })

  it('gives the HTML blocks of a details element as siblings of the Markdown inside it', () => {
    const ast = parseMarkdownWithOptions('<details>\n<summary>S</summary>\n\nHidden **text**\n\n</details>\n', {
      ...DEFAULT_OPTIONS,
      html: true,
    })
    expect(ast.children?.map((node) => node.type)).toEqual(['html_block', 'paragraph', 'html_block'])
  })

  it('parses every section with valid source offsets', () => {
    for (const section of EDGE_SECTIONS) {
      const ast = parseMarkdownWithOptions(section.markdown, optionsOf(section))
      let nodes = 0
      walk(ast, (node) => {
        nodes += 1
        if ((node.beg ?? 0) > (node.end ?? 0) || (node.end ?? 0) > section.markdown.length) {
          throw new Error(`${section.id}: ${node.type} has the range ${node.beg}..${node.end}`)
        }
      })
      expect(nodes).toBeGreaterThan(5)
    }
  })

  it('gives a stream view for every prefix of every section', () => {
    for (const section of EDGE_SECTIONS) {
      const session = createMarkdownSession('')
      let views = 0
      for (const chunk of chunksOf(section.markdown, 5)) {
        session.append(chunk)
        const view = JSON.parse(session.parseStreamView(optionsOf(section), {})) as { document: MarkdownNode }
        if (view.document.type !== 'document') throw new Error(`${section.id}: no document after ${views} chunks`)
        views += 1
      }
      // The finished text parses to the same tree as a parse of the whole text.
      const whole = { ...optionsOf(section), sourceOffsets: false } as const
      expect(JSON.parse(session.parseWithOptions(whole))).toEqual(parseMarkdownWithOptions(section.markdown, whole))
      session.dispose()
      expect(views).toBeGreaterThan(10)
    }
  })
})

describe('edge cases: render', () => {
  for (const section of EDGE_SECTIONS) {
    it(`renders the ${section.id} section`, async () => {
      const ref = createRef<ViewRef>()
      const onParseComplete = fn()
      const onError = fn()
      await render(
        <ScrollView>
          <ScrollViewContent ref={ref as never} layout={{ width: 360 }}>
            <Markdown
              options={optionsOf(section)}
              plugins={EDGE_PLUGINS}
              definitionLists
              highlightCode
              onParseComplete={onParseComplete}
              onError={onError}
            >
              {section.markdown}
            </Markdown>
          </ScrollViewContent>
        </ScrollView>,
      )
      await waitFor(() => expect(onParseComplete).toHaveBeenCalledTimes(1))
      await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(100))
      expect(onError).toHaveBeenCalledTimes(0)
    })
  }

  it('draws HTML blocks as views: a closed details is shorter than an open one', async () => {
    const heightFor = async (markdown: string): Promise<number> => {
      const ref = createRef<ViewRef>()
      await render(
        <ScrollView>
          <ScrollViewContent ref={ref as never} layout={{ width: 360 }}>
            <Markdown options={{ ...DEFAULT_OPTIONS, html: true }}>{markdown}</Markdown>
          </ScrollViewContent>
        </ScrollView>,
      )
      await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(10))
      return heightOf(ref)
    }
    const body = '\n\nHidden **text** in a paragraph.\n\n- one\n- two\n\n</details>\n'
    const closed = await heightFor(`<details>\n<summary>Summary</summary>${body}`)
    const open = await heightFor(`<details open>\n<summary>Summary</summary>${body}`)
    expect(open).toBeGreaterThan(closed + 60)
    // An HTML table has rows of cells, so it is taller than its source would be as one line.
    const table = await heightFor('<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr><tr><td>3</td><td>4</td></tr></table>')
    expect(table).toBeGreaterThan(100)
  })

  it('renders every section in one document on a narrow screen', async () => {
    const ref = createRef<ViewRef>()
    const onError = fn()
    await render(
      <ScrollView>
        {/* 200 points leaves the deepest list levels almost no width. */}
        <ScrollViewContent ref={ref as never} layout={{ width: 200 }}>
          <Markdown options={DEFAULT_OPTIONS} onError={onError}>
            {ALL_EDGE_CASES}
          </Markdown>
        </ScrollViewContent>
      </ScrollView>,
    )
    await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(5000))
    expect(onError).toHaveBeenCalledTimes(0)
  })

  it('renders nothing for an empty document and for white space', async () => {
    for (const markdown of ['', '   \n\t\n']) {
      const ref = createRef<ViewRef>()
      const onParseComplete = fn()
      await render(
        <ScrollView>
          <ScrollViewContent ref={ref as never} layout={{ width: 360 }}>
            <Markdown onParseComplete={onParseComplete}>{markdown}</Markdown>
          </ScrollViewContent>
        </ScrollView>,
      )
      await waitFor(() => expect(onParseComplete).toHaveBeenCalledTimes(1))
      expect(heightOf(ref)).toBe(0)
    }
  })
})

describe('edge cases: stream', () => {
  it('streams a section in small chunks to the same height as a static render', async () => {
    const section = EDGE_SECTIONS.find((entry) => entry.id === 'tables')!
    const staticRef = createRef<ViewRef>()
    await render(
      <ScrollView>
        <ScrollViewContent ref={staticRef as never} layout={{ width: 360 }}>
          <Markdown options={optionsOf(section)}>{section.markdown}</Markdown>
        </ScrollViewContent>
      </ScrollView>,
    )
    await waitFor(() => expect(heightOf(staticRef)).toBeGreaterThan(100))
    const staticHeight = heightOf(staticRef)

    const ref = createRef<ViewRef>()
    const controller: { current: MarkdownSessionController | null } = { current: null }
    function Harness({ streaming }: { streaming: boolean }) {
      const session = useMarkdownSession()
      controller.current = session
      return (
        <ScrollView>
          <ScrollViewContent ref={ref as never} layout={{ width: 360 }}>
            <MarkdownStream session={session} streaming={streaming} options={optionsOf(section)} updateIntervalMs={10} />
          </ScrollViewContent>
        </ScrollView>
      )
    }
    const view = await render(<Harness streaming />)
    for (const chunk of chunksOf(section.markdown, 7)) controller.current?.getSession().append(chunk)
    await view.rerender(<Harness streaming={false} />)
    await waitFor(() => expect(heightOf(ref)).toBe(staticHeight))
  })
})
