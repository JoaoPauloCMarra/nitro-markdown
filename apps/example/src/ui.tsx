import { createContext, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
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

const PILL_LAYOUT = { paddingVertical: 9, paddingHorizontal: 14, borderWidth: 1 } as const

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
      style={useMemo(() => glass(active ? 'light' : 'clear', 19), [active])}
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
    <View layout={{ paddingVertical: 4, paddingHorizontal: 10, borderWidth: 1 }} style={useMemo(() => glass('clear', 12), [])}>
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

/** Where a form of the backdrop is on one stop of its path, as an offset from where it starts. */
type Pose = { x: number; y: number; opacity: number; rotate?: number; scale?: number }

/**
 * Moves a view from stop to stop of a closed path, without end. Each leg is
 * one native animation, so a frame costs no JS; JS wakes one time per leg to
 * start the next one. The first stop is where the view rests before it moves.
 * While `moving` is false the view stays where it is.
 */
function useDrift(path: readonly Pose[], secondsPerLeg: number, moving: boolean) {
  const ref = useRef<ViewRef>(null)
  useEffect(() => {
    const view = ref.current
    if (!view || !moving) return
    let animator: Animator | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const leg = (stop: number) => {
      const pose = path[stop % path.length]!
      animator = view.animate(secondsPerLeg, AnimationCurve.EaseInOut, () => {
        view.setTranslation(pose.x, pose.y, 0)
        if (pose.rotate !== undefined) view.setRotation(pose.rotate)
        if (pose.scale !== undefined) view.setScale(pose.scale, pose.scale, 1)
        view.opacity = pose.opacity
      })
      animator.startAnimation()
      timer = setTimeout(() => leg(stop + 1), secondsPerLeg * 1000)
    }
    leg(1)
    return () => {
      if (timer !== undefined) clearTimeout(timer)
      animator?.stopAnimation(true)
    }
  }, [path, secondsPerLeg, moving])
  return ref
}

type Place = { left: `${number}%`; top: number }

type LightProps = Place & {
  color: PaletteColor
  /** The blur and the spread of the shadow, in points: how far the light reaches. */
  glow: number
  /** Stops of the light. A light only moves and fades: see `LIGHT_LIFT`. */
  path: readonly Pick<Pose, 'x' | 'y' | 'opacity'>[]
  seconds: number
}

const LIGHT_CORE = 24
// The disc of a light sits this far above its place, which is more than the height of any screen,
// and casts its shadow down to it. Only the blurred shadow shows, so the light has no hard edge.
// A scale or a rotation would turn around the disc and throw the shadow off the screen.
const LIGHT_LIFT = 1400

/** A soft light: a small disc whose blurred shadow is the glow. */
const Light = memo(function Light({ color, left, top, glow, path, seconds, moving }: LightProps & { moving: boolean }) {
  const ref = useDrift(path, seconds, moving)
  return (
    <View
      ref={ref}
      layout={{ position: 'absolute', left, top: top - LIGHT_LIFT, width: LIGHT_CORE, height: LIGHT_CORE }}
      style={{
        background: color,
        cornerRadius: LIGHT_CORE / 2,
        opacity: path[0]!.opacity,
        boxShadow: [{ offsetX: 0, offsetY: LIGHT_LIFT, blurRadius: glow, spreadDistance: glow, color }],
      }}
    />
  )
})

type FormProps = Place & {
  width: number
  height: number
  /** A band has a fill that fades along its length. A ring has only an edge. */
  kind: 'band' | 'ring'
  path: readonly Pose[]
  seconds: number
}

const FORM_GLOW = 'rgba(168, 174, 240, 0.3)'
const BAND_CORE = 24

/**
 * A band of light or a ring, with no hard edge. NitroUI has no blur, so both
 * are made of blurred shadows.
 * - A ring is an empty circle with one shadow outside its edge and one inside.
 * - A band is the shadow of a thin bar. The bar is a child that sits far above
 *   the form and casts its shadow down to the center of the form, so a turn or
 *   a scale of the form moves the bar and not the shadow.
 */
const Form = memo(function Form({ left, top, width, height, kind, path, seconds, moving }: FormProps & { moving: boolean }) {
  const ref = useDrift(path, seconds, moving)
  const first = path[0]!
  const blur = Math.min(width, height) * (kind === 'ring' ? 0.14 : 0.4)
  return (
    <View
      ref={ref}
      layout={{ position: 'absolute', left, top, width, height }}
      style={{
        cornerRadius: Math.min(width, height) / 2,
        opacity: first.opacity,
        ...(first.rotate === undefined ? {} : { rotate: first.rotate }),
        ...(kind === 'ring'
          ? {
              boxShadow: [
                { offsetX: 0, offsetY: 0, blurRadius: blur, spreadDistance: 2, color: FORM_GLOW },
                { offsetX: 0, offsetY: 0, blurRadius: blur, spreadDistance: 2, color: FORM_GLOW, inset: true },
              ],
            }
          : {}),
      }}
    >
      {kind === 'band' ? (
        <View
          layout={{
            position: 'absolute',
            top: height / 2 - BAND_CORE / 2 - LIGHT_LIFT,
            left: blur,
            right: blur,
            height: BAND_CORE,
          }}
          style={{
            background: palette.periwinkle,
            cornerRadius: BAND_CORE / 2,
            boxShadow: [{ offsetX: 0, offsetY: LIGHT_LIFT, blurRadius: blur, spreadDistance: blur * 0.4, color: FORM_GLOW }],
          }}
        />
      ) : null}
    </View>
  )
})

// Each path is a loop of three or four stops that crosses a large part of the screen.
// The legs have different lengths in time, so the forms never come back to the same picture.
const LIGHTS: readonly LightProps[] = [
  { color: palette.iris, left: '14%', top: 60, glow: 150, seconds: 15,
    path: [{ x: 0, y: 0, opacity: 1 }, { x: 190, y: 120, opacity: 0.8 }, { x: 110, y: 330, opacity: 0.6 }, { x: -30, y: 170, opacity: 0.9 }] },
  { color: palette.periwinkle, left: '92%', top: 210, glow: 110, seconds: 12,
    path: [{ x: 0, y: 0, opacity: 0.6 }, { x: -210, y: -130, opacity: 0.4 }, { x: -260, y: 150, opacity: 0.65 }, { x: -70, y: 260, opacity: 0.45 }] },
  { color: palette.royal, left: '28%', top: 470, glow: 170, seconds: 17,
    path: [{ x: 0, y: 0, opacity: 0.75 }, { x: 180, y: -160, opacity: 0.9 }, { x: 230, y: 140, opacity: 0.6 }] },
  { color: palette.iris, left: '84%', top: 720, glow: 140, seconds: 14,
    path: [{ x: 0, y: 0, opacity: 0.85 }, { x: -240, y: -90, opacity: 0.6 }, { x: -170, y: -330, opacity: 0.8 }, { x: 20, y: -190, opacity: 0.55 }] },
  { color: palette.periwinkle, left: '8%', top: 800, glow: 90, seconds: 19,
    path: [{ x: 0, y: 0, opacity: 0.4 }, { x: 150, y: -210, opacity: 0.55 }, { x: 300, y: -40, opacity: 0.3 }] },
  { color: palette.royal, left: '60%', top: 20, glow: 130, seconds: 21,
    path: [{ x: 0, y: 0, opacity: 0.7 }, { x: -170, y: 230, opacity: 0.85 }, { x: 80, y: 420, opacity: 0.6 }, { x: 130, y: 150, opacity: 0.8 }] },
]

const FORMS: readonly FormProps[] = [
  { kind: 'band', left: '-30%', top: 180, width: 620, height: 150, seconds: 22,
    path: [{ x: 0, y: 0, opacity: 0.9, rotate: -24, scale: 1 }, { x: 60, y: 260, opacity: 0.6, rotate: -8, scale: 1.15 }, { x: -40, y: 470, opacity: 0.85, rotate: -30, scale: 0.9 }] },
  { kind: 'band', left: '-10%', top: 620, width: 560, height: 110, seconds: 26,
    path: [{ x: 0, y: 0, opacity: 0.7, rotate: 18, scale: 1 }, { x: -70, y: -280, opacity: 0.9, rotate: 34, scale: 1.2 }, { x: 50, y: -480, opacity: 0.5, rotate: 10, scale: 1 }] },
  { kind: 'ring', left: '46%', top: 90, width: 340, height: 340, seconds: 24,
    path: [{ x: 0, y: 0, opacity: 0.7, scale: 1 }, { x: -220, y: 240, opacity: 0.4, scale: 1.35 }, { x: -60, y: 470, opacity: 0.75, scale: 0.8 }] },
  { kind: 'ring', left: '-18%', top: 560, width: 220, height: 220, seconds: 18,
    path: [{ x: 0, y: 0, opacity: 0.5, scale: 1 }, { x: 230, y: -150, opacity: 0.8, scale: 1.3 }, { x: 290, y: 130, opacity: 0.45, scale: 0.9 }] },
]

/**
 * The ground of the app: lights in shades of the palette, bands of light and
 * rings that move slowly across the whole screen, under a veil that darkens
 * toward the bottom. It is mounted one time, behind every screen, so the
 * forms keep their course when the screen changes and the glass above always
 * has something to show. While `still` is true the forms stop where they are
 * and are hidden. Each form sets its own opacity on the native view, so the
 * forms are hidden through their parent.
 */
export const Backdrop = memo(function Backdrop({ still }: { still: boolean }) {
  return (
    <View
      isUserInteractionEnabled={false}
      layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' }}
      style={{ background: palette.ink }}
    >
      <View layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} style={{ opacity: still ? 0 : 1 }}>
        {LIGHTS.map((light, index) => (
          <Light key={index} {...light} moving={!still} />
        ))}
        {FORMS.map((form, index) => (
          <Form key={index} {...form} moving={!still} />
        ))}
      </View>
      <View
        layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        style={{
          background: {
            type: 'linear-gradient',
            colors: ['rgba(21, 23, 53, 0.1)', 'rgba(21, 23, 53, 0.5)'],
          },
        }}
      />
    </View>
  )
})

