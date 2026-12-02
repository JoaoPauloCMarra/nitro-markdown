import { useMemo, type ReactNode } from 'react'
import { ScrollView, ScrollViewContent, TapGestureRecognizer, Text, View } from 'nitro-ui-renderer'

export const colors = {
  background: '#ffffff',
  surface: '#f8fafc',
  border: '#e2e8f0',
  text: '#0f172a',
  muted: '#64748b',
  accent: '#2563eb',
}

/** A tap recognizer that keeps its identity while `onTap` does. */
export function useTap(onTap: () => void): TapGestureRecognizer {
  return useMemo(() => {
    const tap = new TapGestureRecognizer()
    tap.onTap = onTap
    return tap
  }, [onTap])
}

export function Button({ title, onPress, active = false }: { title: string; onPress: () => void; active?: boolean }) {
  const tap = useTap(onPress)
  return (
    <View
      gestureRecognizers={[tap]}
      layout={{ paddingVertical: 8, paddingHorizontal: 12 }}
      style={{ background: active ? colors.accent : colors.surface, cornerRadius: 8, borderColor: colors.border }}
    >
      <Text color={active ? '#ffffff' : colors.text} fontSize={14} fontWeight="semibold">
        {title}
      </Text>
    </View>
  )
}

/** A status line that tests read through accessibility. */
export function Status({ children }: { children: string }) {
  return (
    <Text color={colors.muted} fontSize={13}>
      {children}
    </Text>
  )
}

export function Screen({ children, header }: { children: ReactNode; header?: ReactNode }) {
  return (
    <View layout={{ flex: 1 }}>
      {header}
      <ScrollView contentInsetAdjustmentBehavior="never">
        <ScrollViewContent layout={{ padding: 16, paddingBottom: 48 }}>{children}</ScrollViewContent>
      </ScrollView>
    </View>
  )
}
