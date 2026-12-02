import { memo, useEffect, useMemo, useRef, type ReactNode } from 'react'
import {
  AnimationCurve,
  ScrollView,
  ScrollViewContent,
  TapGestureRecognizer,
  Text,
  View,
  processColor,
  type Animator,
  type ViewProps,
  type ViewRef,
} from 'nitro-ui-renderer'
import { MarkdownTextView, baseTextAttributes, darkMarkdownTheme, plainTextBlock } from 'nitro-markdown'

/** The indigo ramp of the app, from the ground to the lightest ink. */
export const palette = {
  ink: '#151735',
  navy: '#1b1f4b',
  royal: '#3b3f8c',
  iris: '#6b6fd0',
  periwinkle: '#a8aef0',
  muted: '#9a9fd6',
  text: '#f4f5ff',
} as const

type PaletteColor = (typeof palette)[keyof typeof palette]

const TYPE_ATTRIBUTES = baseTextAttributes(darkMarkdownTheme)

type TypeProps = {
  children: string
  size: number
  /** 100 to 900. NitroUI `Text` stops at bold; this text view draws every weight. */
  weight?: number
  color?: PaletteColor
  mono?: boolean
  align?: 'left' | 'right'
  layout?: ViewProps['layout']
}

/** Display and monospaced text, drawn by the text view of the package. */
export function Type({ children, size, weight = 400, color = palette.text, mono = false, align = 'left', layout }: TypeProps) {
  const runs = useMemo(
    () =>
      plainTextBlock(children, {
        ...TYPE_ATTRIBUTES,
        color: processColor(color),
        fontSize: size,
        fontWeight: weight,
        monospace: mono,
      }).runs,
    [children, size, weight, color, mono],
  )
  return <MarkdownTextView runs={runs} textAlign={align} accessibilityText={children} layout={layout} />
}

export function Label({ children, layout }: { children: string; layout?: ViewProps['layout'] }) {
  return (
    <Type size={11} weight={500} color={palette.periwinkle} mono layout={layout}>
      {children.toUpperCase()}
    </Type>
  )
}

/** A tap recognizer that keeps its identity while `onTap` does. */
export function useTap(onTap: () => void): TapGestureRecognizer {
  return useMemo(() => {
    const tap = new TapGestureRecognizer()
    tap.onTap = onTap
    return tap
  }, [onTap])
}

const PILL_LAYOUT = { paddingVertical: 9, paddingHorizontal: 14, borderWidth: 1 } as const

/** An outlined pill. The active pill of a group is filled. */
export function Button({ title, onPress, active = false }: { title: string; onPress: () => void; active?: boolean }) {
  const tap = useTap(onPress)
  return (
    <View
      gestureRecognizers={[tap]}
      layout={PILL_LAYOUT}
      style={{
        background: active ? palette.periwinkle : palette.ink,
        borderColor: active ? palette.periwinkle : palette.royal,
        cornerRadius: 18,
      }}
    >
      <Text color={active ? palette.ink : palette.periwinkle} fontSize={12} fontWeight="semibold">
        {title.toUpperCase()}
      </Text>
    </View>
  )
}

/** An outlined tag that names what the screen shows. It takes no press. */
export function Tag({ children }: { children: string }) {
  return (
    <View layout={{ paddingVertical: 4, paddingHorizontal: 10, borderWidth: 1 }} style={{ background: 'rgba(21, 23, 53, 0.6)', borderColor: palette.periwinkle, cornerRadius: 12 }}>
      <Text color={palette.text} fontSize={10} fontWeight="semibold">
        {children.toUpperCase()}
      </Text>
    </View>
  )
}

