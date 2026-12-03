package com.margelo.nitro.markdown

import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.text.Layout
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.TextPaint
import android.text.method.LinkMovementMethod
import android.text.style.AbsoluteSizeSpan
import android.text.style.BackgroundColorSpan
import android.text.style.ClickableSpan
import android.text.style.ForegroundColorSpan
import android.text.style.LineHeightSpan
import android.text.style.StrikethroughSpan
import android.text.style.TypefaceSpan
import android.text.style.UnderlineSpan
import android.util.TypedValue
import android.content.Context
import android.view.Gravity
import android.view.View
import android.widget.TextView
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.LayoutNode
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState
import kotlin.math.ceil
import kotlin.math.roundToInt

/** One paragraph of styled runs. Link runs become ClickableSpans that report their index. */
class HybridMarkdownTextView
private constructor(
  private val label: TextView,
  override val nativeState: ViewState,
  private val mathLine: MathLineWidth,
) :
  HybridMarkdownTextViewSpec(), NativeView, ViewOperations by nativeState {
  init {
    nativeState.bind(this)
  }

  private var needsTextUpdate = true

  override var runs: Array<MarkdownTextRun> = emptyArray()
    set(value) { field = value; needsTextUpdate = true }

  override var lineHeight: Double = 0.0
    set(value) { field = value; needsTextUpdate = true }

  override var textAlign: MarkdownTextAlign = MarkdownTextAlign.LEFT
    set(value) { field = value; needsTextUpdate = true }

  override var selectable: Boolean = false
    set(value) { field = value; needsTextUpdate = true }

  override var accessibilityText: String = ""
    set(value) { field = value; updateAccessibility() }

  override var onLinkPress: Callback<(index: Double) -> Unit>? = null
    set(value) { field = value; needsTextUpdate = true }

  override fun afterUpdate() {
    nativeState.afterUpdate()
    if (!needsTextUpdate) return
    val metrics = label.resources.displayMetrics
    // Text sizes follow the user's font size setting.
    fun sp(value: Double) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, value.toFloat(), metrics)
    val builder = SpannableStringBuilder()
    var widestFormula = 0f
    for (run in runs) {
      require(run.fontSize.isFinite() && run.fontSize > 0) {
        "MarkdownTextRun.fontSize must be a positive, finite number."
      }
      require(run.fontWeight.isFinite()) { "MarkdownTextRun.fontWeight must be a finite number." }
      require(isRgba(run.color)) { "MarkdownTextRun.color must be an integer in 0xRRGGBBAA format." }
      val start = builder.length
      val isMath = run.math != MarkdownMathMode.NONE && run.text.isNotEmpty()
      val formula = if (isMath) {
        MarkdownMathSpan.create(
          run.text,
          run.math == MarkdownMathMode.DISPLAY,
          sp(run.fontSize),
          ViewState.colorToArgb(run.color),
          mathLine,
        )
      } else {
        null
      }
      // One placeholder character stands under a formula.
      builder.append(
        when {
          formula != null -> "￼"
          // TeX that does not parse shows as its source, cut to a readable length.
          isMath && run.text.length > MAX_TEX_SOURCE_CHARS -> run.text.take(MAX_TEX_SOURCE_CHARS) + "…"
          else -> run.text
        },
      )
      val end = builder.length
      if (start == end) continue
      val flags = Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
      builder.setSpan(ForegroundColorSpan(ViewState.colorToArgb(run.color)), start, end, flags)
      builder.setSpan(AbsoluteSizeSpan(sp(run.fontSize).roundToInt(), false), start, end, flags)
      // TeX that does not parse shows as its source.
      builder.setSpan(TypefaceSpan(if (isMath && formula == null) Typeface.MONOSPACE else typeface(run)), start, end, flags)
      if (formula != null) {
        builder.setSpan(formula, start, end, flags)
        widestFormula = maxOf(widestFormula, formula.naturalWidth)
      }
      when (run.baseline) {
        MarkdownBaseline.SUPERSCRIPT -> builder.setSpan(BaselineSpan(-SUPERSCRIPT_RISE), start, end, flags)
        MarkdownBaseline.SUBSCRIPT -> builder.setSpan(BaselineSpan(SUBSCRIPT_DROP), start, end, flags)
        MarkdownBaseline.NORMAL -> {}
      }
      if (run.strikethrough) builder.setSpan(StrikethroughSpan(), start, end, flags)
      if (run.underline) builder.setSpan(UnderlineSpan(), start, end, flags)
      if (run.background != 0.0 && isRgba(run.background)) {
        builder.setSpan(BackgroundColorSpan(ViewState.colorToArgb(run.background)), start, end, flags)
      }
      if (run.link >= 0) {
        val index = run.link
        builder.setSpan(object : ClickableSpan() {
          override fun onClick(widget: View) {
            onLinkPress?.callAndForget(index)
          }
          // The run already carries its own color and underline.
          override fun updateDrawState(ds: TextPaint) {}
        }, start, end, flags)
      }
    }
    label.textAlignment = View.TEXT_ALIGNMENT_GRAVITY
    // LEFT and RIGHT are edges of the view. START and END follow the direction of each
    // paragraph, so a right-aligned Arabic paragraph would draw at the left edge.
    label.gravity = when (textAlign) {
      MarkdownTextAlign.LEFT -> Gravity.LEFT
      MarkdownTextAlign.CENTER -> Gravity.CENTER_HORIZONTAL
      MarkdownTextAlign.RIGHT -> Gravity.RIGHT
    }
    // TextView line spacing skips the last line, so a span sets every line.
    if (lineHeight.isFinite() && lineHeight > 0 && builder.isNotEmpty()) {
      // Android scales large sizes less than small ones, so the line height
      // takes the scale of the largest text font, not its own. A formula is a
      // size step larger than its text, so it does not count.
      val largest = runs.filter { it.math == MarkdownMathMode.NONE }.maxOfOrNull { it.fontSize }
        ?: runs.maxOf { it.fontSize }
      val textScale = sp(largest) / (largest * metrics.density)
      builder.setSpan(
        FixedLineHeightSpan((lineHeight * metrics.density * textScale).roundToInt()),
        0,
        builder.length,
        Spanned.SPAN_INCLUSIVE_INCLUSIVE,
      )
    } else if (builder.isNotEmpty()) {
      // With the natural line height, Android does not count a baseline shift in
      // the line metrics, so the lines get the room that raised and lowered text needs.
      val rise = runs.filter { it.baseline == MarkdownBaseline.SUPERSCRIPT }.maxOfOrNull { sp(it.fontSize) * SUPERSCRIPT_RISE }
      val drop = runs.filter { it.baseline == MarkdownBaseline.SUBSCRIPT }.maxOfOrNull { sp(it.fontSize) * SUBSCRIPT_DROP }
      if (rise != null || drop != null) {
        builder.setSpan(
          ScriptRoomSpan(ceil(rise ?: 0f).toInt(), ceil(drop ?: 0f).toInt()),
          0,
          builder.length,
          Spanned.SPAN_INCLUSIVE_INCLUSIVE,
        )
      }
    }
    mathLine.widestFormula = widestFormula
    label.text = builder
    // This sets the text again and a movement method, so it runs only on a
    // change and before the link one.
    if (label.isTextSelectable != selectable) label.setTextIsSelectable(selectable)
    // A movement method makes the TextView clickable, so it would take taps from
    // parent views. Set it only when a link can handle them, as iOS does.
    if (onLinkPress != null && runs.any { it.link >= 0 }) {
      label.movementMethod = LinkMovementMethod.getInstance()
    } else if (!selectable) {
      label.movementMethod = null
    }
    if (!selectable) label.isFocusable = false
    updateAccessibility()
    needsTextUpdate = false
    nativeState.layoutNode.markDirty()
  }

  private fun updateAccessibility() {
    label.contentDescription = accessibilityText.ifEmpty { null }
  }

  companion object : HybridMarkdownTextViewSpec.Companion {
    override fun constructor(): HybridMarkdownTextView {
      val mathLine = MathLineWidth()
      val label = MarkdownLabel(AndroidHost.context, mathLine)
      label.setTextColor(Color.BLACK)
      label.includeFontPadding = false
      label.breakStrategy = Layout.BREAK_STRATEGY_HIGH_QUALITY
      label.highlightColor = Color.TRANSPARENT
      val state = ViewState(label, measureText(label))
      return HybridMarkdownTextView(label, state, mathLine)
    }
  }
}

