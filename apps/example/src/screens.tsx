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
import { Button, Screen, Status, colors } from './ui'

const PARSER_OPTIONS = { gfm: true, math: true } as const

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
    <Screen>
      <Status>{`render ${result}`}</Status>
      <Status>{`link ${pressed}`}</Status>
      <Markdown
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
  heading: { color: '#f472b6', fontWeight: 800, layout: { marginTop: 12 } },
  paragraph: { lineHeight: 26 },
  link: { color: '#22d3ee', textDecorationLine: 'none' },
  code_inline: { color: '#facc15', backgroundColor: '#1e293b' },
  blockquote: { fontStyle: 'italic', style: { background: '#312e81' } },
  code_block: { style: { cornerRadius: 0, background: '#020617' } },
}

const STYLES_DOC = `# Styled heading

A paragraph with a [cyan link](https://nitro-ui.com) and \`yellow code\`.

> An italic quote on indigo.

\`\`\`ts
const theme = darkMarkdownTheme;
\`\`\`

| Theme | Strategy |
| :-- | --: |
| dark | opinionated |
| minimal | minimal |
`

export function StylesScreen() {
  return (
    <View layout={{ flex: 1 }} style={{ background: '#0f172a' }}>
      <Screen>
        <Markdown theme={darkMarkdownTheme} styles={STYLE_OVERRIDES} highlightCode>
          {STYLES_DOC}
        </Markdown>
        <View layout={{ marginTop: 24, padding: 12 }} style={{ background: '#ffffff', cornerRadius: 8 }}>
          <Markdown stylingStrategy="minimal">{'## Minimal strategy\n\nNo spacing, **system** colors.'}</Markdown>
        </View>
      </Screen>
    </View>
  )
}

const CUSTOM_RENDERERS: CustomRenderers = {
  heading: ({ children, level }) => (
    <View layout={{ marginVertical: 8, padding: 10 }} style={{ background: '#eef2ff', cornerRadius: 10 }}>
      <Text color="#4338ca" fontSize={10} fontWeight="bold">{`H${level}`}</Text>
      {children}
    </View>
  ),
  blockquote: ({ children }) => (
    <View layout={{ marginVertical: 8, padding: 12, borderWidth: 1 }} style={{ background: '#ecfeff', borderColor: '#06b6d4', cornerRadius: 12 }}>
      <Text color="#0e7490" fontWeight="bold">ℹ️ Info</Text>
      {children}
    </View>
  ),
  image: ({ alt, url }) => (
    <View layout={{ marginVertical: 8, padding: 12 }} style={{ background: '#f1f5f9', cornerRadius: 12 }}>
      <Text fontWeight="bold">{`🖼 ${alt ?? 'image'}`}</Text>
      <Text color={colors.muted} fontSize={12} numberOfLines={1}>{url}</Text>
    </View>
  ),
  horizontal_rule: () => <View layout={{ height: 4, marginVertical: 12 }} style={{ background: '#f472b6', cornerRadius: 2 }} />,
  list_item: ({ children }) => (
    <View layout={{ flex: 1, flexDirection: 'row', gap: 6 }}>
      <Text color="#f472b6" fontWeight="bold">▸</Text>
      <View layout={{ flex: 1 }}>{children}</View>
    </View>
  ),
}

