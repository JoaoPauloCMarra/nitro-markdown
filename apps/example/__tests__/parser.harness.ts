import { describe, expect, it, waitFor } from 'nitro-ui-harness'
import {
  MarkdownError,
  createMarkdownSession,
  extractPlainText,
  getFlattenedText,
  parseMarkdown,
  parseMarkdownWithOptions,
  type MarkdownNode,
} from 'nitro-markdown'
import { COMPLEX_MARKDOWN } from '../src/markdown-test-data'

const typesOf = (node: MarkdownNode, out = new Set<string>()): Set<string> => {
  out.add(node.type)
  for (const child of node.children ?? []) typesOf(child, out)
  return out
}

describe('native parser', () => {
  it('parses CommonMark blocks and inlines with source offsets', () => {
    const ast = parseMarkdown('# Title\n\nSome **bold** and *italic* text.')
    expect(ast.type).toBe('document')
    expect(ast.children?.[0]).toEqual(expect.objectContaining({ type: 'heading', level: 1, beg: 2, end: 7 }))
    const paragraph = ast.children?.[1]
    expect(paragraph?.type).toBe('paragraph')
    expect(paragraph?.children?.map((child) => child.type)).toEqual(['text', 'bold', 'text', 'italic', 'text'])
  })

  it('parses GFM and math in the full sample document', () => {
    const ast = parseMarkdownWithOptions(COMPLEX_MARKDOWN, { gfm: true, math: true })
    const types = typesOf(ast)
    for (const type of [
      'heading', 'paragraph', 'list', 'task_list_item', 'table', 'table_cell', 'code_block',
      'blockquote', 'horizontal_rule', 'image', 'link', 'strikethrough', 'math_inline', 'math_block',
    ]) {
      expect(types.has(type)).toBe(true)
    }
  })

  it('omits source offsets when asked', () => {
    const ast = parseMarkdownWithOptions('plain', { sourceOffsets: false })
    expect('beg' in ast).toBe(false)
  })

  it('extracts plain text', () => {
    expect(extractPlainText('**a** [b](https://x.y) `c`').trim()).toBe('a b c')
    expect(getFlattenedText(parseMarkdown('# H\n\nP'))).toContain('H')
  })

  it('reports UTF-16 offsets for non-ASCII text', () => {
    const source = 'é🚀 **x**'
    const bold = parseMarkdown(source).children?.[0]?.children?.find((node) => node.type === 'bold')
    expect(source.slice(bold?.beg, bold?.end)).toBe('**x**')
  })
})

describe('native session', () => {
  it('emits range events for append, replace and reset', async () => {
    const session = createMarkdownSession()
    const events: [number, number][] = []
    const unsubscribe = session.addListener((from, to) => events.push([from, to]))
    session.append('Hello')
    session.append(' world')
    expect(session.getAllText()).toBe('Hello world')
    expect(session.getTextRange(6, 11)).toBe('world')
    session.replace(0, 5, 'Howdy')
    session.reset('new')
    expect(session.getAllText()).toBe('new')
    // Listener calls reach JavaScript after the mutating call returns.
    await waitFor(() => expect(events).toEqual([[0, 5], [5, 11], [0, 5], [0, 3]]))
    unsubscribe()
    session.append('!')
    await new Promise<void>((resolve) => setTimeout(resolve, 50))
    expect(events.length).toBe(4)
    session.dispose()
  })

  it('throws typed errors for invalid ranges and use after dispose', () => {
    const session = createMarkdownSession('abc')
    expect(() => session.replace(2, 1, 'x')).toThrow(MarkdownError)
    session.dispose()
    let code: string | undefined
    try {
      session.append('x')
    } catch (error) {
      code = error instanceof MarkdownError ? error.code : undefined
    }
    expect(code).toBe('destroyed')
  })

  it('parses a stream view that hides an unfinished table row', () => {
    const session = createMarkdownSession('| a | b |\n|---|---|\n| 1 | 2 |\n| 3')
    const view = JSON.parse(session.parseStreamView({ gfm: true }, {})) as { modified: boolean; document: MarkdownNode }
    expect(view.document.type).toBe('document')
    const table = view.document.children?.find((node) => node.type === 'table')
    const body = table?.children?.find((node) => node.type === 'table_body')
    // The unfinished row "| 3" is held back.
    expect(body?.children?.length).toBe(1)
    session.dispose()
  })
})
