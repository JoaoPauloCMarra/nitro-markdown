import { ListDataSource, View } from 'nitro-ui-renderer'
import { describe, expect, it, render, spyOn, waitFor } from 'nitro-ui-harness'
import { Markdown, parseMarkdownWithOptions, type HeadingRendererProps } from 'nitro-markdown'
import { COMPLEX_MARKDOWN } from '../src/markdown-test-data'

const SECTIONS = 40
const doc = Array.from({ length: SECTIONS }, (_, i) => `## Section ${i + 1}\n\n${COMPLEX_MARKDOWN.slice(0, 600)}`).join('\n\n')

const trackHeadings = (seen: Set<string>) => ({ node, children }: HeadingRendererProps) => {
  seen.add(node.children?.[0]?.content ?? '')
  return children
}

describe('virtualized document data', () => {
  it('parses every section heading as a top-level block', () => {
    const blocks = parseMarkdownWithOptions(doc, { gfm: true, math: true }).children ?? []
    const sectionHeadings = blocks.filter((block) => block.type === 'heading' && block.level === 2 && JSON.stringify(block).includes('Section'))
    expect(sectionHeadings.length).toBe(SECTIONS)
  })

  it('hands every top-level block to the List data source', async () => {
    const blockCount = (parseMarkdownWithOptions(doc, { gfm: true, math: true }).children ?? []).length
    const replaceData = spyOn(ListDataSource.prototype, 'replaceData')
    const getSnapshot = spyOn(ListDataSource.prototype, 'getSnapshot')
    await render(
      <View layout={{ width: 360, height: 600 }}>
        <Markdown virtualize options={{ gfm: true, math: true }}>{doc}</Markdown>
      </View>,
    )
    await waitFor(() => expect(replaceData).toHaveBeenCalled())
    const counts = replaceData.mock.calls.map((call) => (call[0] as unknown[]).length)
    const snapshotCounts = getSnapshot.mock.results.map((result) => (result.value as { entries: unknown[] }).entries.length)
    expect(counts).toEqual([blockCount])
    expect(snapshotCounts.length).toBeGreaterThan(0)
  })

  it('replaces a long virtualized document with one block', async () => {
    const replaceData = spyOn(ListDataSource.prototype, 'replaceData')
    const seen = new Set<string>()
    const renderers = { heading: trackHeadings(seen) }
    const document = (text: string) => (
      <View layout={{ width: 360, height: 600 }}>
        <Markdown virtualize renderers={renderers}>{text}</Markdown>
      </View>
    )
    const view = await render(document(doc))
    const rowCount = () => {
      const rows = replaceData.mock.calls.at(-1)?.[0]
      return Array.isArray(rows) ? rows.length : 0
    }
    await waitFor(() => expect(rowCount()).toBeGreaterThan(SECTIONS))
    await waitFor(() => expect(seen.has('Section 1')).toBe(true))
    await view.rerender(document('# Short'))
    await waitFor(() => expect(rowCount()).toBe(1))
    await waitFor(() => expect(seen.has('Short')).toBe(true))
  })

  it('binds rows past the first screen when the List is tall', async () => {
    const seen = new Set<string>()
    await render(
      <View layout={{ width: 360, height: 3000 }}>
        <Markdown virtualize options={{ gfm: true, math: true }} renderers={{ heading: trackHeadings(seen) }}>{doc}</Markdown>
      </View>,
    )
    await waitFor(() => expect([...seen].filter((text) => text.startsWith('Section')).length).toBeGreaterThan(1), { timeout: 10000 })
  })
})