/** Longer TeX that does not parse is cut: nobody reads it, and long text is slow to lay out. */
private const val MAX_TEX_SOURCE_CHARS = 2000
// Fractions of the size of the raised or lowered text.
private const val SUPERSCRIPT_RISE = 0.45f
private const val SUBSCRIPT_DROP = 0.2f

/** Adds room above and below each line for raised and lowered text. */
private class ScriptRoomSpan(private val rise: Int, private val drop: Int) : LineHeightSpan {
  override fun chooseHeight(
    text: CharSequence,
    start: Int,
    end: Int,
    spanstartv: Int,
    lineHeight: Int,
    fm: Paint.FontMetricsInt,
  ) {
    fm.ascent -= rise
    fm.top -= rise
    fm.descent += drop
    fm.bottom += drop
  }
}

/** Moves text up (a negative fraction of its size) or down on the line. The line height stays. */
private class BaselineSpan(private val shift: Float) : android.text.style.MetricAffectingSpan() {
  override fun updateDrawState(paint: TextPaint) = apply(paint)
  override fun updateMeasureState(paint: TextPaint) = apply(paint)
  private fun apply(paint: TextPaint) {
    paint.baselineShift += (paint.textSize * shift).roundToInt()
  }
}

/** Gives each line exactly [height] pixels, scaling ascent and descent alike. */
private class FixedLineHeightSpan(private val height: Int) : LineHeightSpan {
  /** The part of a line below the baseline, from the last line that gave its own metrics. */
  private var descentShare = 0.2f
  private var followsTallFormula = false

