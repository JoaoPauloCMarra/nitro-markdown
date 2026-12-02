internal import RaTeX
internal import UIKit

/// One formula drawn in a line of text. Only this file talks to RaTeX.
final class MarkdownMathAttachment: NSTextAttachment {
  private let renderer: RaTeXRenderer
  /// At least the depth of the text font, so a line with only a formula keeps the text baseline.
  private let depth: CGFloat
  /// Names this formula at this size in the image cache.
  private let imageKey: String

  /// Nil when the TeX does not parse or the formula is too large to draw; the
  /// caller then shows the source.
  init?(tex: String, display: Bool, fontSize: CGFloat, minDepth: CGFloat, rgba: UInt32, color: UIColor) {
    let key = "\(display ? "d" : "i")\(rgba)|\(tex)"
    guard let list = MarkdownMathAttachment.displayList(key, tex, display, color) else { return nil }
    let renderer = RaTeXRenderer(displayList: list, fontSize: fontSize)
    let sizes = [renderer.width, renderer.height, renderer.depth]
    guard sizes.allSatisfy({ $0.isFinite && $0 >= 0 }), renderer.width <= Self.maxWidth,
      renderer.totalHeight <= Self.maxHeight
    else { return nil }
    self.renderer = renderer
    depth = max(renderer.depth, minDepth)
    imageKey = "\(fontSize)|\(minDepth)|\(key)"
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
    let key = "\(size.width)x\(size.height)|\(imageKey)" as NSString
    if let image = Self.images.object(forKey: key) { return image }
    let scale = size.height / (renderer.height + depth)
    let image = UIGraphicsImageRenderer(size: size).image { context in
      context.cgContext.scaleBy(x: scale, y: scale)
      renderer.draw(in: context.cgContext)
    }
    Self.images.setObject(image, forKey: key)
    return image
  }

  /// A formula larger than this in points shows as its source. A wide formula
  /// scales down to its line; a tall one would need a bitmap that does not fit
  /// in memory. Android uses the same limits in dp.
  private static let maxWidth: CGFloat = 16384
  private static let maxHeight: CGFloat = 2048

  private final class Parsed {
    let list: DisplayList?
    init(_ list: DisplayList?) { self.list = list }
  }

  // A stream sets the same formulas again on every update, each time with a new
  // attachment, so both caches belong to the type. Failed parses are kept too,
  // so bad TeX is not parsed again each time.
  private static let parsed: NSCache<NSString, Parsed> = {
    let cache = NSCache<NSString, Parsed>()
    cache.countLimit = 256
    return cache
  }()

  private static let images: NSCache<NSString, UIImage> = {
    let cache = NSCache<NSString, UIImage>()
    cache.countLimit = 128
    return cache
  }()

  private static func displayList(_ key: String, _ tex: String, _ display: Bool, _ color: UIColor) -> DisplayList? {
    if let hit = parsed.object(forKey: key as NSString) { return hit.list }
    let list = try? RaTeXEngine.shared.parse(tex, displayMode: display, color: color)
    parsed.setObject(Parsed(list), forKey: key as NSString)
    return list
  }
}
