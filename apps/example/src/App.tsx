import { useCallback, useState, type FC } from 'react'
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
import { BAR_LIGHTS, Button, Enter, HERO_LIGHTS, Hairline, Label, MeshField, Tag, Type, palette, usePress } from './ui'

const DEMOS = [
  { title: 'Render', note: 'a full document', code: '<Markdown />', Screen: RenderScreen },
  { title: 'Styles', note: 'theme and styles', code: '<Markdown theme styles />', Screen: StylesScreen },
  { title: 'Custom', note: 'renderers', code: '<Markdown renderers />', Screen: CustomScreen },
  { title: 'Math', note: 'TeX in text', code: '<Markdown options={{ math }} />', Screen: MathScreen },
  { title: 'Edge', note: `${EDGE_SECTIONS.length} pages of cases`, code: '<Markdown plugins options />', Screen: EdgeScreen },
  { title: 'Stream', note: 'follows like a chat', code: '<MarkdownStream />', Screen: StreamScreen },
  { title: 'List', note: 'a native list', code: '<Markdown virtualize />', Screen: VirtualizedScreen },
  { title: 'Bench', note: 'mount and append', code: 'mount and append, 10 runs', Screen: BenchScreen },
] as const satisfies readonly { title: string; note: string; code: string; Screen: FC }[]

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

/** The front page: the field, the name, and the demos as numbered entries. */
function Index({ onOpen }: { onOpen: (index: number) => void }) {
  const insets = useSafeAreaInsets()
  return (
    <View layout={{ flex: 1 }}>
      <MeshField
        lights={HERO_LIGHTS}
        layout={{ gap: 180, paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 26 }}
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
        <ScrollViewContent layout={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 24 }}>
          <Hairline />
          {DEMOS.map((demo, index) => (
            <Enter key={demo.title} delaySeconds={0.08 + index * 0.045}>
              <IndexRow index={index} title={demo.title} note={demo.note} onOpen={onOpen} />
            </Enter>
          ))}
        </ScrollViewContent>
      </ScrollView>
    </View>
  )
}

function IndexRow({
  index,
  title,
  note,
  onOpen,
}: {
  index: number
  title: string
  note: string
  onOpen: (index: number) => void
}) {
  const { ref, tap } = usePress(useCallback(() => onOpen(index), [onOpen, index]))
  return (
    <View>
      <View ref={ref} gestureRecognizers={[tap]} layout={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13 }}>
        <Type size={12} weight={500} color={palette.muted} mono layout={{ width: 26 }}>{twoDigits(index + 1)}</Type>
        <Text color={palette.text} fontSize={24} fontWeight="bold" layout={{ flex: 1 }}>{title}</Text>
        <Type size={11} color={palette.muted} mono align="right" layout={{ width: 150 }}>{note}</Type>
      </View>
      <Hairline />
    </View>
  )
}

/** One demo under a short title bar: back to the index, the place in the set, and the neighbors. */
function Demo({ index, onOpen, onClose }: { index: number; onOpen: (index: number) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets()
  const demo = DEMOS[index]!
  const Active = demo.Screen
  const step = (by: number) => onOpen((index + by + DEMOS.length) % DEMOS.length)
  return (
    <View layout={{ flex: 1, paddingBottom: insets.bottom }}>
      <MeshField lights={BAR_LIGHTS} layout={{ gap: 14, paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 20 }}>
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Button title="Index" onPress={onClose} />
          <Label layout={{ flex: 1, marginLeft: 8 }}>{`${twoDigits(index + 1)}/${twoDigits(DEMOS.length)}`}</Label>
          <Button title="←" onPress={() => step(-1)} />
          <Button title="→" onPress={() => step(1)} />
        </View>
        <View layout={{ gap: 2 }}>
          <Type size={36} weight={900}>{demo.title}</Type>
          <Type size={12} color={palette.periwinkle} mono>{demo.code}</Type>
        </View>
      </MeshField>
      {/* A new key per demo plays the entry again. */}
      <Enter key={index} layout={{ flex: 1 }}>
        <Active />
      </Enter>
    </View>
  )
}