  override fun chooseHeight(
    text: CharSequence,
    start: Int,
    end: Int,
    spanstartv: Int,
    lineHeight: Int,
    fm: Paint.FontMetricsInt,
  ) {
    if (start == 0) followsTallFormula = false
    val natural = fm.descent - fm.ascent
    if (natural <= 0) return
    // A formula taller than the line makes its line grow.
    if (natural > height && text is Spanned &&
      text.getSpans(start, end, MarkdownMathSpan::class.java).isNotEmpty()
    ) {
      followsTallFormula = true
      return
    }
    // StaticLayout carries the metrics that a tall formula line kept into the
    // next line, so that line cannot give its own.
    if (followsTallFormula) followsTallFormula = false else descentShare = fm.descent.toFloat() / natural
    fm.descent = (height * descentShare).roundToInt()
    fm.ascent = fm.descent - height
    fm.top = fm.ascent
    fm.bottom = fm.descent
  }
}

/** Matches iOS `UInt32(exactly:)`: a whole number from 0 to 0xFFFFFFFF. */
private fun isRgba(value: Double): Boolean = value >= 0.0 && value <= 4294967295.0 && value % 1.0 == 0.0

private val typefaceCache = HashMap<String, Typeface>()

private fun typeface(run: MarkdownTextRun): Typeface {
  val weight = run.fontWeight.coerceIn(1.0, 1000.0).roundToInt()
  val family = when {
    run.fontFamily.isNotEmpty() -> run.fontFamily
    run.monospace -> "monospace"
    else -> "sans-serif"
  }
  val key = "$family|$weight|${run.italic}"
  return typefaceCache.getOrPut(key) {
    Typeface.create(Typeface.create(family, Typeface.NORMAL), weight, run.italic)
  }
}

