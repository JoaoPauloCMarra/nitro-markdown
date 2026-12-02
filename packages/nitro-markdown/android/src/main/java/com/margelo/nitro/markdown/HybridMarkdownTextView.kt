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
private constructor(private val label: TextView, override val nativeState: ViewState) :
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

  override var accessibilityText: String = ""
    set(value) { field = value; updateAccessibility() }

  override var onLinkPress: Callback<(index: Double) -> Unit>? = null
    set(value) { field = value; needsTextUpdate = true }

  override fun afterUpdate() {
    nativeState.afterUpdate()
    if (!needsTextUpdate) return
    val density = label.resources.displayMetrics.density
    val builder = SpannableStringBuilder()
    for (run in runs) {
      require(run.fontSize.isFinite() && run.fontSize > 0) {
        "MarkdownTextRun.fontSize must be a positive, finite number."
      }
      require(run.fontWeight.isFinite()) { "MarkdownTextRun.fontWeight must be a finite number." }
      require(isRgba(run.color)) { "MarkdownTextRun.color must be an integer in 0xRRGGBBAA format." }
      val start = builder.length
      builder.append(run.text)
      val end = builder.length
      if (start == end) continue
      val flags = Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
      builder.setSpan(ForegroundColorSpan(ViewState.colorToArgb(run.color)), start, end, flags)
      builder.setSpan(AbsoluteSizeSpan((run.fontSize * density).roundToInt(), false), start, end, flags)
      builder.setSpan(TypefaceSpan(typeface(run)), start, end, flags)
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
    label.gravity = when (textAlign) {
      MarkdownTextAlign.LEFT -> android.view.Gravity.START
      MarkdownTextAlign.CENTER -> android.view.Gravity.CENTER_HORIZONTAL
      MarkdownTextAlign.RIGHT -> android.view.Gravity.END
    }
    // TextView line spacing skips the last line, so a span sets every line.
    if (lineHeight.isFinite() && lineHeight > 0 && builder.isNotEmpty()) {
      builder.setSpan(
        FixedLineHeightSpan((lineHeight * density).roundToInt()),
        0,
        builder.length,
        Spanned.SPAN_INCLUSIVE_INCLUSIVE,
      )
    }
    label.text = builder
    // A movement method makes the TextView clickable, so it would take taps from
    // parent views. Set it only when a link can handle them, as iOS does.
    label.movementMethod =
      if (onLinkPress != null && runs.any { it.link >= 0 }) LinkMovementMethod.getInstance() else null
    label.isFocusable = false
    updateAccessibility()
    needsTextUpdate = false
    nativeState.layoutNode.markDirty()
  }

  private fun updateAccessibility() {
    label.contentDescription = accessibilityText.ifEmpty { null }
  }

  companion object : HybridMarkdownTextViewSpec.Companion {
    override fun constructor(): HybridMarkdownTextView {
      val label = TextView(AndroidHost.context)
      label.setTextColor(Color.BLACK)
      label.includeFontPadding = false
      label.breakStrategy = Layout.BREAK_STRATEGY_HIGH_QUALITY
      label.highlightColor = Color.TRANSPARENT
      val state = ViewState(label, measureText(label))
      return HybridMarkdownTextView(label, state)
    }
  }
}

/** Gives each line exactly [height] pixels, scaling ascent and descent alike. */
private class FixedLineHeightSpan(private val height: Int) : LineHeightSpan {
  override fun chooseHeight(
    text: CharSequence,
    start: Int,
    end: Int,
    spanstartv: Int,
    lineHeight: Int,
    fm: Paint.FontMetricsInt,
  ) {
    val natural = fm.descent - fm.ascent
    if (natural <= 0) return
    fm.descent = (fm.descent * height.toFloat() / natural).roundToInt()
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

private fun measureText(label: TextView): LayoutNode.Measure =
  LayoutNode.Measure { width, widthMode, height, heightMode ->
    val density = label.resources.displayMetrics.density
    // The layout engine adds padding itself, so measure the text alone.
    val left = label.paddingLeft
    val top = label.paddingTop
    val right = label.paddingRight
    val bottom = label.paddingBottom
    label.setPadding(0, 0, 0, 0)
    label.measure(measureSpec(width, widthMode, density), measureSpec(height, heightMode, density))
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
