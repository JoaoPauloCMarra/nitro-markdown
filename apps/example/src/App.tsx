import { useCallback, useMemo, useState, type FC } from 'react'
import { ScrollView, ScrollViewContent, Text, View, useSafeAreaInsets } from 'nitro-ui-renderer'
import { EDGE_SECTIONS } from './edge-cases'
import {
  BenchScreen,
  CustomScreen,
  EdgeScreen,
  MathScreen,
  RenderScreen,
  StreamScreen,
  StylesScreen,
  VirtualizedScreen,
} from './screens'
import { Backdrop, Button, Enter, HoldBackdrop, Label, Sheet, Tag, Type, glass, palette, usePress, type GlassTint } from './ui'

const DEMOS = [
  { title: 'Render', note: 'a full document', code: '<Markdown />', tint: 'light', Screen: RenderScreen },
  { title: 'Styles', note: 'theme and styles', code: '<Markdown theme styles />', tint: 'royal', Screen: StylesScreen },
  { title: 'Custom', note: 'renderers', code: '<Markdown renderers />', tint: 'clear', Screen: CustomScreen },
  { title: 'Math', note: 'TeX in text', code: '<Markdown options={{ math }} />', tint: 'clear', Screen: MathScreen },
  { title: 'Edge', note: `${EDGE_SECTIONS.length} pages of cases`, code: '<Markdown plugins options />', tint: 'iris', Screen: EdgeScreen },
  { title: 'Stream', note: 'follows like a chat', code: '<MarkdownStream />', tint: 'iris', Screen: StreamScreen },
  { title: 'List', note: 'a native list', code: '<Markdown virtualize />', tint: 'clear', Screen: VirtualizedScreen },
  { title: 'Bench', note: 'mount and append', code: 'mount and append, 20 runs', tint: 'royal', Screen: BenchScreen },
] as const satisfies readonly { title: string; note: string; code: string; tint: GlassTint; Screen: FC }[]

/** Where the app is: its index of demos, or one demo. */
type Route = { kind: 'index' } | { kind: 'demo'; index: number }

const twoDigits = (value: number) => String(value).padStart(2, '0')

export function App() {
  const [route, setRoute] = useState<Route>({ kind: 'index' })
  const open = useCallback((index: number) => setRoute({ kind: 'demo', index }), [])
  const close = useCallback(() => setRoute({ kind: 'index' }), [])
  const [still, setStill] = useState(false)
  return (
    <HoldBackdrop value={setStill}>
      <View layout={{ flex: 1 }} style={{ background: palette.ink }}>
        <Backdrop still={still} />
        {route.kind === 'index' ? <Index onOpen={open} /> : <Demo index={route.index} onOpen={open} onClose={close} />}
      </View>
    </HoldBackdrop>
  )
}

/** The front page: the name over the lights, and one pane of glass per demo. */
function Index({ onOpen }: { onOpen: (index: number) => void }) {
  const insets = useSafeAreaInsets()
  return (
    <View layout={{ flex: 1 }}>
      <View layout={{ gap: 64, paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 22 }}>
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Label layout={{ flex: 1 }}>Example app</Label>
          <Tag>NitroUI</Tag>
        </View>
        <Enter layout={{ gap: 10 }}>
          <Type size={56} weight={900} lineHeight={56}>{'Native\nMarkdown'}</Type>
          <Type size={13} color={palette.text} mono>{`nitro-markdown, ${DEMOS.length} demos`}</Type>
        </Enter>
      </View>
      <ScrollView contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false}>
        <ScrollViewContent
          layout={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, paddingHorizontal: 16, paddingBottom: insets.bottom + 16 }}
        >
          {DEMOS.map((demo, index) => (
            <Enter
              key={demo.title}
              delaySeconds={0.08 + index * 0.045}
              // The first and the last tile take a row. The others share rows two by two.
              layout={{ width: index === 0 || index === DEMOS.length - 1 ? '100%' : '48.5%' }}
            >
              <Tile index={index} title={demo.title} note={demo.note} tint={demo.tint} onOpen={onOpen} />
            </Enter>
          ))}
        </ScrollViewContent>
      </ScrollView>
    </View>
  )
}

function Tile({
  index,
  title,
  note,
  tint,
  onOpen,
}: {
  index: number
  title: string
  note: string
  tint: GlassTint
  onOpen: (index: number) => void
}) {
  const { ref, tap } = usePress(useCallback(() => onOpen(index), [onOpen, index]))
  const style = useMemo(() => glass(tint, 24), [tint])
  // Only the light pane is bright enough for dark text.
  const ink = tint === 'light' ? palette.ink : palette.text
  const quiet = tint === 'light' ? palette.navy : 'rgba(244, 245, 255, 0.72)'
  return (
    <View
      ref={ref}
      gestureRecognizers={[tap]}
      layout={{ height: index === 0 ? 116 : 100, padding: 14, borderWidth: 1, justifyContent: 'space-between' }}
      style={style}
    >
      <View layout={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text color={quiet} fontSize={12} fontWeight="semibold" layout={{ flex: 1 }}>{twoDigits(index + 1)}</Text>
        <Text color={ink} fontSize={16} fontWeight="bold">↗</Text>
      </View>
      <View>
        <Text color={ink} fontSize={index === 0 ? 28 : 22} fontWeight="bold">{title}</Text>
        <Text color={quiet} fontSize={12} numberOfLines={1}>{note}</Text>
      </View>
    </View>
  )
}

/** One demo: a title bar over the lights with the way back and the neighbors, and the demo on a sheet of dark glass. */
function Demo({ index, onOpen, onClose }: { index: number; onOpen: (index: number) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets()
  const demo = DEMOS[index]!
  const Active = demo.Screen
  const step = (by: number) => onOpen((index + by + DEMOS.length) % DEMOS.length)
  return (
    <View layout={{ flex: 1 }}>
      <View layout={{ gap: 14, paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 18 }}>
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Button title="Index" onPress={onClose} />
          <Label layout={{ flex: 1, marginLeft: 8 }}>{`${twoDigits(index + 1)}/${twoDigits(DEMOS.length)}`}</Label>
          <Button title="←" onPress={() => step(-1)} />
          <Button title="→" onPress={() => step(1)} />
        </View>
        <View layout={{ gap: 2 }}>
          <Type size={36} weight={900}>{demo.title}</Type>
          <Type size={12} color={palette.text} mono>{demo.code}</Type>
        </View>
      </View>
      <Sheet>
        {/* A new key per demo plays the entry again. */}
        <Enter key={index} layout={{ flex: 1 }}>
          <Active />
        </Enter>
      </Sheet>
    </View>
  )
}
