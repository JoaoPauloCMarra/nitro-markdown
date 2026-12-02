internal import NitroModules
internal import NitroUIRenderer
internal import NitroLayout
internal import UIKit

/// Holds the text for the layout engine's C measure callback. It measures with the
/// same TextKit 1 stack that draws, so a measured height never drops the last line.
final class MarkdownTextMeasureBox {
  let storage = NSTextStorage()
  let layoutManager = NSLayoutManager()
  let container = NSTextContainer(size: .zero)

  init() {
    container.lineFragmentPadding = 0
    layoutManager.addTextContainer(container)
    storage.addLayoutManager(layoutManager)
  }

  var text: NSAttributedString {
    get { storage }
    set { storage.setAttributedString(newValue) }
  }

  func measure(width: CGFloat) -> CGSize {
    container.size = CGSize(width: width, height: .greatestFiniteMagnitude)
    layoutManager.ensureLayout(for: container)
    return layoutManager.usedRect(for: container).size
  }
}

/// One paragraph of styled runs, drawn by TextKit 1 so link taps can be hit-tested.
final class HybridMarkdownTextView: HybridMarkdownTextViewSpec {
  typealias AllowedChildrenType = Never

  let view: UITextView
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  private let measureBox = MarkdownTextMeasureBox()
  private let tap = UITapGestureRecognizer()
  private var needsTextUpdate = true

  var runs: [MarkdownTextRun] = [] { didSet { needsTextUpdate = true } }
  var lineHeight: Double = 0 { didSet { needsTextUpdate = true } }
  var textAlign: MarkdownTextAlign = .left { didSet { needsTextUpdate = true } }
  var selectable: Bool = false { didSet { view.isSelectable = selectable } }
  var accessibilityText: String = "" { didSet { updateAccessibility() } }
  var onLinkPress: (any Callback<(Double), Void>)? {
    didSet {
      tap.isEnabled = onLinkPress != nil
      updateAccessibility()
    }
  }

  override init() throws {
    let textView = UITextView(usingTextLayoutManager: false)
    textView.isEditable = false
    textView.isSelectable = false
    textView.isScrollEnabled = false
    textView.backgroundColor = .clear
    textView.textContainerInset = .zero
    textView.textContainer.lineFragmentPadding = 0
    textView.textContainer.widthTracksTextView = false
    textView.textContainer.heightTracksTextView = false
    textView.isAccessibilityElement = true
    textView.accessibilityTraits = .staticText
    view = textView
    try super.init()
    let pointer = Unmanaged.passUnretained(measureBox).toOpaque()
    NLSetMeasureCallback(layoutNode.ref, pointer) { pointer, width, widthMode, height, heightMode in
      guard let pointer else { return NLSize(width: 0, height: 0) }
      let box = Unmanaged<MarkdownTextMeasureBox>.fromOpaque(pointer).takeUnretainedValue()
      // The layout engine adds padding itself, so measure the text alone.
      let available = widthMode == NLMeasureUndefined ? CGFloat.greatestFiniteMagnitude : CGFloat(width)
      let rect = box.measure(width: available)
      var measuredWidth = Float(ceil(rect.width))
      var measuredHeight = Float(ceil(rect.height))
      if widthMode == NLMeasureExactly { measuredWidth = width } else if widthMode == NLMeasureAtMost { measuredWidth = min(measuredWidth, width) }
      if heightMode == NLMeasureExactly { measuredHeight = height } else if heightMode == NLMeasureAtMost { measuredHeight = min(measuredHeight, height) }
      return NLSize(width: measuredWidth, height: measuredHeight)
    }
    tap.isEnabled = false
    tap.addTarget(self, action: #selector(handleTap(_:)))
    textView.addGestureRecognizer(tap)
  }

  @objc private func handleTap(_ recognizer: UITapGestureRecognizer) {
    guard let onLinkPress else { return }
    let layoutManager = view.layoutManager
    var point = recognizer.location(in: view)
    point.x -= view.textContainerInset.left
    point.y -= view.textContainerInset.top
    let glyph = layoutManager.glyphIndex(for: point, in: view.textContainer)
    let rect = layoutManager.boundingRect(forGlyphRange: NSRange(location: glyph, length: 1), in: view.textContainer)
    guard rect.contains(point) else { return }
    let index = layoutManager.characterIndexForGlyph(at: glyph)
    guard index < view.textStorage.length,
      let link = view.textStorage.attribute(.nitroMarkdownLink, at: index, effectiveRange: nil) as? Int
    else { return }
    try? onLinkPress.callSync(Double(link))
  }

  func setFrame(frame: Frame) throws {
    let insets = NLGetInsets(layoutNode.ref)
    view.textContainerInset = UIEdgeInsets(
      top: CGFloat(insets.top), left: CGFloat(insets.left),
      bottom: CGFloat(insets.bottom), right: CGFloat(insets.right))
    view.bounds.size = CGSize(width: frame.width, height: frame.height)
    // An unlimited height: TextKit drops a line that does not fit the container.
    view.textContainer.size = CGSize(
      width: max(0, CGFloat(frame.width) - CGFloat(insets.left + insets.right)),
      height: .greatestFiniteMagnitude)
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
        result.append(NSAttributedString(string: run.text, attributes: attributes))
      }
    }
    measureBox.text = result
    view.attributedText = result
    updateAccessibility()
    NLMarkDirty(layoutNode.ref)
    needsTextUpdate = false
  }

  private func updateAccessibility() {
    view.accessibilityLabel = accessibilityText.isEmpty ? measureBox.text.string : accessibilityText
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
