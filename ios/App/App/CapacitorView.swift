import SwiftUI
import Capacitor
import StoreKit

@objc(GameReviewPlugin)
public class GameReviewPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GameReviewPlugin"
    public let jsName = "GameReview"
    public let pluginMethods = [CAPPluginMethod(name: "present", returnType: CAPPluginReturnPromise)]

    @objc func present(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let scene = self.bridge?.viewController?.view.window?.windowScene,
                  scene.activationState == .foregroundActive else {
                call.resolve()
                return
            }
            if #available(iOS 18.0, *) {
                AppStore.requestReview(in: scene)
            } else {
                SKStoreReviewController.requestReview(in: scene)
            }
            call.resolve()
        }
    }
}

private final class GameViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(GameReviewPlugin())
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
