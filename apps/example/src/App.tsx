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
import { Button, colors } from './ui'

const TABS = [
  { id: 'render', title: 'Render', Screen: RenderScreen },
  { id: 'styles', title: 'Styles', Screen: StylesScreen },
  { id: 'custom', title: 'Custom', Screen: CustomScreen },
  { id: 'math', title: 'Math', Screen: MathScreen },
  { id: 'edge', title: 'Edge', Screen: EdgeScreen },
  { id: 'stream', title: 'Stream', Screen: StreamScreen },
  { id: 'list', title: 'List', Screen: VirtualizedScreen },
  { id: 'bench', title: 'Bench', Screen: BenchScreen },
] as const satisfies readonly { id: string; title: string; Screen: FC }[]

type TabId = (typeof TABS)[number]['id']

export function App() {
  const insets = useSafeAreaInsets()
  const [tab, setTab] = useState<TabId>('render')
  const Active = TABS.find((entry) => entry.id === tab)!.Screen
  return (
    <View layout={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom }} style={{ background: colors.background }}>
      <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 8 }} style={{ background: colors.surface }}>
        {TABS.map((entry) => (
          <Button key={entry.id} title={entry.title} active={entry.id === tab} onPress={() => setTab(entry.id)} />
        ))}
      </View>
      <Active />
    </View>
  )
}
