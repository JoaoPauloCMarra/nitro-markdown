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

  /// When the waiting canvases are tested next. Only `handle(_:)` changes it.
  private enum Test {
    /// The last test saw `visible`; the content moved by `drift` since.
    case done(visible: CGRect, drift: CGFloat)
    /// A test runs after the current layout pass.
    case queued
  }

  private enum Event {
    /// The visible part moved or changed size, or the content size changed by `drift`.
    case changed(drift: CGFloat)
    case testDue
  }

  private weak var scroll: UIScrollView?
  private let waiting = NSHashTable<MarkdownTextCanvas>.weakObjects()
  private var observations: [NSKeyValueObservation] = []
  private var test: Test

  private init(_ scroll: UIScrollView) {
    self.scroll = scroll
    // A canvas makes the watcher when it finds that it is far, so that was the first test.
    test = .done(visible: scroll.bounds, drift: 0)
    observations = [
      scroll.observe(\.contentOffset) { [weak self] _, _ in self?.handle(.changed(drift: 0)) },
      scroll.observe(\.bounds) { [weak self] _, _ in self?.handle(.changed(drift: 0)) },
      // Content that grows or shrinks moves the canvases after it, with no scroll.
      scroll.observe(\.contentSize, options: [.old, .new]) { [weak self] _, change in
        guard let old = change.oldValue, let new = change.newValue else { return }
        self?.handle(.changed(drift: abs(new.width - old.width) + abs(new.height - old.height)))
      },
    ]
  }

  func add(_ canvas: MarkdownTextCanvas) { waiting.add(canvas) }
  func remove(_ canvas: MarkdownTextCanvas) { waiting.remove(canvas) }

  /// A test checks every waiting canvas, so it runs one time per quarter of the
  /// margin. A canvas is then drawn before it is on the screen.
  private func handle(_ event: Event) {
    guard let scroll else { return }
    switch (test, event) {
    case let (.done(visible, drift), .changed(more)):
      let now = scroll.bounds
      let moved = max(abs(now.minX - visible.minX), abs(now.minY - visible.minY), drift + more)
      guard waiting.count > 0, now.size != visible.size || moved >= Self.margin(of: scroll) / 4 else {
        test = .done(visible: visible, drift: drift + more)
        return
      }
      test = .queued
      // NitroUI sets the frame of a view before the frames of its children, so
      // the content size changes before the canvases move. It sets all frames of
      // a commit in one task of the main queue, and a List moves its cells in
      // the same layout pass that changes its content size: the next task sees
      // the canvases where they end.
      DispatchQueue.main.async { [weak self] in self?.handle(.testDue) }
    case (.queued, .changed):
      // The queued test reads the geometry when it runs.
      break
    case (.queued, .testDue):
      test = .done(visible: scroll.bounds, drift: 0)
      askNearCanvases()
    case (.done, .testDue):
      break
    }
  }

  private func askNearCanvases() {
    // A canvas out of the window cannot draw. A List keeps the cells it takes
    // out, and their canvases ask again when they move back in (`didMoveToWindow`).
    for canvas in waiting.allObjects where canvas.window != nil && canvas.isNearVisible() {
      canvas.askAgain()
    }
  }
}
