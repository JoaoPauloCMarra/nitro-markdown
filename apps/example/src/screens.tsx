import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Text, View } from 'nitro-ui-renderer'
import {
  Markdown,
  MarkdownStream,
  darkMarkdownTheme,
  parseMarkdown,
  parseMarkdownWithOptions,
  useMarkdownSession,
  type CustomRenderers,
  type MarkdownParseCompleteResult,
  type NodeStyleOverrides,
} from 'nitro-markdown'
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

function StreamPanel({ chunks }: { chunks: readonly string[] }) {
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
      <MarkdownStream session={session} streaming={state.running} options={PARSER_OPTIONS} updateStrategy="raf" />
    </Screen>
  )
}

type BenchResult = { parseMs: number; parsePerDocMs: number; renderMs: number; rerenderMs: number }

function RenderProbe({ onCommit, children }: { onCommit: () => void; children: ReactNode }) {
  useLayoutEffect(() => {
    onCommit()
  })
  return <>{children}</>
}

const BENCH_RUNS = 20

export function BenchScreen() {
  const [result, setResult] = useState<BenchResult | null>(null)
  const [phase, setPhase] = useState<'idle' | 'render' | 'rerender'>('idle')
  const startRef = useRef(0)
  const parseRef = useRef({ parseMs: 0, parsePerDocMs: 0 })
  const renderMsRef = useRef(0)
  const [doc, setDoc] = useState('')

  const run = useCallback(() => {
    const t0 = performance.now()
    for (let i = 0; i < BENCH_RUNS; i += 1) parseMarkdownWithOptions(COMPLEX_MARKDOWN, { ...PARSER_OPTIONS, sourceOffsets: false })
    const parseMs = performance.now() - t0
    parseRef.current = { parseMs, parsePerDocMs: parseMs / BENCH_RUNS }
    setResult(null)
    setDoc('')
    startRef.current = performance.now()
    setPhase('render')
    setDoc(COMPLEX_MARKDOWN)
  }, [])

  const onCommit = useCallback(() => {
    if (phase === 'render' && doc === COMPLEX_MARKDOWN) {
      renderMsRef.current = performance.now() - startRef.current
      startRef.current = performance.now()
      setPhase('rerender')
      setDoc(`${COMPLEX_MARKDOWN}\n\nOne more paragraph appended.`)
    } else if (phase === 'rerender' && doc !== COMPLEX_MARKDOWN) {
      const rerenderMs = performance.now() - startRef.current
      setPhase('idle')
      setResult({ ...parseRef.current, renderMs: renderMsRef.current, rerenderMs })
    }
  }, [phase, doc])

  const summary = result
    ? `bench parse_avg_ms=${result.parsePerDocMs.toFixed(2)} first_render_ms=${result.renderMs.toFixed(1)} append_rerender_ms=${result.rerenderMs.toFixed(1)}`
    : `bench ${phase}`
  return (
    <Screen
      header={
        <View layout={{ flexDirection: 'row', gap: 8, padding: 16, alignItems: 'center' }}>
          <Button title="Run bench" onPress={run} />
          <View layout={{ flex: 1 }}>
            <Status>{summary}</Status>
          </View>
        </View>
      }
    >
      <Status>{`doc chars=${COMPLEX_MARKDOWN.length} blocks=${parseMarkdown(COMPLEX_MARKDOWN).children?.length ?? 0}`}</Status>
      {doc ? (
        <RenderProbe onCommit={onCommit}>
          <Markdown options={PARSER_OPTIONS}>{doc}</Markdown>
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

