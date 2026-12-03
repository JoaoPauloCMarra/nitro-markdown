internal import UIKit

/// The layer of a text canvas. Core Animation draws every layer of a tree, also
/// the ones far outside the screen, and a long document has hundreds of text
/// views. This layer draws only near the visible part of the scroll views it is
/// in, and leaves the rest to `MarkdownScrollWatcher`.
final class MarkdownTextLayer: CALayer {
  override func display() {
    if let canvas = delegate as? MarkdownTextCanvas, !canvas.displayRequested() {
      // Old text must not show when the view comes near.
      contents = nil
      return
    }
    super.display()
  }
}

/// Tells the text canvases of one scroll view to draw when they come near its
/// visible part. The scroll view owns it.
final class MarkdownScrollWatcher {
  private static var key: UInt8 = 0

  static func of(_ scroll: UIScrollView) -> MarkdownScrollWatcher {
    if let watcher = objc_getAssociatedObject(scroll, &key) as? MarkdownScrollWatcher { return watcher }
    let watcher = MarkdownScrollWatcher(scroll)
    objc_setAssociatedObject(scroll, &key, watcher, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
    return watcher
  }

  /// How far outside the visible part a canvas draws: one screen of the scroll view.
  static func margin(of scroll: UIScrollView) -> CGFloat {
    max(scroll.bounds.width, scroll.bounds.height)
  }

  private let waiting = NSHashTable<MarkdownTextCanvas>.weakObjects()
  private var observations: [NSKeyValueObservation] = []
  /// The visible part at the last check, and how much the content moved since.
  private var checked = CGRect.null
  private var contentSize = CGSize.zero
  private var drift: CGFloat = 0

  private init(_ scroll: UIScrollView) {
    contentSize = scroll.contentSize
    observations = [
      scroll.observe(\.contentOffset) { [weak self] scroll, _ in self?.check(scroll) },
      scroll.observe(\.bounds) { [weak self] scroll, _ in self?.check(scroll) },
      scroll.observe(\.contentSize) { [weak self] scroll, _ in self?.contentResized(scroll) },
    ]
  }

  func add(_ canvas: MarkdownTextCanvas) { waiting.add(canvas) }
  func remove(_ canvas: MarkdownTextCanvas) { waiting.remove(canvas) }

  /// Content that grows or shrinks moves the canvases after it, with no scroll.
  private func contentResized(_ scroll: UIScrollView) {
    let size = scroll.contentSize
    drift += abs(size.width - contentSize.width) + abs(size.height - contentSize.height)
    contentSize = size
    check(scroll)
  }

  /// A check tests every waiting canvas, so it runs one time per quarter of the
  /// margin. A canvas is then drawn before it is on the screen.
  private func check(_ scroll: UIScrollView) {
    guard waiting.count > 0 else { return }
    let visible = scroll.bounds
    let step = Self.margin(of: scroll) / 4
    let moved = max(abs(visible.minX - checked.minX), abs(visible.minY - checked.minY), drift)
    guard checked.isNull || visible.size != checked.size || moved >= step else { return }
    checked = visible
    drift = 0
    // The layout engine sets the frame of a view before the frames of its
    // children, so the content size changes before the canvases move. The
    // canvases are tested after the layout pass.
    DispatchQueue.main.async { [weak self] in self?.askNearCanvases() }
  }

  private func askNearCanvases() {
    // A canvas out of the window cannot draw. A List keeps the cells it takes
    // out, and their canvases ask again when they move back in (`didMoveToWindow`).
    for canvas in waiting.allObjects where canvas.window != nil && canvas.isNearVisible() {
      canvas.askAgain()
    }
  }
}