/** A status row: the first word is the label, the rest is the value. The label and the value are two accessibility elements. */
export function Status({ children }: { children: string }) {
  const space = children.indexOf(' ')
  const label = space < 0 ? children : children.slice(0, space)
  const value = space < 0 ? '' : children.slice(space + 1)
  return (
    <View layout={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <Label layout={{ width: 96 }}>{label}</Label>
      <Text color={palette.text} fontSize={13} fontWeight="semibold" textAlign="end" layout={{ flex: 1 }}>
        {value}
      </Text>
    </View>
  )
}

type BlobPose = { x: number; y: number; opacity: number }

type BlobProps = {
  color: PaletteColor
  /** Where the blob starts: a percentage of the width of the field, and points from its top. */
  left: `${number}%`
  top: number
  /** The pose that the blob drifts to and back from. It starts with no offset. */
  to: BlobPose
  seconds: number
}

const BLOB_CORE = 24
// The disc sits this far above the field, where the field clips it, and casts its shadow down
// into the field. Only the blurred shadow shows, so the light has no hard edge.
const BLOB_LIFT = 400
const BLOB_REST: BlobPose = { x: 0, y: 0, opacity: 0.9 }

/**
 * One soft light of the mesh: a small disc whose blurred shadow is the glow.
 * It drifts between two poses with a native animation, so a frame costs no JS;
 * JS wakes once per leg to start the way back. It is memoized: a render of the
 * header would set the resting opacity again in the middle of a leg.
 */
const Blob = memo(function Blob({ color, left, top, to, seconds }: BlobProps) {
  const ref = useRef<ViewRef>(null)
  useEffect(() => {
    const view = ref.current
    if (!view) return
    let animator: Animator | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const drift = (pose: BlobPose, next: BlobPose) => {
      animator = view.animate(seconds, AnimationCurve.EaseInOut, () => {
        view.setTranslation(pose.x, pose.y, 0)
        view.opacity = pose.opacity
      })
      animator.startAnimation()
      timer = setTimeout(() => drift(next, pose), seconds * 1000)
    }
    drift(to, BLOB_REST)
    return () => {
      if (timer !== undefined) clearTimeout(timer)
      animator?.stopAnimation(true)
    }
  }, [to, seconds])
  return (
    <View
      ref={ref}
      isUserInteractionEnabled={false}
      layout={{ position: 'absolute', left, top: top - BLOB_LIFT, width: BLOB_CORE, height: BLOB_CORE }}
      style={{
        background: color,
        cornerRadius: BLOB_CORE / 2,
        opacity: BLOB_REST.opacity,
        boxShadow: [{ offsetX: 0, offsetY: BLOB_LIFT, blurRadius: 90, spreadDistance: 90, color }],
      }}
    />
  )
})

const BLOBS: readonly BlobProps[] = [
  { color: palette.royal, left: '10%', top: 130, to: { x: 110, y: -70, opacity: 0.65 }, seconds: 11 },
  { color: palette.iris, left: '50%', top: 10, to: { x: -90, y: 70, opacity: 1 }, seconds: 13 },
  { color: palette.periwinkle, left: '86%', top: 24, to: { x: -90, y: 44, opacity: 0.55 }, seconds: 9 },
]

/**
 * The field behind the header, from edge to edge and under the status bar:
 * three lights in shades of the palette that drift, and a gradient that fades
 * the lower edge into the ground.
 */
export function MeshField({ children, layout }: { children: ReactNode; layout?: ViewProps['layout'] }) {
  return (
    <View layout={{ overflow: 'hidden' }} style={{ background: palette.ink }}>
      {BLOBS.map((blob) => (
        <Blob key={blob.color} {...blob} />
      ))}
      <View
        isUserInteractionEnabled={false}
        layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        style={{
          background: {
            type: 'linear-gradient',
            colors: ['rgba(21, 23, 53, 0)', 'rgba(21, 23, 53, 0.25)', palette.ink],
            locations: [0, 0.6, 1],
          },
        }}
      />
      <View layout={layout}>{children}</View>
    </View>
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

export function Controls({ children }: { children: ReactNode }) {
  return <View layout={{ gap: 10, paddingHorizontal: 16, paddingBottom: 12 }}>{children}</View>
}

export function PillRow({ children }: { children: ReactNode }) {
  return <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
}
