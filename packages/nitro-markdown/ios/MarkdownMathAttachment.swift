internal import RaTeX
internal import UIKit

/// One formula drawn in a line of text. Only this file talks to RaTeX.
final class MarkdownMathAttachment: NSTextAttachment {
  private let renderer: RaTeXRenderer
  /// At least the depth of the text font, so a line with only a formula keeps the text baseline.
  private let depth: CGFloat
  private var drawn: (size: CGSize, image: UIImage)?

  /// Nil when the TeX does not parse; the caller then shows the source.
  init?(tex: String, display: Bool, fontSize: CGFloat, minDepth: CGFloat, rgba: UInt32, color: UIColor) {
    guard let list = MarkdownMathAttachment.displayList(tex, display, rgba, color) else { return nil }
    renderer = RaTeXRenderer(displayList: list, fontSize: fontSize)
    depth = max(renderer.depth, minDepth)
    super.init(data: nil, ofType: nil)
  }

  required init?(coder: NSCoder) { nil }

  // The formula's baseline sits on the text baseline. A formula wider than the
  // line scales down to fit it; it never scales up.
  override func attachmentBounds(
    for textContainer: NSTextContainer?, proposedLineFragment lineFrag: CGRect,
    glyphPosition position: CGPoint, characterIndex charIndex: Int
  ) -> CGRect {
    let width = renderer.width
    let scale = width > lineFrag.width && lineFrag.width > 0 ? lineFrag.width / width : 1
    return CGRect(
      x: 0, y: -depth * scale, width: width * scale, height: (renderer.height + depth) * scale)
  }

  override func image(
    forBounds imageBounds: CGRect, textContainer: NSTextContainer?, characterIndex charIndex: Int
  ) -> UIImage? {
    let size = imageBounds.size
    guard size.width > 0, size.height > 0, renderer.totalHeight > 0 else { return nil }
    if let drawn, drawn.size == size { return drawn.image }
    let scale = size.height / (renderer.height + depth)
    let image = UIGraphicsImageRenderer(size: size).image { context in
      context.cgContext.scaleBy(x: scale, y: scale)
      renderer.draw(in: context.cgContext)
    }
    drawn = (size, image)
    return image
  }

  private final class Parsed {
    let list: DisplayList?
    init(_ list: DisplayList?) { self.list = list }
  }

  // A stream draws the same formulas again on every update. Failed parses are
  // kept too, so bad TeX is not parsed again each time.
  private static let parsed: NSCache<NSString, Parsed> = {
    let cache = NSCache<NSString, Parsed>()
    cache.countLimit = 256
    return cache
  }()

  private static func displayList(_ tex: String, _ display: Bool, _ rgba: UInt32, _ color: UIColor) -> DisplayList? {
    let key = "\(display ? "d" : "i")\(rgba)|\(tex)" as NSString
    if let hit = parsed.object(forKey: key) { return hit.list }
    let list = try? RaTeXEngine.shared.parse(tex, displayMode: display, color: color)
    parsed.setObject(Parsed(list), forKey: key)
    return list
  }
}
