internal import NitroModules
internal import NitroUIRenderer
internal import NitroLayout
internal import UIKit

/// The text of one view and the TextKit 1 stack that measures and draws it. The
/// layout engine's C measure callback and the canvas share it, so the text is
/// laid out once and a measured height never drops the last line.
final class MarkdownTextLayout {
  let storage = NSTextStorage()
  let layoutManager = NSLayoutManager()
  /// An unlimited height: TextKit drops a line that does not fit the container.
  let container = NSTextContainer(size: CGSize(width: 0, height: CGFloat.greatestFiniteMagnitude))

  init() {
    container.lineFragmentPadding = 0
    layoutManager.addTextContainer(container)
    storage.addLayoutManager(layoutManager)
  }

  var text: NSAttributedString {
    get { storage }
    set {
      // An attached layout manager lays new text out at once, at the width of
      // the old text. The measure callback lays it out one time, at its width.
      storage.removeLayoutManager(layoutManager)
      storage.setAttributedString(newValue)
      storage.addLayoutManager(layoutManager)
    }
  }

  /// A new container size lays the text out again, so an equal width keeps it.
  func measure(width: CGFloat) -> CGSize {
    if container.size.width != width {
      container.size = CGSize(width: width, height: .greatestFiniteMagnitude)
    }
    layoutManager.ensureLayout(for: container)
    return layoutManager.usedRect(for: container).size
  }

  /// The layout for a view of this width. The layout engine rounds a frame to
  /// pixels, so the view can be a fraction of a point wider or narrower than
  /// the measured width: the measured layout stays, and its height stays right.
  func prepareToDraw(width: CGFloat) {
    guard abs(container.size.width - width) >= 1 else {
      layoutManager.ensureLayout(for: container)
      return
    }
    _ = measure(width: width)
  }
}

/// Draws the text itself. A UITextView costs about 0.5 ms to create and fill,
/// and a document has hundreds of text views.
final class MarkdownTextCanvas: UIView {
  /// A taller view would need a bitmap that does not fit in memory.
  private static let maxDrawnHeight: CGFloat = 4096

  let layout: MarkdownTextLayout
  var insets: UIEdgeInsets = .zero { didSet { setNeedsLayout() } }
  var selectable = false { didSet { setNeedsLayout() } }
  /// Exists only while the text is selectable or too tall to draw here: it
  /// selects text and draws in tiles.
  private var textView: UITextView?

  init(layout: MarkdownTextLayout) {
    self.layout = layout
    super.init(frame: .zero)
    isOpaque = false
    backgroundColor = .clear
    contentMode = .redraw
    isAccessibilityElement = true
    accessibilityTraits = .staticText
  }

  required init?(coder: NSCoder) { nil }

  override class var layerClass: AnyClass { MarkdownTextLayer.self }

  /// Where the drawing of this view stands. Only `displayRequested()` changes it.
  private enum DisplayState {
    /// The layer shows the text, or Core Animation will ask it to draw.
    case shown
    /// Far from the visible part: the layer is empty, and these scroll views
    /// ask again when they bring the view near. A scroll view owns its watcher,
    /// so a view taken out of the scroll view does not keep the watcher.
    case waiting([WeakWatcher])
  }

  private struct WeakWatcher { weak var watcher: MarkdownScrollWatcher? }

  private var displayState = DisplayState.shown

  private var scrollViews: [UIScrollView] {
    sequence(first: self as UIView, next: { $0.superview }).compactMap { $0 as? UIScrollView }
  }

  /// True near the visible part of every scroll view this view is in, and
  /// true outside a scroll view.
  func isNearVisible() -> Bool {
    scrollViews.allSatisfy { scroll in
      let margin = MarkdownScrollWatcher.margin(of: scroll)
      return convert(bounds, to: scroll).intersects(scroll.bounds.insetBy(dx: -margin, dy: -margin))
    }
  }

  /// For the layer: true to draw now. False leaves the layer empty until a
  /// scroll view asks again. Only the layer decides near or far: in the middle
  /// of a layout pass the geometry can still change.
  func displayRequested() -> Bool {
    if case .waiting(let watchers) = displayState { watchers.forEach { $0.watcher?.remove(self) } }
    guard !isNearVisible() else {
      displayState = .shown
      return true
    }
    let watchers = scrollViews.map(MarkdownScrollWatcher.of)
    watchers.forEach { $0.add(self) }
    displayState = .waiting(watchers.map(WeakWatcher.init))
    return false
  }