/**
 * Stops and hides the forms of the backdrop while it is called with true. The
 * Bench screen does this during a run: the forms move on the UI thread, and on
 * a Galaxy S24 Ultra a doc append took 38 ms with the still forms drawn and
 * 6 ms without them.
 */
export const HoldBackdrop = createContext<(still: boolean) => void>(() => {})

/** How a pane of glass is tinted. `clear` has no color of its own. */
export type GlassTint = 'clear' | 'light' | 'iris' | 'royal' | 'dark'

const GLASS_FILLS: Record<GlassTint, readonly [string, string]> = {
  clear: ['rgba(255, 255, 255, 0.14)', 'rgba(255, 255, 255, 0.05)'],
  light: ['rgba(207, 210, 248, 0.82)', 'rgba(168, 174, 240, 0.56)'],
  iris: ['rgba(168, 174, 240, 0.42)', 'rgba(107, 111, 208, 0.26)'],
  royal: ['rgba(107, 111, 208, 0.30)', 'rgba(59, 63, 140, 0.24)'],
  dark: ['rgba(21, 23, 53, 0.50)', 'rgba(21, 23, 53, 0.68)'],
}

const GLASS_EDGE = 'rgba(255, 255, 255, 0.22)'

/**
 * The look of glass without a blur, which NitroUI does not have: a fill that
 * lets the backdrop through and is lighter at its top left, a thin light edge,
 * and one bright line inside the top edge where the light catches.
 */
