import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Text, View } from 'nitro-ui-renderer'
import {
  FOOTNOTE_HREF_PREFIX,
  Markdown,
  MarkdownStream,
  darkMarkdownTheme,
  parseMarkdown,
  parseMarkdownWithOptions,
  useMarkdownSession,
  type CustomRenderers,
  type MarkdownParseCompleteResult,
  type NodeStyleOverrides,
  type ParserOptions,
} from 'nitro-markdown'
import { ALL_EDGE_CASES, EDGE_PLUGINS, EDGE_SECTIONS } from './edge-cases'
import { COMPLEX_MARKDOWN, CUSTOM_RENDER_COMPONENTS, EDGE_CASE_MARKDOWN } from './markdown-test-data'
import { Button, Controls, Hint, PillRow, Screen, Status, Type, palette } from './ui'

const PARSER_OPTIONS = { gfm: true, math: true } as const
// The app has a dark indigo ground, so every document uses the dark theme.
const THEME = darkMarkdownTheme

export function RenderScreen() {
  const [result, setResult] = useState('parsing')
  const [pressed, setPressed] = useState('none')
  const onParseComplete = useCallback((parsed: MarkdownParseCompleteResult) => {
    setResult(`blocks=${parsed.ast.children?.length ?? 0} chars=${parsed.text.length}`)
  }, [])
  const onLinkPress = useCallback((href: string) => {
    setPressed(href)
    return false
  }, [])
  return (
    <Screen
      header={
        <Controls>
          <Status>{`render ${result}`}</Status>
          <Status>{`link ${pressed}`}</Status>
        </Controls>
      }
    >
      <Markdown
        theme={THEME}
        options={PARSER_OPTIONS}
        highlightCode
        onParseComplete={onParseComplete}
        onLinkPress={onLinkPress}
      >
        {`${COMPLEX_MARKDOWN}\n\n${EDGE_CASE_MARKDOWN}`}
      </Markdown>
    </Screen>
  )
}

const STYLE_OVERRIDES: NodeStyleOverrides = {
  heading: { color: '#a8aef0', fontWeight: 800, layout: { marginTop: 12 } },
  paragraph: { lineHeight: 26 },
  link: { color: '#f4f5ff', textDecorationLine: 'underline' },
  code_inline: { color: '#151735', backgroundColor: '#a8aef0' },
  blockquote: { fontStyle: 'italic', style: { background: '#3b3f8c' } },
  code_block: { style: { cornerRadius: 0, background: '#0e1028' } },
}

const STYLES_DOC = `# Styled heading

A paragraph with a [white link](https://nitro-ui.com) and \`inverted code\`.

> An italic quote on indigo.

\`\`\`ts
const theme = darkMarkdownTheme;
\`\`\`

| Theme | Strategy |
| :-- | --: |
| dark | opinionated |
| minimal | minimal |
`

const LIGHT_DOC = `## Default theme

The light theme, with a [link](https://nitro-ui.com) and \`inline code\`.

- A list item
- [x] A task

> [!WARNING]
> An alert on the raised surface.

\`\`\`ts
const theme = defaultMarkdownTheme;
\`\`\`

| Theme | Surface |
| :-- | --: |
| default | white |
`

export function StylesScreen() {
  return (
    <Screen>
      <Markdown theme={THEME} styles={STYLE_OVERRIDES} highlightCode>
        {STYLES_DOC}
      </Markdown>
      <View layout={{ marginTop: 24, padding: 16 }} style={{ background: '#ffffff', cornerRadius: 12 }}>
        <Markdown options={PARSER_OPTIONS} highlightCode>{LIGHT_DOC}</Markdown>
      </View>
      <View layout={{ marginTop: 24, padding: 12 }} style={{ background: palette.periwinkle, cornerRadius: 12 }}>
        <Markdown stylingStrategy="minimal">{'## Minimal strategy\n\nNo spacing, **system** colors.'}</Markdown>
      </View>
    </Screen>
  )
}

