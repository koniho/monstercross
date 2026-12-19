import SwiftUI
import Capacitor

private final class GameViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        // Capacitor normally disables this once zooming has already begun.
        // Steering and hopping together must never start a pinch.
        webView?.scrollView.pinchGestureRecognizer?.isEnabled = false
        webView?.scrollView.bouncesZoom = false
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        GameViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