  /// A scroll view brought this view near, or the view moved and its scroll
  /// views can be others: a waiting view decides again when its layer draws.
  func askAgain() {
    switch displayState {
    case .shown: break
    case .waiting: layer.setNeedsDisplay()
    }
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    askAgain()
  }

  override func didMoveToSuperview() {
    super.didMoveToSuperview()
    askAgain()
  }

  var textWidth: CGFloat { max(0, bounds.width - insets.left - insets.right) }

  func textChanged() {
    textView?.attributedText = layout.text
    setNeedsDisplay()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    guard selectable || bounds.height > Self.maxDrawnHeight else {
      if textView != nil { setNeedsDisplay() }
      textView?.removeFromSuperview()
      textView = nil
      return
    }
    let textView = textView ?? makeTextView()
    textView.isSelectable = selectable
    textView.textContainerInset = insets
    textView.frame = bounds
  }

  private func makeTextView() -> UITextView {
    let textView = UITextView(usingTextLayoutManager: false)
    textView.isEditable = false
    textView.isScrollEnabled = false
    textView.backgroundColor = .clear
    textView.textContainer.lineFragmentPadding = 0
    textView.attributedText = layout.text
    addSubview(textView)
    self.textView = textView
    setNeedsDisplay()
    return textView
  }

  override func draw(_ rect: CGRect) {
    guard textView == nil else { return }
    // The measure callback can leave another width in the container.
    layout.prepareToDraw(width: textWidth)
    let glyphs = layout.layoutManager.glyphRange(for: layout.container)
    let origin = CGPoint(x: insets.left, y: insets.top)
    // Formula bitmaps have whole pixel sizes, but a glyph position can put
    // them between pixels. Without interpolation they draw as they are, with
    // no blur and no resampling. A screen of another scale must resample them.
    if contentScaleFactor == MarkdownMathAttachment.pixelScale {
      UIGraphicsGetCurrentContext()?.interpolationQuality = .none
    }
    layout.layoutManager.drawBackground(forGlyphRange: glyphs, at: origin)
    layout.layoutManager.drawGlyphs(forGlyphRange: glyphs, at: origin)
  }
}

/// One paragraph of styled runs, drawn by TextKit 1 so link taps can be hit-tested.
final class HybridMarkdownTextView: HybridMarkdownTextViewSpec {
  typealias AllowedChildrenType = Never

  let view: MarkdownTextCanvas
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  private let layout: MarkdownTextLayout
  /// Exists from the first link handler on: most text has no link.
  private var tap: UITapGestureRecognizer?
  private var needsTextUpdate = true

