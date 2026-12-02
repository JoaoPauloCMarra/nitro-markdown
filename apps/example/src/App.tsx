import { useState, type FC } from 'react'
import { View, useSafeAreaInsets } from 'nitro-ui-renderer'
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
import { Button, Divider, Label, MeshField, PillRow, Tag, Type, palette } from './ui'

const TABS = [
  { id: 'render', title: 'Render', code: '<Markdown />', Screen: RenderScreen },
  { id: 'styles', title: 'Styles', code: '<Markdown theme styles />', Screen: StylesScreen },
  { id: 'custom', title: 'Custom', code: '<Markdown renderers />', Screen: CustomScreen },
  { id: 'math', title: 'Math', code: '<Markdown options={{ math }} />', Screen: MathScreen },
  { id: 'edge', title: 'Edge', code: '<Markdown plugins options />', Screen: EdgeScreen },
  { id: 'stream', title: 'Stream', code: '<MarkdownStream />', Screen: StreamScreen },
  { id: 'list', title: 'List', code: '<Markdown virtualize />', Screen: VirtualizedScreen },
  { id: 'bench', title: 'Bench', code: 'mount and append, 10 runs', Screen: BenchScreen },
] as const satisfies readonly { id: string; title: string; code: string; Screen: FC }[]

type TabId = (typeof TABS)[number]['id']

const twoDigits = (value: number) => String(value).padStart(2, '0')

export function App() {
  const insets = useSafeAreaInsets()
  const [tab, setTab] = useState<TabId>('render')
  const index = TABS.findIndex((entry) => entry.id === tab)
  const active = TABS[index]!
  const Active = active.Screen
  return (
    <View layout={{ flex: 1, paddingBottom: insets.bottom }} style={{ background: palette.ink }}>
      <MeshField layout={{ gap: 20, paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: 28 }}>
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Label layout={{ flex: 1 }}>{`${twoDigits(index + 1)}/${twoDigits(TABS.length)}`}</Label>
          <Tag>nitro-markdown</Tag>
        </View>
        <View layout={{ gap: 2 }}>
          <Type size={42} weight={900}>{active.title}</Type>
          <Type size={12} color={palette.periwinkle} mono>{active.code}</Type>
        </View>
      </MeshField>
      <View layout={{ gap: 12, paddingHorizontal: 16, paddingBottom: 12 }}>
        <PillRow>
          {TABS.map((entry) => (
            <Button key={entry.id} title={entry.title} active={entry.id === tab} onPress={() => setTab(entry.id)} />
          ))}
        </PillRow>
        <Divider />
      </View>
      <Active />
    </View>
  )
}