const CUSTOM_RENDERERS: CustomRenderers = {
  heading: ({ children, level }) => (
    <View layout={{ marginVertical: 8, padding: 12, gap: 4 }} style={{ background: palette.navy, cornerRadius: 12 }}>
      <Type size={11} weight={500} color={palette.muted} mono>{`H${level}`}</Type>
      {children}
    </View>
  ),
  blockquote: ({ children }) => (
    <View layout={{ marginVertical: 8, padding: 12, gap: 4, borderWidth: 1 }} style={{ borderColor: palette.iris, cornerRadius: 12 }}>
      <Type size={11} weight={500} color={palette.periwinkle} mono>INFO</Type>
      {children}
    </View>
  ),
  image: ({ alt, url }) => (
    <View layout={{ marginVertical: 8, padding: 12, gap: 4 }} style={{ background: palette.navy, cornerRadius: 12 }}>
      <Text color={palette.text} fontWeight="bold">{alt ?? 'image'}</Text>
      <Text color={palette.muted} fontSize={12} numberOfLines={1}>{url}</Text>
    </View>
  ),
  horizontal_rule: () => <View layout={{ height: 4, marginVertical: 12 }} style={{ background: palette.iris, cornerRadius: 2 }} />,
}

export function CustomScreen() {
  return (
    <Screen
      header={
        <Controls>
          <Status>renderers heading, blockquote, image, horizontal_rule</Status>
        </Controls>
      }
    >
      <Markdown theme={THEME} renderers={CUSTOM_RENDERERS}>{CUSTOM_RENDER_COMPONENTS}</Markdown>
    </Screen>
  )
}

// Chunks keep fenced code lines and table rows whole.
const STREAM_CHUNKS = COMPLEX_MARKDOWN.split(/(?<=\n)/)

export function StreamScreen() {
  return <StreamPanel chunks={STREAM_CHUNKS} />
}

const MATH_DOC = `# Energy $E = mc^2$

The area is $\\pi r^2$ and the roots are $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$, in a paragraph long enough to wrap, so the line with the tall fraction grows and the others keep their height.

A line above the tall formula. Then a formula much taller than the line, $\\dfrac{1}{1 + \\dfrac{1}{1 + \\dfrac{1}{x}}}$, with text after it that wraps to one more line below it.

TeX that does not parse stays as source: $\\frac{a}{$ end.

$$\\begin{aligned} (a+b)^2 &= a^2 + 2ab + b^2 \\\\ &= a^2 + b^2 + 2ab \\end{aligned}$$

Wider than the screen, scaled to fit:

$$\\sum_{k=1}^{n} k^2 = 1^2 + 2^2 + 3^2 + 4^2 + 5^2 + 6^2 + 7^2 + 8^2 + \\cdots + n^2 = \\frac{n(n+1)(2n+1)}{6}$$

- A list item with $\\sqrt{2}$
- A [link with $a^2$](https://nitro-ui.com)

| Name | Formula |
| :-- | :-- |
| Circle | $\\pi r^2$ |
| Euler | $e^{i\\pi} + 1 = 0$ |
`

// Small chunks cut formulas in half, as a model stream does.
const MATH_CHUNKS = MATH_DOC.match(/[\s\S]{1,7}/g) ?? []

export function MathScreen() {
  const [streamed, setStreamed] = useState(false)
  if (streamed) return <StreamPanel chunks={MATH_CHUNKS} />
  return (
    <Screen
      header={
        <Controls>
          <PillRow>
            <Button title="Stream it" onPress={() => setStreamed(true)} />
          </PillRow>
          <Status>math static</Status>
        </Controls>
      }
    >
      <Markdown theme={THEME} options={PARSER_OPTIONS}>{MATH_DOC}</Markdown>
    </Screen>
  )
}

