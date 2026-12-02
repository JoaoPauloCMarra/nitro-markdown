package com.margelo.nitro.markdown

import android.graphics.Canvas
import android.graphics.Paint
import android.text.style.ReplacementSpan
import android.util.LruCache
import com.margelo.nitro.renderer.AndroidHost
import io.ratex.DisplayList
import io.ratex.RaTeXEngine
import io.ratex.RaTeXException
import io.ratex.RaTeXFontLoader
import io.ratex.RaTeXRenderer
import kotlin.math.ceil
import kotlin.math.min

/** The width a line of formulas can take, set by the measure callback before layout. */
internal class MathLineWidth {
  var available = Int.MAX_VALUE
  /** Natural width of the widest formula in the text, or 0 with no formula. */
  var widestFormula = 0f
}

/** One formula drawn in a line of text. Only this file talks to RaTeX. */
internal class MarkdownMathSpan private constructor(
  private val renderer: RaTeXRenderer,
  private val inline: Boolean,
  private val line: MathLineWidth,
) : ReplacementSpan() {
  val naturalWidth: Float get() = renderer.widthPx

  /** Set when the line is laid out, so drawing uses the size the layout kept. */
  private var scale = 1f
  private val fontMetrics = Paint.FontMetricsInt()

  override fun getSize(paint: Paint, text: CharSequence?, start: Int, end: Int, fm: Paint.FontMetricsInt?): Int {
    // A formula wider than the line scales down to fit it; it never scales up.
    val width = renderer.widthPx
    scale = if (line.available > 0 && width > line.available) line.available / width else 1f
    if (fm != null) {
      fm.ascent = -ceil(renderer.heightPx * scale).toInt()
      fm.descent = ceil(renderer.depthPx * scale).toInt()
      if (inline) {
        // At least the size of the text font, so a line with only a formula
        // keeps the text baseline.
        paint.getFontMetricsInt(fontMetrics)
        fm.ascent = min(fm.ascent, fontMetrics.ascent)
        fm.descent = maxOf(fm.descent, fontMetrics.descent)
      }
      fm.top = fm.ascent
      fm.bottom = fm.descent
    }
    return min(ceil(width * scale).toInt(), line.available)
  }

  override fun draw(
    canvas: Canvas, text: CharSequence?, start: Int, end: Int,
    x: Float, top: Int, y: Int, bottom: Int, paint: Paint,
  ) {
    canvas.save()
    // The formula's baseline sits on the text baseline `y`.
    canvas.translate(x, y - renderer.heightPx * scale)
    canvas.scale(scale, scale)
    renderer.draw(canvas)
    canvas.restore()
  }

  companion object {
    /** A formula larger than this in dp shows as its source. iOS uses the same limits in points. */
    private const val MAX_WIDTH_DP = 16384f
    private const val MAX_HEIGHT_DP = 2048f

    // A stream draws the same formulas again on every update. TeX that does not
    // parse is kept too, so it is not parsed again each time.
    private val parsed = LruCache<String, Result<DisplayList>>(256)

    /** Null when the TeX does not parse or RaTeX cannot load; the caller then shows the source. */
    fun create(tex: String, display: Boolean, fontSizePx: Float, argb: Int, line: MathLineWidth): MarkdownMathSpan? {
      val key = "${if (display) "d" else "i"}$argb|$tex"
      // runCatching also takes the link error of an ABI that RaTeX does not ship.
      val result = parsed.get(key) ?: runCatching {
        RaTeXFontLoader.ensureLoaded(AndroidHost.context)
        RaTeXEngine.parseBlocking(tex, display, argb)
      }.also { if (it.isSuccess || it.exceptionOrNull() is RaTeXException) parsed.put(key, it) }
      val list = result.getOrNull() ?: return null
      val renderer = RaTeXRenderer(list, fontSizePx, RaTeXFontLoader::getTypeface)
      val sizes = floatArrayOf(renderer.widthPx, renderer.heightPx, renderer.depthPx)
      val density = AndroidHost.context.resources.displayMetrics.density
      if (sizes.any { !it.isFinite() || it < 0f } || renderer.widthPx > MAX_WIDTH_DP * density ||
        renderer.totalHeightPx > MAX_HEIGHT_DP * density
      ) {
        return null
      }
      return MarkdownMathSpan(renderer, !display, line)
    }
  }
}
