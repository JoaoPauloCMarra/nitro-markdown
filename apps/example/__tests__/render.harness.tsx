import { createRef } from 'react'
import { ScrollView, ScrollViewContent, Text, View, type ViewRef } from 'nitro-ui-renderer'
import { describe, expect, fn, it, render, waitFor } from 'nitro-ui-harness'
import {
  Markdown,
  MarkdownStream,
  MarkdownTextView,
  baseTextAttributes,
  defaultMarkdownTheme,
  flattenInline,
  parseMarkdown,
  pressLink,
  useMarkdownSession,
  type MarkdownSessionController,
  type MarkdownTextRun,
} from 'nitro-markdown'
import { COMPLEX_MARKDOWN } from '../src/markdown-test-data'

type FramedView = { getFrame(): { width: number; height: number } }

const heightOf = (ref: { current: FramedView | null }): number => ref.current?.getFrame().height ?? 0

const runsFor = (markdown: string): MarkdownTextRun[] =>
  flattenInline(
    parseMarkdown(markdown).children?.[0]?.children ?? [],
    baseTextAttributes(defaultMarkdownTheme),
    defaultMarkdownTheme,
    undefined,
  ).runs

describe('MarkdownTextView', () => {
  it('sizes to one line of text', async () => {
    const ref = createRef<FramedView>()
    await render(
      <View layout={{ width: 300 }}>
        <MarkdownTextView ref={ref as never} runs={runsFor('Short line')} lineHeight={24} />
      </View>,
    )
    await waitFor(() => expect(heightOf(ref)).toBe(24))
  })

  it('wraps long text and grows when its runs change', async () => {
    const ref = createRef<FramedView>()
    const long = 'Some **bold**, some *italic*, `inline code` and a [link](https://nitro-ui.com). '.repeat(4)
    const view = await render(
      <View layout={{ width: 300 }}>
        <MarkdownTextView ref={ref as never} runs={runsFor(long)} lineHeight={24} />
      </View>,
    )
    await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(24 * 3))
    const before = heightOf(ref)
    await view.rerender(
      <View layout={{ width: 300 }}>
        <MarkdownTextView ref={ref as never} runs={runsFor(long.repeat(2))} lineHeight={24} />
      </View>,
    )
    await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(before * 1.5))
    // Every line is a whole multiple of the fixed line height.
    expect(heightOf(ref) % 24).toBe(0)
  })

  it('keeps the runs it was given', async () => {
    const ref = createRef<{ runs: MarkdownTextRun[] }>()
    const runs = runsFor('a **b** [c](https://x.y)')
    await render(<MarkdownTextView ref={ref as never} runs={runs} />)
    expect(ref.current?.runs.map((run) => run.text)).toEqual(['a ', 'b', ' ', 'c'])
    expect(ref.current?.runs[3]?.link).toBe(0)
    expect(ref.current?.runs[1]?.fontWeight).toBe(700)
  })

  it('throws a JS error for an invalid run instead of crashing', async () => {
    const ref = createRef<{ runs: MarkdownTextRun[]; afterUpdate(): void }>()
    const runs = runsFor('valid')
    await render(<MarkdownTextView ref={ref as never} runs={runs} />)
    const view = ref.current
    if (view == null) throw new Error('MarkdownTextView did not mount')
    view.runs = runs.map((run) => ({ ...run, fontWeight: Number.NaN }))
    expect(() => view.afterUpdate()).toThrow('fontWeight')
    view.runs = runs.map((run) => ({ ...run, color: -1 }))
    expect(() => view.afterUpdate()).toThrow('color')
    view.runs = runs
    view.afterUpdate()
  })
})

describe('Markdown', () => {
  it('renders the full sample document natively and reports the parse', async () => {
    const ref = createRef<ViewRef>()
    const onParseComplete = fn()
    await render(
      // Scroll content is not limited to the window height.
      <ScrollView>
        <ScrollViewContent ref={ref as never} layout={{ width: 360 }}>
          <Markdown
            options={{ gfm: true, math: true }}
            highlightCode
            onParseComplete={onParseComplete}
          >
            {COMPLEX_MARKDOWN}
          </Markdown>
        </ScrollViewContent>
      </ScrollView>,
    )
    await waitFor(() => expect(onParseComplete).toHaveBeenCalledTimes(1))
    // The whole document lays out far taller than the screen.
    await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(3000))
  })

  it('grows when content is appended', async () => {
    const ref = createRef<ViewRef>()
    const view = await render(
      <View ref={ref} layout={{ width: 360 }}>
        <Markdown>{'# Title\n\nFirst paragraph.'}</Markdown>
      </View>,
    )
    await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(0))
    const before = heightOf(ref)
    await view.rerender(
      <View ref={ref} layout={{ width: 360 }}>
        <Markdown>{'# Title\n\nFirst paragraph.\n\n- one\n- two\n- [x] three\n\n> quote'}</Markdown>
      </View>,
    )
    await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(before + 80))
  })

  it('calls custom renderers with node props', async () => {
    const heading = fn((props: { level?: number }) => <Text>{`custom h${props.level}`}</Text>)
    const codeBlock = fn((props: { content?: string; language?: string }) => <Text>{props.content ?? ''}</Text>)
    await render(
      <Markdown renderers={{ heading: heading as never, code_block: codeBlock as never }}>
        {'## Two\n\n```ts\nconst a = 1\n```'}
      </Markdown>,
    )
    expect(heading).toHaveBeenCalledWith(expect.objectContaining({ level: 2 }))
    expect(codeBlock).toHaveBeenCalledWith(expect.objectContaining({ language: 'ts', content: 'const a = 1\n' }))
  })

  it('shows the error text when parsing fails', async () => {
    const onError = fn()
    const ref = createRef<ViewRef>()
    await render(
      <View ref={ref}>
        <Markdown onError={onError} options={{ maxInputLength: 4 }} errorText="failed">
          {'longer than four bytes'}
        </Markdown>
      </View>,
    )
    expect(onError).toHaveBeenCalledWith(expect.anything(), 'parse', undefined)
    await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(0))
  })

  it('renders a virtualized document in a native List', async () => {
    const ref = createRef<ViewRef>()
    const doc = Array.from({ length: 60 }, (_, i) => `## Block ${i}\n\nParagraph ${i}.`).join('\n\n')
    await render(
      <View ref={ref} layout={{ width: 360, height: 600 }}>
        <Markdown virtualize>{doc}</Markdown>
      </View>,
    )
    await waitFor(() => expect(heightOf(ref)).toBe(600))
  })
})

describe('links', () => {
  it('calls onLinkPress and skips opening when it returns false', async () => {
    const onLinkPress = fn(() => false)
    await pressLink('https://nitro-ui.com', onLinkPress)
    expect(onLinkPress).toHaveBeenCalledWith('https://nitro-ui.com')
  })
})

describe('MarkdownStream', () => {
  it('renders text appended to the native session', async () => {
    const controller: { current: MarkdownSessionController | null } = { current: null }
    const renderMarkdown = fn((props: { text: string }) => <Text>{props.text}</Text>)
    function Harness() {
      const session = useMarkdownSession()
      controller.current = session
      return <MarkdownStream session={session} renderMarkdown={renderMarkdown as never} updateIntervalMs={10} />
    }
    await render(<Harness />)
    controller.current?.getSession().append('# Streamed\n\n')
    controller.current?.getSession().append('Second **chunk**.')
    await waitFor(() =>
      expect(renderMarkdown).toHaveBeenLastCalledWith(
        expect.objectContaining({ text: '# Streamed\n\nSecond **chunk**.' }),
      ),
    )
  })
})