/** Splits text into chunks of whole code points, as a model stream delivers it. */
const chunksOf = (text: string, size: number): string[] => {
  const points = Array.from(text)
  const chunks: string[] = []
  for (let index = 0; index < points.length; index += size) chunks.push(points.slice(index, index + size).join(''))
  return chunks
}

export function EdgeScreen() {
  const [id, setId] = useState(EDGE_SECTIONS[0]!.id)
  const [streamed, setStreamed] = useState(false)
  const [result, setResult] = useState('parsing')
  const [pressed, setPressed] = useState('none')
  const index = Math.max(0, EDGE_SECTIONS.findIndex((entry) => entry.id === id))
  const section = EDGE_SECTIONS[index]!
  const step = (by: number) =>
    setId(EDGE_SECTIONS[(index + by + EDGE_SECTIONS.length) % EDGE_SECTIONS.length]!.id)
  const options = section.options ?? PARSER_OPTIONS
  // Small chunks cut every construct in half at some point.
  const chunks = useMemo(() => chunksOf(section.markdown, 7), [section])
  const onParseComplete = useCallback((parsed: MarkdownParseCompleteResult) => {
    setResult(`blocks=${parsed.ast.children?.length ?? 0} chars=${parsed.text.length}`)
  }, [])
  // Links only report here; a footnote reference also opens its note under the text.
  const onLinkPress = useCallback((href: string) => {
    setPressed(href)
    return href.startsWith(FOOTNOTE_HREF_PREFIX)
  }, [])
  return (
    <View layout={{ flex: 1 }}>
      <Controls>
        <PillRow>
          {/* One row for 13 pages: a pill per page took four rows of the screen. */}
          <Button title="Prev" onPress={() => step(-1)} />
          <Button title={`${section.title} ${index + 1}/${EDGE_SECTIONS.length}`} active onPress={() => step(1)} />
          <Button title="Next" onPress={() => step(1)} />
          <Button title={streamed ? 'Static' : 'Stream it'} onPress={() => setStreamed((current) => !current)} />
        </PillRow>
        <Status>{`edge ${id} ${streamed ? 'stream' : result}`}</Status>
        <Status>{`link ${pressed}`}</Status>
      </Controls>
      {streamed ? (
        <StreamPanel key={id} chunks={chunks} options={options} />
      ) : (
        // A new key per section starts each one at the top.
        <Screen key={id}>
          <Markdown
            theme={THEME}
            options={options}
            plugins={EDGE_PLUGINS}
            definitionLists
            highlightCode
            onParseComplete={onParseComplete}
            onLinkPress={onLinkPress}
          >
            {section.markdown}
          </Markdown>
        </Screen>
      )}
    </View>
  )
}


/** One demo stream: a pause as a model has before its first token, then one chunk per delay. */
type StreamRun =
  | { kind: 'idle' }
  | { kind: 'waiting'; run: number }
  | { kind: 'streaming'; run: number; index: number }
  | { kind: 'done'; run: number; index: number }

const FIRST_CHUNK_DELAY_MS = 600
const CHUNK_DELAYS_MS = [150, 40, 16] as const
const STREAM_PADDING = { top: 16, right: 0, bottom: 48, left: 0 } as const
const FOLLOW_END = { followEnd: true, contentPadding: STREAM_PADDING } as const