/**
 * Tells its formulas the line width before each text layout, and keeps the lines of the layout
 * engine's measure. Every measure goes through here: the layout engine's callback and NitroUI's
 * own view pass.
 */
private class MarkdownLabel(context: Context, private val mathLine: MathLineWidth) : TextView(context) {
  /** The text width in pixels of the layout engine's last measure, 0 while it measures. */
  var engineWidth = 0

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    val mode = MeasureSpec.getMode(widthMeasureSpec)
    val size = MeasureSpec.getSize(widthMeasureSpec)
    // NitroUI measures a view at its current frame before the first frame is
    // set: width 0. TextView would then put one character on each line, which
    // takes 26 s for 100,000 characters.
    if (mode != MeasureSpec.UNSPECIFIED && size == 0) {
      setMeasuredDimension(0, 0)
      return
    }
    // The layout engine rounds each edge of a frame to whole pixels, so a frame can hold 1 px
    // less text width than the engine measured. TextView would then move a word to a line
    // below the frame. Keep the measured width, as iOS keeps the measured layout within 1 pt.
    val padding = compoundPaddingLeft + compoundPaddingRight
    val keep = mode == MeasureSpec.EXACTLY && engineWidth - (size - padding) == 1
    val spec = if (keep) MeasureSpec.makeMeasureSpec(engineWidth + padding, MeasureSpec.EXACTLY) else widthMeasureSpec
    // A measure with no width limit keeps the last line width: the layout engine
    // asks both ways in one pass, and a formula must not rescale each time.
    if (mode != MeasureSpec.UNSPECIFIED) {
      val available = (MeasureSpec.getSize(spec) - padding).coerceAtLeast(1)
      if (available != mathLine.available) {
        val narrowest = minOf(available, mathLine.available)
        mathLine.available = available
        // TextView keeps a formula's measured size, so a formula that the width
        // change rescales needs a new text layout.
        if (mathLine.widestFormula > narrowest) text = text
      }
    }
    super.onMeasure(spec, heightMeasureSpec)
    if (keep) setMeasuredDimension(size, measuredHeight)
    // Right-aligned lines end at the right edge of the kept layout, 1 px past the frame.
    scrollTo(if (keep && (gravity and Gravity.HORIZONTAL_GRAVITY_MASK) == Gravity.RIGHT) 1 else 0, scrollY)
  }
}

private fun measureText(label: MarkdownLabel): LayoutNode.Measure =
  LayoutNode.Measure { width, widthMode, height, heightMode ->
    val density = label.resources.displayMetrics.density
    // The layout engine adds padding itself, so measure the text alone.
    val left = label.paddingLeft
    val top = label.paddingTop
    val right = label.paddingRight
    val bottom = label.paddingBottom
    label.setPadding(0, 0, 0, 0)
    label.engineWidth = 0
    label.measure(measureSpec(width, widthMode, density), measureSpec(height, heightMode, density))
    label.engineWidth = label.measuredWidth
    val measuredWidth = label.measuredWidth / density
    val measuredHeight = label.measuredHeight / density
    label.setPadding(left, top, right, bottom)
    val widthBits = measuredWidth.toRawBits().toLong()
    val heightBits = measuredHeight.toRawBits().toLong() and 0xffffffffL
    (widthBits shl 32) or heightBits
  }

private fun measureSpec(value: Float, mode: Int, density: Float): Int {
  val pixels = if (mode == 0) 0 else ceil(value * density).toInt().coerceAtLeast(0)
  val androidMode = when (mode) {
    0 -> View.MeasureSpec.UNSPECIFIED
    1 -> View.MeasureSpec.EXACTLY
    else -> View.MeasureSpec.AT_MOST
  }
  return View.MeasureSpec.makeMeasureSpec(pixels, androidMode)
}
