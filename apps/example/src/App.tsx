import { useCallback, useState, type FC } from 'react'
import {
  ScrollView,
  ScrollViewContent,
  Text,
  View,
  useSafeAreaInsets,
  type ColorValue,
  type LinearGradientBackground,
} from 'nitro-ui-renderer'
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
import {
  BAR_LIGHTS,
  Button,
  Enter,
  HERO_LIGHTS,
  Label,
  MeshField,
  SHEET_OVERLAP,
  Sheet,
  Tag,
  Type,
  palette,
  usePress,
} from './ui'

/** How a tile of the index is filled. The set walks the whole palette, from the lightest step to the ground. */
type Tone = 'light' | 'glow' | 'iris' | 'royal' | 'navy'

const DEMOS = [
  { title: 'Render', note: 'a full document', code: '<Markdown />', tone: 'light', Screen: RenderScreen },
  { title: 'Styles', note: 'theme and styles', code: '<Markdown theme styles />', tone: 'royal', Screen: StylesScreen },
  { title: 'Custom', note: 'renderers', code: '<Markdown renderers />', tone: 'navy', Screen: CustomScreen },
  { title: 'Math', note: 'TeX in text', code: '<Markdown options={{ math }} />', tone: 'navy', Screen: MathScreen },
  { title: 'Edge', note: `${EDGE_SECTIONS.length} pages of cases`, code: '<Markdown plugins options />', tone: 'iris', Screen: EdgeScreen },
  { title: 'Stream', note: 'follows like a chat', code: '<MarkdownStream />', tone: 'glow', Screen: StreamScreen },
  { title: 'List', note: 'a native list', code: '<Markdown virtualize />', tone: 'navy', Screen: VirtualizedScreen },
  { title: 'Bench', note: 'mount and append', code: 'mount and append, 10 runs', tone: 'royal', Screen: BenchScreen },
] as const satisfies readonly { title: string; note: string; code: string; tone: Tone; Screen: FC }[]

const gradient = (from: string, to: string): LinearGradientBackground => ({
  type: 'linear-gradient',
  colors: [from, to],
  start: { x: 0, y: 0 },
  end: { x: 1, y: 1 },
})

const TONES: Record<Tone, { fill: ColorValue | LinearGradientBackground; ink: ColorValue; note: ColorValue }> = {
  // The light tile stays light to its far corner, so its dark text keeps its contrast.
  light: { fill: gradient('#cfd2f8', palette.periwinkle), ink: palette.ink, note: palette.navy },
  glow: { fill: gradient(palette.iris, palette.royal), ink: palette.text, note: palette.text },
  iris: { fill: palette.iris, ink: palette.text, note: palette.text },
  royal: { fill: palette.royal, ink: palette.text, note: palette.periwinkle },
  navy: { fill: palette.navy, ink: palette.text, note: palette.muted },
}

/** Where the app is: its index of demos, or one demo. */
type Route = { kind: 'index' } | { kind: 'demo'; index: number }

const twoDigits = (value: number) => String(value).padStart(2, '0')

export function App() {
  const [route, setRoute] = useState<Route>({ kind: 'index' })
  const open = useCallback((index: number) => setRoute({ kind: 'demo', index }), [])
  const close = useCallback(() => setRoute({ kind: 'index' }), [])
  return (
    <View layout={{ flex: 1 }} style={{ background: palette.ink }}>
      {route.kind === 'index' ? <Index onOpen={open} /> : <Demo index={route.index} onOpen={open} onClose={close} />}
    </View>
  )
}

/** The front page: the field, the name, and one tile per demo. */
function Index({ onOpen }: { onOpen: (index: number) => void }) {
  const insets = useSafeAreaInsets()
  return (
    <View layout={{ flex: 1 }}>
      <MeshField
        lights={HERO_LIGHTS}
        fade="ground"
        layout={{ gap: 64, paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 22 }}
      >
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Label layout={{ flex: 1 }}>Example app</Label>
          <Tag>NitroUI</Tag>
        </View>
        <Enter layout={{ gap: 10 }}>
          <Type size={56} weight={900} lineHeight={56}>{'Native\nMarkdown'}</Type>
          <Type size={13} color={palette.periwinkle} mono>{`nitro-markdown, ${DEMOS.length} demos`}</Type>
        </Enter>
      </MeshField>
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
              <Tile index={index} title={demo.title} note={demo.note} tone={demo.tone} onOpen={onOpen} />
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
  tone,
  onOpen,
}: {
  index: number
  title: string
  note: string
  tone: Tone
  onOpen: (index: number) => void
}) {
  const { ref, tap } = usePress(useCallback(() => onOpen(index), [onOpen, index]))
  const { fill, ink, note: noteColor } = TONES[tone]
  return (
    <View
      ref={ref}
      gestureRecognizers={[tap]}
      layout={{ height: index === 0 ? 116 : 100, padding: 14, justifyContent: 'space-between' }}
      style={{ background: fill, cornerRadius: 22 }}
    >
      <View layout={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text color={noteColor} fontSize={12} fontWeight="semibold" layout={{ flex: 1 }}>{twoDigits(index + 1)}</Text>
        <Text color={ink} fontSize={16} fontWeight="bold">↗</Text>
      </View>
      <View>
        <Text color={ink} fontSize={index === 0 ? 28 : 22} fontWeight="bold">{title}</Text>
        <Text color={noteColor} fontSize={12} numberOfLines={1}>{note}</Text>
      </View>
    </View>
  )
}

/** One demo: a lit title bar with the way back and the neighbors, and the demo on a sheet over it. */
function Demo({ index, onOpen, onClose }: { index: number; onOpen: (index: number) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets()
  const demo = DEMOS[index]!
  const Active = demo.Screen
  const step = (by: number) => onOpen((index + by + DEMOS.length) % DEMOS.length)
  return (
    <View layout={{ flex: 1, paddingBottom: insets.bottom }}>
      <MeshField
        lights={BAR_LIGHTS}
        fade="veil"
        layout={{ gap: 14, paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 18 + SHEET_OVERLAP }}
      >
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
      </MeshField>
      <Sheet>
        {/* A new key per demo plays the entry again. */}
        <Enter key={index} layout={{ flex: 1 }}>
          <Active />
        </Enter>
      </Sheet>
    </View>
  )
}