function StreamPanel({ chunks, options = PARSER_OPTIONS }: { chunks: readonly string[]; options?: ParserOptions }) {
  const session = useMarkdownSession()
  const [state, setState] = useState<StreamRun>({ kind: 'idle' })
  const [delayIndex, setDelayIndex] = useState(0)
  const delayMs = CHUNK_DELAYS_MS[delayIndex]!

  useEffect(() => {
    if (state.kind === 'waiting') {
      const timer = setTimeout(() => setState({ kind: 'streaming', run: state.run, index: 0 }), FIRST_CHUNK_DELAY_MS)
      return () => clearTimeout(timer)
    }
    if (state.kind !== 'streaming') return
    if (state.index >= chunks.length) {
      session.setIsStreaming(false)
      setState({ kind: 'done', run: state.run, index: state.index })
      return
    }
    const timer = setTimeout(() => {
      session.getSession().append(chunks[state.index]!)
      setState({ kind: 'streaming', run: state.run, index: state.index + 1 })
    }, delayMs)
    return () => clearTimeout(timer)
  }, [state, session, chunks, delayMs])

  // A screen that closes in the middle of a run does not leave the session marked as streaming.
  useEffect(() => () => session.setIsStreaming(false), [session])

  const start = useCallback(() => {
    session.clear()
    session.setIsStreaming(true)
    setState((current) => ({ kind: 'waiting', run: current.kind === 'idle' ? 1 : current.run + 1 }))
  }, [session])
  const nextDelay = useCallback(() => setDelayIndex((current) => (current + 1) % CHUNK_DELAYS_MS.length), [])

  const active = state.kind === 'waiting' || state.kind === 'streaming'
  const sent = state.kind === 'streaming' || state.kind === 'done' ? state.index : 0
  return (
    <View layout={{ flex: 1 }}>
      <Controls>
        <PillRow>
          <Button title={active ? 'Streaming…' : 'Start stream'} active={!active} onPress={start} />
          <Button title={`Delay ${delayMs} ms`} onPress={nextDelay} />
        </PillRow>
        <Status>{`stream ${state.kind} chunks=${sent}/${chunks.length}`}</Status>
        <Status>{`delay ${delayMs} ms, first after ${FIRST_CHUNK_DELAY_MS} ms`}</Status>
      </Controls>
      {/* The list follows the end of the text until the user drags it. A new run follows again. */}
      <View layout={{ flex: 1, paddingHorizontal: 16 }}>
        {state.kind === 'idle' ? (
          <Hint>Press Start stream. The text arrives in chunks, and the list follows its end until you drag it.</Hint>
        ) : null}
        <MarkdownStream
          key={state.kind === 'idle' ? 0 : state.run}
          session={session}
          theme={THEME}
          streaming={active}
          options={options}
          plugins={EDGE_PLUGINS}
          definitionLists
          updateStrategy="raf"
          virtualize
          virtualization={FOLLOW_END}
        />
      </View>
    </View>
  )
}

// Reports at the frame after each commit, so the time holds native layout too:
// on Android the layout pass runs after the commit returns.
function RenderProbe({ onCommit, children }: { onCommit: () => void; children: ReactNode }) {
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(onCommit)
    return () => cancelAnimationFrame(frame)
  })
  return <>{children}</>
}

const PARSE_RUNS = 20
const RENDER_RUNS = 10

// 40 paragraphs with 2 inline formulas each, and 20 display formulas.
const MATH_BENCH_DOC = Array.from(
  { length: 20 },
  (_, i) => `Row ${i}: the area is $\\pi r_{${i}}^2$ and the root is $x_{${i}} = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$.

Then $e^{i\\pi} + ${i} = 0$ and $\\sum_{k=1}^{${i + 2}} k^2$ in a second paragraph.

$$\\int_{0}^{${i + 1}} x^2\\,dx = \\frac{${i + 1}^3}{3}$$`,
).join('\n\n')

const BENCH_CASES = {
  doc: { doc: COMPLEX_MARKDOWN, math: true },
  math: { doc: MATH_BENCH_DOC, math: true },
  'math off': { doc: MATH_BENCH_DOC, math: false },
  edge: { doc: ALL_EDGE_CASES, math: true },
} as const

type BenchCase = keyof typeof BENCH_CASES

/** One bench: mount the document, then append a paragraph, `RENDER_RUNS` times. */
type BenchState =
  | { kind: 'idle' }
  | { kind: 'mount'; id: BenchCase; run: number }
  | { kind: 'append'; id: BenchCase; run: number }

