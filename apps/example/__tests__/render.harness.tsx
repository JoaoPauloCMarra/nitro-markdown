import { createRef, type ReactNode } from 'react'
import { ScrollView, ScrollViewContent, Text, View, type ViewRef } from 'nitro-ui-renderer'
import { describe, expect, fn, it, render, waitFor } from 'nitro-ui-harness'
import {
  Markdown,
  MarkdownStream,
  MarkdownTextView,
  baseTextAttributes,
  defaultMarkdownTheme,
  displayMathBlock,
  flattenInline,
  parseMarkdown,
  parseMarkdownWithOptions,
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

// The native view scales the line height with the OS text size, and iOS rounds
// a frame up to a whole point. A test divides a text of RULER_LINES hard lines
// to get the line height on the device, instead of expecting 24.
const ONE_LINE = 'Short line'
const RULER_LINES = 20
const RULER = Array.from({ length: RULER_LINES }, (_, i) => `Line ${i}`).join('  \n')

function Lines({ ruler, children }: { ruler: { current: FramedView | null }; children: ReactNode }) {
  return (
    <ScrollView>
      <ScrollViewContent layout={{ width: 300 }}>
        <MarkdownTextView ref={ruler as never} runs={runsFor(RULER)} lineHeight={24} />
        {children}
      </ScrollViewContent>
    </ScrollView>
  )
}

const lineHeightOf = (ruler: { current: FramedView | null }): number => heightOf(ruler) / RULER_LINES

describe('MarkdownTextView', () => {
  it('sizes to one line of text', async () => {
    const ruler = createRef<FramedView>()
    const doubleRuler = createRef<FramedView>()
    const ref = createRef<FramedView>()
    await render(
      <Lines ruler={ruler}>
        <MarkdownTextView ref={doubleRuler as never} runs={runsFor(RULER)} lineHeight={48} />
        <MarkdownTextView ref={ref as never} runs={runsFor(ONE_LINE)} lineHeight={24} />
      </Lines>,
    )
    await waitFor(() => expect(heightOf(ruler)).toBeGreaterThan(0))
    await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(0))
    // The view uses the line height it is given, not the font's own.
    expect(heightOf(doubleRuler) / heightOf(ruler)).toBeCloseTo(2, 1)
    expect(heightOf(ref)).toBeGreaterThanOrEqual(lineHeightOf(ruler) - 0.1)
    expect(heightOf(ref)).toBeLessThan(lineHeightOf(ruler) + 1)
  })

  it('wraps long text and grows when its runs change', async () => {
    const ruler = createRef<FramedView>()
    const ref = createRef<FramedView>()
    const long = 'Some **bold**, some *italic*, `inline code` and a [link](https://nitro-ui.com). '.repeat(4)
    const view = await render(
      <Lines ruler={ruler}>
        <MarkdownTextView ref={ref as never} runs={runsFor(long)} lineHeight={24} />
      </Lines>,
    )
    await waitFor(() => expect(heightOf(ruler)).toBeGreaterThan(0))
    await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(lineHeightOf(ruler) * 3))
    const before = heightOf(ref)
    await view.rerender(
      <Lines ruler={ruler}>
        <MarkdownTextView ref={ref as never} runs={runsFor(long.repeat(2))} lineHeight={24} />
      </Lines>,
    )
    await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(before * 1.5))
    // Every line has the fixed line height.
    const lines = heightOf(ref) / lineHeightOf(ruler)
    expect(Math.abs(lines - Math.round(lines))).toBeLessThan(0.1)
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

const mathRunsFor = (markdown: string): MarkdownTextRun[] =>
  flattenInline(
    parseMarkdownWithOptions(markdown, { math: true }).children?.[0]?.children ?? [],
    baseTextAttributes(defaultMarkdownTheme),
    defaultMarkdownTheme,
    undefined,
  ).runs

const frameOf = (ref: { current: FramedView | null }) => ref.current?.getFrame() ?? { width: 0, height: 0 }

// Input that a TeX engine can choke on. Each one must draw or show its source.
const HOSTILE_TEX = [
  '\\',
  '\\frac{a}{',
  '}{',
  '\\frac{1}{'.repeat(500) + 'x' + '}'.repeat(500),
  '{'.repeat(500) + 'x' + '}'.repeat(500),
  '\\newcommand{\\a}{\\a}\\a',
  '\\def\\a{\\a\\a}\\a',
  `\\begin{matrix}${'1 \\\\ '.repeat(300)}1\\end{matrix}`,
  `\\begin{matrix}${'1 \\\\ '.repeat(3000)}1\\end{matrix}`,
  'x^{'.repeat(200) + 'y' + '}'.repeat(200),
  '\\rule{99999em}{99999em}',
  '\\hspace{1000000em} x',
  '\\kern-99999em x',
  '\\sqrt{'.repeat(100) + 'x' + '}'.repeat(100),
  '\\left(' + 'a'.repeat(100_000) + '\\right)',
  '\\text{\u0000\uFFFC\u202E}',
  '\\unknowncommand{x}',
  '\\color{notacolor} x',
  '\\includegraphics{/etc/passwd}',
  '\\href{javascript:alert(1)}{x}',
]

describe('long text', () => {
  it('lays out two 100,000 character texts in a scroll view in bounded time', async () => {
    const ref = createRef<ViewRef>()
    const runs = runsFor('a'.repeat(100_000))
    const start = performance.now()
    await render(
      <ScrollView>
        <ScrollViewContent ref={ref as never} layout={{ width: 300 }}>
          <MarkdownTextView runs={runs} lineHeight={24} />
          <MarkdownTextView runs={runs} lineHeight={24} />
        </ScrollViewContent>
      </ScrollView>,
    )
    await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(10_000))
    expect(performance.now() - start).toBeLessThan(15_000)
  })
})

describe('Math', () => {
  it('keeps the line height for a small formula and grows it for a tall one', async () => {
    const line = createRef<FramedView>()
    const small = createRef<FramedView>()
    const tall = createRef<FramedView>()
    await render(
      <View layout={{ width: 300 }}>
        <MarkdownTextView ref={line as never} runs={runsFor(ONE_LINE)} lineHeight={24} />
        <MarkdownTextView ref={small as never} runs={mathRunsFor('Area $x$ here')} lineHeight={24} />
        <MarkdownTextView
          ref={tall as never}
          runs={mathRunsFor('Tall $\\dfrac{1}{1 + \\dfrac{1}{1 + \\dfrac{1}{x}}}$ here')}
          lineHeight={24}
        />
      </View>,
    )
    await waitFor(() => expect(heightOf(tall)).toBeGreaterThan(60))
    expect(heightOf(small)).toBe(heightOf(line))
  })

  it('scales a display formula down to the width of its container', async () => {
    const ref = createRef<FramedView>()
    const wide = `\\sum_{k=1}^{n} k^2 = ${Array.from({ length: 30 }, (_, i) => `${i}^2`).join(' + ')}`
    await render(
      <View layout={{ width: 300, alignItems: 'flex-start' }}>
        <MarkdownTextView
          ref={ref as never}
          runs={displayMathBlock(wide, baseTextAttributes(defaultMarkdownTheme)).runs}
        />
      </View>,
    )
    await waitFor(() => expect(frameOf(ref).height).toBeGreaterThan(0))
    // Android rounds the width up to a whole pixel.
    expect(frameOf(ref).width).toBeLessThan(301)
    expect(frameOf(ref).width).toBeGreaterThan(290)
  })

  it('survives hostile TeX inline and as display math', async () => {
    const ref = createRef<ViewRef>()
    const attributes = baseTextAttributes(defaultMarkdownTheme)
    await render(
      <ScrollView>
        <ScrollViewContent ref={ref as never} layout={{ width: 300 }}>
          {HOSTILE_TEX.map((tex, index) => (
            <View key={index}>
              <MarkdownTextView
                runs={[{ ...attributes, text: tex, link: -1, math: 'inline' }]}
                lineHeight={24}
              />
              <MarkdownTextView runs={displayMathBlock(tex, attributes).runs} />
            </View>
          ))}
        </ScrollViewContent>
      </ScrollView>,
    )
    await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(HOSTILE_TEX.length * 24))
  })

  it('renders a document of formulas and takes the selectable prop', async () => {
    const ref = createRef<ViewRef>()
    await render(
      <View ref={ref} layout={{ width: 300 }}>
        <Markdown options={{ gfm: true, math: true }}>
          {'# $E = mc^2$\n\n| a | b |\n| - | - |\n| $\\pi r^2$ | $a + b + c + d$ |\n\n```ts\nconst x = 1\n```\n\n$$\\frac{a}{b}$$'}
        </Markdown>
        <MarkdownTextView runs={runsFor('selectable text')} lineHeight={24} selectable />
      </View>,
    )
    await waitFor(() => expect(heightOf(ref)).toBeGreaterThan(150))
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
