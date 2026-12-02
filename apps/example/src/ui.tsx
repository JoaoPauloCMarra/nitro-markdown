import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import {
  AnimationCurve,
  ScrollView,
  ScrollViewContent,
  TapGestureRecognizer,
  Text,
  View,
  processColor,
  type Animator,
  type LinearGradientBackground,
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
  /** Line height in points, for a title of two lines. */
  lineHeight?: number
  layout?: ViewProps['layout']
}

/** Display and monospaced text, drawn by the text view of the package. */
export function Type({ children, size, weight = 400, color = palette.text, mono = false, align = 'left', lineHeight, layout }: TypeProps) {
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
  return <MarkdownTextView runs={runs} textAlign={align} {...(lineHeight === undefined ? {} : { lineHeight })} accessibilityText={children} layout={layout} />
}

export function Label({ children, layout }: { children: string; layout?: ViewProps['layout'] }) {
  return (
    <Type size={12} weight={500} color={palette.periwinkle} mono layout={layout}>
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

const PILL_LAYOUT = { paddingVertical: 10, paddingHorizontal: 15 } as const

/**
 * A tap that answers the finger: the view dips and springs back, then the
 * action runs. The spring is native, so it does not wait for the render that
 * the action starts.
 */
export function usePress(onPress: () => void) {
  const ref = useRef<ViewRef>(null)
  const tap = useTap(
    useCallback(() => {
      const view = ref.current
      if (view) {
        view.setScale(0.94, 0.94, 1)
        view.animateSpring(0.4, 0.55, () => view.setScale(1, 1, 1)).startAnimation()
      }
      onPress()
    }, [onPress]),
  )
  return { ref, tap }
}

/** Fades and lifts its content into place when it mounts, after `delaySeconds`. */
export function Enter({
  children,
  delaySeconds = 0,
  layout,
}: {
  children: ReactNode
  delaySeconds?: number
  layout?: ViewProps['layout']
}) {
  const ref = useRef<ViewRef>(null)
  // The start pose is set here and not in `style`: a later render would apply
  // a `style` again and hide the content.
  useLayoutEffect(() => {
    const view = ref.current
    if (!view) return
    view.opacity = 0
    view.setTranslation(0, 16, 0)
    const animator = view.animate(0.45, AnimationCurve.EaseOut, () => {
      view.opacity = 1
      view.setTranslation(0, 0, 0)
    })
    animator.startAnimation(delaySeconds)
    return () => animator.stopAnimation(true)
  }, [delaySeconds])
  return (
    <View ref={ref} layout={layout}>
      {children}
    </View>
  )
}

/** What to do on a screen that shows nothing yet. */
export function Hint({ children }: { children: string }) {
  return (
    <Text color={palette.muted} fontSize={15} lineHeight={22} layout={{ marginTop: 16 }}>
      {children}
    </Text>
  )
}

/**
 * A pill. The light fill is for the one action that starts the demo and for
 * the selected pill of a group; every other pill is a quiet indigo.
 */
export function Button({ title, onPress, active = false }: { title: string; onPress: () => void; active?: boolean }) {
  const { ref, tap } = usePress(onPress)
  return (
    <View
      ref={ref}
      gestureRecognizers={[tap]}
      layout={PILL_LAYOUT}
      style={{ background: active ? palette.periwinkle : palette.royal, cornerRadius: 19 }}
    >
      <Text color={active ? palette.ink : palette.text} fontSize={12} fontWeight="semibold">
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
      <Label layout={{ width: 64 }}>{label}</Label>
      <Text color={palette.text} fontSize={14} fontWeight="semibold" textAlign="end" layout={{ flex: 1 }}>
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
  /** The blur and the spread of the shadow, in points: how far the light reaches. */
  glow: number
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
const Blob = memo(function Blob({ color, left, top, to, seconds, glow }: BlobProps) {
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
        boxShadow: [{ offsetX: 0, offsetY: BLOB_LIFT, blurRadius: glow, spreadDistance: glow, color }],
      }}
    />
  )
})

const GROUND_FADE: LinearGradientBackground = {
  type: 'linear-gradient',
  colors: ['rgba(21, 23, 53, 0)', 'rgba(21, 23, 53, 0.25)', palette.ink],
  locations: [0, 0.6, 1],
}

/** The lights behind the title bar of a demo. */
export const BAR_LIGHTS: readonly BlobProps[] = [
  { color: palette.royal, left: '10%', top: 130, glow: 90, to: { x: 110, y: -70, opacity: 0.65 }, seconds: 11 },
  { color: palette.iris, left: '50%', top: 10, glow: 90, to: { x: -90, y: 70, opacity: 1 }, seconds: 13 },
  { color: palette.periwinkle, left: '86%', top: 24, glow: 90, to: { x: -90, y: 44, opacity: 0.55 }, seconds: 9 },
]

/** The lights of the index: the same three, larger, over a field about 400 points tall. */
export const HERO_LIGHTS: readonly BlobProps[] = [
  { color: palette.royal, left: '40%', top: 340, glow: 150, to: { x: -110, y: -70, opacity: 0.7 }, seconds: 13 },
  { color: palette.iris, left: '20%', top: 30, glow: 120, to: { x: 100, y: 130, opacity: 1 }, seconds: 16 },
  { color: palette.periwinkle, left: '96%', top: 220, glow: 110, to: { x: -120, y: -120, opacity: 0.7 }, seconds: 11 },
]

/**
 * A field from edge to edge and under the status bar: three lights in shades
 * of the palette that drift, and a gradient that fades the lower edge into the
 * ground.
 */
export function MeshField({
  children,
  lights,
  fade,
  layout,
}: {
  children: ReactNode
  lights: readonly BlobProps[]
  /** `ground`: the lower edge fades into the ground. `veil`: an even veil, for a field that a sheet covers. */
  fade: 'ground' | 'veil'
  layout?: ViewProps['layout']
}) {
  return (
    <View layout={{ overflow: 'hidden' }} style={{ background: palette.ink }}>
      {lights.map((light) => (
        <Blob key={light.color} {...light} />
      ))}
      <View
        isUserInteractionEnabled={false}
        layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        style={{ background: fade === 'ground' ? GROUND_FADE : 'rgba(21, 23, 53, 0.3)' }}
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


/** The controls and the readout of a demo, on a raised card. */
export function Controls({ children }: { children: ReactNode }) {
  return (
    <View
      layout={{ gap: 12, marginHorizontal: 16, marginTop: 16, padding: 14 }}
      style={{ background: palette.navy, cornerRadius: 20 }}
    >
      {children}
    </View>
  )
}

/** The ground of a demo: it comes up over the lit title bar with round top corners. */
export function Sheet({ children }: { children: ReactNode }) {
  return (
    <View
      layout={{ flex: 1, marginTop: -SHEET_OVERLAP, overflow: 'hidden' }}
      style={{ background: palette.ink, cornerRadius: 28, maskedCorners: ['topLeft', 'topRight'] }}
    >
      {children}
    </View>
  )
}

/** How far the sheet of a demo comes up over the title bar. The bar keeps this much room under its text. */
export const SHEET_OVERLAP = 28

export function PillRow({ children }: { children: ReactNode }) {
  return <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
}