export function CustomScreen() {
  return (
    <Screen>
      <Markdown renderers={CUSTOM_RENDERERS}>{CUSTOM_RENDER_COMPONENTS}</Markdown>
      <Status>custom renderers: heading, blockquote, image, horizontal_rule</Status>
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
        <View layout={{ flexDirection: 'row', gap: 8, padding: 16, alignItems: 'center' }}>
          <Button title="Stream it" onPress={() => setStreamed(true)} />
          <Status>math static</Status>
        </View>
      }
    >
      <Markdown options={PARSER_OPTIONS}>{MATH_DOC}</Markdown>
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
  const section = EDGE_SECTIONS.find((entry) => entry.id === id) ?? EDGE_SECTIONS[0]!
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
      <View layout={{ gap: 8, padding: 12 }}>
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {EDGE_SECTIONS.map((entry) => (
            <Button key={entry.id} title={entry.title} active={entry.id === id} onPress={() => setId(entry.id)} />
          ))}
          <Button title={streamed ? 'Static' : 'Stream it'} onPress={() => setStreamed((current) => !current)} />
        </View>
        <Status>{`edge ${id} ${streamed ? 'stream' : result}`}</Status>
        <Status>{`link ${pressed}`}</Status>
      </View>
      {streamed ? (
        <StreamPanel key={id} chunks={chunks} options={options} />
      ) : (
        // A new key per section starts each one at the top.
        <Screen key={id}>
          <Markdown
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

function StreamPanel({ chunks, options = PARSER_OPTIONS }: { chunks: readonly string[]; options?: ParserOptions }) {
  const session = useMarkdownSession()
  const [state, setState] = useState<{ index: number; running: boolean }>({ index: 0, running: false })

  useEffect(() => {
    if (!state.running) return
    if (state.index >= chunks.length) {
      setState((current) => ({ ...current, running: false }))
      session.setIsStreaming(false)
      return
    }
    const timer = setTimeout(() => {
      session.getSession().append(chunks[state.index]!)
      setState((current) => ({ ...current, index: current.index + 1 }))
    }, 16)
    return () => clearTimeout(timer)
  }, [state, session, chunks])

  const start = useCallback(() => {
    session.clear()
    session.setIsStreaming(true)
    setState({ index: 0, running: true })
  }, [session])

  const done = state.index >= chunks.length && !state.running
  return (
    <Screen
      header={
        <View layout={{ flexDirection: 'row', gap: 8, padding: 16, alignItems: 'center' }}>
          <Button title={state.running ? 'Streaming…' : 'Start stream'} onPress={start} />
          <Status>{`stream ${done ? 'done' : state.running ? 'running' : 'idle'} chunks=${state.index}/${chunks.length}`}</Status>
        </View>
      }
    >
      <MarkdownStream
        session={session}
        streaming={state.running}
        options={options}
        plugins={EDGE_PLUGINS}
        definitionLists
        updateStrategy="raf"
      />
    </Screen>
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
  const [summary, setSummary] = useState('bench idle')
  const startRef = useRef(0)
  const samples = useRef({ parseMs: 0, mount: [] as number[], append: [] as number[] })

  const run = useCallback((id: BenchCase) => {
    const { doc, math } = BENCH_CASES[id]
    const t0 = performance.now()
    for (let i = 0; i < PARSE_RUNS; i += 1) parseMarkdownWithOptions(doc, { gfm: true, math, sourceOffsets: false })
    samples.current = { parseMs: (performance.now() - t0) / PARSE_RUNS, mount: [], append: [] }
    setSummary(`bench ${id} running`)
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
    const ms = (value: number) => value.toFixed(1)
    setSummary(
      `bench ${state.id} parse_ms=${samples.current.parseMs.toFixed(2)} mount_cold=${ms(mount[0] ?? 0)} mount_p50=${ms(quantile(mount.slice(1), 0.5))} mount_p90=${ms(quantile(mount.slice(1), 0.9))} append_p50=${ms(quantile(append, 0.5))} append_p90=${ms(quantile(append, 0.9))}`,
    )
    setState({ kind: 'idle' })
  }, [state])

  const active = state.kind === 'idle' ? null : BENCH_CASES[state.id]
  return (
    <Screen
      header={
        <View layout={{ gap: 8, padding: 16 }}>
          <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(Object.keys(BENCH_CASES) as BenchCase[]).map((id) => (
              <Button key={id} title={`Bench ${id}`} onPress={() => run(id)} />
            ))}
          </View>
          <Status>{summary}</Status>
        </View>
      }
    >
      {active && state.kind !== 'idle' ? (
        // A new key per run mounts the document from nothing.
        <RenderProbe key={state.run} onCommit={onCommit}>
          <Markdown options={{ gfm: true, math: active.math }}>
            {state.kind === 'mount' ? active.doc : `${active.doc}\n\nOne more paragraph appended.`}
          </Markdown>
        </RenderProbe>
      ) : null}
    </Screen>
  )
}

export function VirtualizedScreen() {
  const doc = useMemo(() => Array.from({ length: 40 }, (_, i) => `## Section ${i + 1}\n\n${COMPLEX_MARKDOWN.slice(0, 600)}`).join('\n\n'), [])
  return (
    <View layout={{ flex: 1, padding: 16 }}>
      <Status>virtualized List document</Status>
      <Markdown virtualize options={PARSER_OPTIONS}>{doc}</Markdown>
    </View>
  )
}