const quantile = (values: number[], q: number) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0
}

export function BenchScreen() {
  const [state, setState] = useState<BenchState>({ kind: 'idle' })
  // One status row per line: a label, a space, then the value.
  const [summary, setSummary] = useState<readonly string[]>(['bench idle'])
  const startRef = useRef(0)
  const samples = useRef({ parseMs: 0, mount: [] as number[], append: [] as number[] })

  const run = useCallback((id: BenchCase) => {
    const { doc, math } = BENCH_CASES[id]
    const t0 = performance.now()
    for (let i = 0; i < PARSE_RUNS; i += 1) parseMarkdownWithOptions(doc, { gfm: true, math, sourceOffsets: false })
    samples.current = { parseMs: (performance.now() - t0) / PARSE_RUNS, mount: [], append: [] }
    setSummary([`bench ${id} running`])
    startRef.current = performance.now()
    setState({ kind: 'mount', id, run: 0 })
  }, [])

  // Each commit ends one timed step and starts the next one.
  const onCommit = useCallback(() => {
    if (state.kind === 'idle') return
    const elapsed = performance.now() - startRef.current
    const { mount, append } = samples.current
    if (state.kind === 'mount') {
      mount.push(elapsed)
      startRef.current = performance.now()
      setState({ kind: 'append', id: state.id, run: state.run })
      return
    }
    append.push(elapsed)
    if (state.run + 1 < RENDER_RUNS) {
      startRef.current = performance.now()
      setState({ kind: 'mount', id: state.id, run: state.run + 1 })
      return
    }
    const ms = (value: number) => `${value.toFixed(1)} ms`
    setSummary([
      `bench ${state.id} done`,
      `parse ${samples.current.parseMs.toFixed(2)} ms`,
      `mount_cold ${ms(mount[0] ?? 0)}`,
      `mount_p50 ${ms(quantile(mount.slice(1), 0.5))}`,
      `mount_p90 ${ms(quantile(mount.slice(1), 0.9))}`,
      `append_p50 ${ms(quantile(append, 0.5))}`,
      `append_p90 ${ms(quantile(append, 0.9))}`,
    ])
    setState({ kind: 'idle' })
  }, [state])

  const active = state.kind === 'idle' ? null : BENCH_CASES[state.id]
  return (
    <Screen
      header={
        <Controls>
          <PillRow>
            {(Object.keys(BENCH_CASES) as BenchCase[]).map((id) => (
              <Button key={id} title={`Bench ${id}`} onPress={() => run(id)} />
            ))}
          </PillRow>
          <View layout={{ gap: 6 }}>
            {summary.map((line) => (
              <Status key={line}>{line}</Status>
            ))}
          </View>
        </Controls>
      }
    >
      {active && state.kind !== 'idle' ? (
        // A new key per run mounts the document from nothing.
        <RenderProbe key={state.run} onCommit={onCommit}>
          <Markdown theme={THEME} options={{ gfm: true, math: active.math }}>
            {state.kind === 'mount' ? active.doc : `${active.doc}\n\nOne more paragraph appended.`}
          </Markdown>
        </RenderProbe>
      ) : (
        <Hint>Pick a case. It mounts the document 10 times and appends a paragraph each time, then shows the times to the next frame.</Hint>
      )}
    </Screen>
  )
}

export function VirtualizedScreen() {
  const doc = useMemo(() => Array.from({ length: 40 }, (_, i) => `## Section ${i + 1}\n\n${COMPLEX_MARKDOWN.slice(0, 600)}`).join('\n\n'), [])
  return (
    <View layout={{ flex: 1 }}>
      <Controls>
        <Status>virtualized List document</Status>
      </Controls>
      <View layout={{ flex: 1, paddingHorizontal: 16 }}>
        <Markdown theme={THEME} virtualize options={PARSER_OPTIONS}>{doc}</Markdown>
      </View>
    </View>
  )
}