  var runs: [MarkdownTextRun] = [] { didSet { needsTextUpdate = true } }
  var lineHeight: Double = 0 { didSet { needsTextUpdate = true } }
  var textAlign: MarkdownTextAlign = .left { didSet { needsTextUpdate = true } }
  var selectable: Bool = false { didSet { view.selectable = selectable } }
  var accessibilityText: String = "" { didSet { updateAccessibility() } }
  var onLinkPress: (any Callback<(Double), Void>)? {
    didSet {
      if onLinkPress != nil, tap == nil {
        let tap = UITapGestureRecognizer(target: self, action: #selector(handleTap(_:)))
        view.addGestureRecognizer(tap)
        self.tap = tap
      }
      tap?.isEnabled = onLinkPress != nil
      updateAccessibility()
    }
  }

  override init() throws {
    let layout = MarkdownTextLayout()
    self.layout = layout
    view = MarkdownTextCanvas(layout: layout)
    try super.init()
    let pointer = Unmanaged.passUnretained(layout).toOpaque()
    NLSetMeasureCallback(layoutNode.ref, pointer) { pointer, width, widthMode, height, heightMode in
      guard let pointer else { return NLSize(width: 0, height: 0) }
      let layout = Unmanaged<MarkdownTextLayout>.fromOpaque(pointer).takeUnretainedValue()
      // The layout engine adds padding itself, so measure the text alone.
      let available = widthMode == NLMeasureUndefined ? CGFloat.greatestFiniteMagnitude : CGFloat(width)
      let rect = layout.measure(width: available)
      var measuredWidth = Float(ceil(rect.width))
      var measuredHeight = Float(ceil(rect.height))
      if widthMode == NLMeasureExactly { measuredWidth = width } else if widthMode == NLMeasureAtMost { measuredWidth = min(measuredWidth, width) }
      if heightMode == NLMeasureExactly { measuredHeight = height } else if heightMode == NLMeasureAtMost { measuredHeight = min(measuredHeight, height) }
      return NLSize(width: measuredWidth, height: measuredHeight)
    }
  }

  @objc private func handleTap(_ recognizer: UITapGestureRecognizer) {
    guard let onLinkPress else { return }
    var point = recognizer.location(in: view)
    point.x -= view.insets.left
    point.y -= view.insets.top
    layout.prepareToDraw(width: view.textWidth)
    // A finger is wider than a short link such as a footnote number, so a tap
    // next to a link counts: the point first, then the points around it.
    for offset in Self.tapOffsets {
      if let link = link(at: CGPoint(x: point.x + offset.x, y: point.y + offset.y)) {
        try? onLinkPress.callSync(Double(link))
        return
      }
    }
  }

  // Nearest first, and mostly along the line: a tap on the line above or below a
  // link must not open it, so the slop across lines is smaller than a line.
  private static let tapOffsets: [CGPoint] = [
    .zero,
    CGPoint(x: -5, y: 0), CGPoint(x: 5, y: 0),
    CGPoint(x: 0, y: -5), CGPoint(x: 0, y: 5),
    CGPoint(x: -10, y: 0), CGPoint(x: 10, y: 0),
    CGPoint(x: -8, y: -5), CGPoint(x: 8, y: -5),
    CGPoint(x: -8, y: 5), CGPoint(x: 8, y: 5),
  ]

  /** The link of the glyph at a point of the text, or nil. */
  private func link(at point: CGPoint) -> Int? {
    let layoutManager = layout.layoutManager
    let glyph = layoutManager.glyphIndex(for: point, in: layout.container)
    let rect = layoutManager.boundingRect(forGlyphRange: NSRange(location: glyph, length: 1), in: layout.container)
    guard rect.contains(point) else { return nil }
    let index = layoutManager.characterIndexForGlyph(at: glyph)
    guard index < layout.storage.length else { return nil }
    return layout.storage.attribute(.nitroMarkdownLink, at: index, effectiveRange: nil) as? Int
  }

  func setFrame(frame: Frame) throws {
    let insets = NLGetInsets(layoutNode.ref)
    view.insets = UIEdgeInsets(
      top: CGFloat(insets.top), left: CGFloat(insets.left),
      bottom: CGFloat(insets.bottom), right: CGFloat(insets.right))
    view.bounds.size = CGSize(width: frame.width, height: frame.height)
    view.center = CGPoint(x: frame.x + frame.width / 2, y: frame.y + frame.height / 2)
  }

  func afterUpdate() throws {
    guard needsTextUpdate else { return }
    let lineHeight = self.lineHeight.isFinite && self.lineHeight > 0 ? Double(Self.scaled(self.lineHeight)) : 0
    let paragraph = NSMutableParagraphStyle()
    paragraph.alignment = Self.alignment(textAlign)
    if lineHeight.isFinite, lineHeight > 0 {
      paragraph.minimumLineHeight = lineHeight
      // A formula taller than the line makes its line grow.
      if !runs.contains(where: { $0.math != .none }) { paragraph.maximumLineHeight = lineHeight }
    }
    let result = NSMutableAttributedString()
    for run in runs {
      var attributes = try Self.attributes(run, paragraph, lineHeight)
      guard run.math != .none else {
        result.append(NSAttributedString(string: run.text, attributes: attributes))
        continue
      }
      if let rgba = UInt32(exactly: run.color),
        let formula = MarkdownMathAttachment(
          tex: run.text, display: run.math == .display, fontSize: Self.scaled(run.fontSize),
          minDepth: run.math == .inline ? -((attributes[.font] as? UIFont)?.descender ?? 0) : 0, rgba: rgba, color: Self.color(rgba))
      {
        let piece = NSMutableAttributedString(attachment: formula)
        piece.addAttributes(attributes, range: NSRange(location: 0, length: piece.length))
        result.append(piece)
      } else {
        // TeX that does not parse shows as its source.
        attributes[.font] = UIFont.monospacedSystemFont(ofSize: Self.scaled(run.fontSize), weight: .regular)
        let source = run.text.utf16.count > Self.maxTexSourceCharacters
          ? String(run.text.prefix(Self.maxTexSourceCharacters)) + "…" : run.text
        result.append(NSAttributedString(string: source, attributes: attributes))
      }
    }
    layout.text = result
    view.textChanged()
    updateAccessibility()
    NLMarkDirty(layoutNode.ref)
    needsTextUpdate = false
  }

  private func updateAccessibility() {
    view.accessibilityLabel = accessibilityText.isEmpty ? layout.text.string : accessibilityText
    view.accessibilityTraits = onLinkPress != nil && runs.contains(where: { $0.link >= 0 }) ? [.staticText, .link] : .staticText
  }


  private static func attributes(
    _ run: MarkdownTextRun, _ paragraph: NSParagraphStyle, _ lineHeight: Double
  ) throws -> [NSAttributedString.Key: Any] {
    guard run.fontSize.isFinite, run.fontSize > 0 else {
      throw RuntimeError("MarkdownTextRun.fontSize must be a positive, finite number.")
    }
    guard run.fontWeight.isFinite else {
      throw RuntimeError("MarkdownTextRun.fontWeight must be a finite number.")
    }
    guard let rgba = UInt32(exactly: run.color) else {
      throw RuntimeError("MarkdownTextRun.color must be an integer in 0xRRGGBBAA format.")
    }
    let font = font(for: run)
    var attributes: [NSAttributedString.Key: Any] = [
      .font: font,
      .foregroundColor: color(rgba),
      .paragraphStyle: paragraph,
    ]
    if lineHeight.isFinite, lineHeight > font.lineHeight {
      // TextKit puts the extra line height above the glyphs; raise them toward the middle.
      attributes[.baselineOffset] = (lineHeight - font.lineHeight) / 4
    }
    // Raised and lowered text moves on the line; the fixed line height stays.
    let lineOffset = (attributes[.baselineOffset] as? CGFloat) ?? 0
    switch run.baseline {
    case .superscript: attributes[.baselineOffset] = lineOffset + font.pointSize * Self.superscriptRise
    case .subscript: attributes[.baselineOffset] = lineOffset - font.pointSize * Self.subscriptDrop
    case .normal: break
    }
    if run.strikethrough { attributes[.strikethroughStyle] = NSUnderlineStyle.single.rawValue }
    if run.underline { attributes[.underlineStyle] = NSUnderlineStyle.single.rawValue }
    if run.background != 0, let background = UInt32(exactly: run.background) {
      attributes[.backgroundColor] = color(background)
    }
    if run.link >= 0, let link = Int(exactly: run.link) {
      attributes[.nitroMarkdownLink] = link
    }
    return attributes
  }

  /// Longer TeX that does not parse is cut: nobody reads it, and long text is slow to lay out.
  private static let maxTexSourceCharacters = 2000
  // Fractions of the size of the raised or lowered text.
  private static let superscriptRise: CGFloat = 0.45
  private static let subscriptDrop: CGFloat = 0.2

  /// A size in points at the user's text size setting. A change of the setting
  /// applies when the text is next set: a native view cannot ask NitroUI for a
  /// new layout pass, so rescaling in place would leave stale frames.
  private static func scaled(_ value: Double) -> CGFloat {
    UIFontMetrics.default.scaledValue(for: CGFloat(value))
  }

  private static func font(for run: MarkdownTextRun) -> UIFont {
    let size = scaled(run.fontSize)
    let weight = fontWeight(run.fontWeight)
    var font: UIFont
    if !run.fontFamily.isEmpty, let custom = UIFont(name: run.fontFamily, size: size) {
      let traits: [UIFontDescriptor.TraitKey: Any] = [.weight: weight]
      let descriptor = custom.fontDescriptor.addingAttributes([.traits: traits])
      font = UIFont(descriptor: descriptor, size: size)
    } else if run.monospace {
      font = UIFont.monospacedSystemFont(ofSize: size, weight: weight)
    } else {
      font = UIFont.systemFont(ofSize: size, weight: weight)
    }
    if run.italic,
      let descriptor = font.fontDescriptor.withSymbolicTraits(font.fontDescriptor.symbolicTraits.union(.traitItalic))
    {
      font = UIFont(descriptor: descriptor, size: size)
    }
    return font
  }

  private static func fontWeight(_ value: Double) -> UIFont.Weight {
    switch value {
    case ..<150: return .ultraLight
    case ..<250: return .thin
    case ..<350: return .light
    case ..<450: return .regular
    case ..<550: return .medium
    case ..<650: return .semibold
    case ..<750: return .bold
    case ..<850: return .heavy
    default: return .black
    }
  }

  private static func alignment(_ value: MarkdownTextAlign) -> NSTextAlignment {
    switch value {
    case .left: return .natural
    case .center: return .center
    case .right: return .right
    }
  }

  private static func color(_ rgba: UInt32) -> UIColor {
    UIColor(
      red: CGFloat((rgba >> 24) & 0xff) / 255,
      green: CGFloat((rgba >> 16) & 0xff) / 255,
      blue: CGFloat((rgba >> 8) & 0xff) / 255,
      alpha: CGFloat(rgba & 0xff) / 255)
  }
}


extension NSAttributedString.Key {
  static let nitroMarkdownLink = NSAttributedString.Key("nitroMarkdownLink")
}