export const glass = (tint: GlassTint, cornerRadius: number): ViewProps['style'] => ({
  background: {
    type: 'linear-gradient',
    colors: [...GLASS_FILLS[tint]],
    start: { x: 0, y: 0 },
    end: { x: 1, y: 1 },
  },
  borderColor: GLASS_EDGE,
  cornerRadius,
  boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 0, spreadDistance: 0, color: 'rgba(255, 255, 255, 0.3)', inset: true }],
})

/** A pane of glass. Give it the layout of a card; its edge is one point wide. */
export function Glass({
  children,
  tint = 'clear',
  cornerRadius = 22,
  layout,
}: {
  children: ReactNode
  tint?: GlassTint
  cornerRadius?: number
  layout?: ViewProps['layout']
}) {
  const style = useMemo(() => glass(tint, cornerRadius), [tint, cornerRadius])
  return (
    <View layout={{ borderWidth: 1, ...layout }} style={style}>
      {children}
    </View>
  )
}

/** The controls and the readout of a demo, on a pane of glass. */
export function Controls({ children }: { children: ReactNode }) {
  return <Glass layout={{ gap: 12, marginHorizontal: 16, marginTop: 16, padding: 14 }}>{children}</Glass>
}

/** The ground of a demo: dark glass with round top corners, so the text on it stays easy to read. */
export function Sheet({ children }: { children: ReactNode }) {
  return (
    <View layout={{ flex: 1, borderWidth: 1, overflow: 'hidden' }} style={SHEET_STYLE}>
      {children}
    </View>
  )
}

const SHEET_STYLE: ViewProps['style'] = { ...glass('dark', 28), maskedCorners: ['topLeft', 'topRight'] }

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


export function PillRow({ children }: { children: ReactNode }) {
  return <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
}
