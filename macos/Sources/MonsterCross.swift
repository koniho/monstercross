import SwiftUI
import StoreKit
import WebKit
import UniformTypeIdentifiers

@main
struct MonsterCross: App {
    var body: some Scene {
        Window("MonsterCross", id: "race") {
            GeometryReader { bounds in
                // Resizing a desktop window never brings up the phone rotation prompt.
                GameView()
                    .frame(height: min(bounds.size.height, bounds.size.width * 0.75))
                    .frame(maxHeight: .infinity)
            }
            .frame(minWidth: 800, minHeight: 450)
            .background(.black)
        }
        .defaultSize(width: 1280, height: 720)
        .windowResizability(.contentMinSize)
    }
}

// Use the same single-file release as the offline browser edition. WebKit
// delivers keyboard, mouse and Gamepad API input to the normal game bindings.
private struct GameView: NSViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeNSView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.preferences.isElementFullscreenEnabled = true
        configuration.userContentController.add(context.coordinator, name: "recoveryLabels")
        configuration.userContentController.add(context.coordinator, name: "gameReview")
        configuration.userContentController.addUserScript(WKUserScript(
            source: "window.monsterCrossMac = true",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        #if DEBUG
        configuration.userContentController.addUserScript(WKUserScript(
            source: "window.monsterCrossMacDebug = true",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        #endif
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.underPageBackgroundColor = NSColor(srgbRed: 1, green: 0.949, blue: 0.847, alpha: 1)
        view.allowsMagnification = false
        view.navigationDelegate = context.coordinator
        let game = context.coordinator.game
        view.loadFileURL(game, allowingReadAccessTo: game)
        return view
    }

    func updateNSView(_ view: WKWebView, context: Context) {}

    static func dismantleNSView(_ view: WKWebView, coordinator: Coordinator) {
        view.stopLoading()
        view.navigationDelegate = nil
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        let game = Bundle.main.url(forResource: "MonsterCross", withExtension: "html")!
        private var lastRecovery = Date.distantPast
        private var recovery = (title: "MonsterCross couldn’t restart the game.", retry: "Try Again", close: "Close")

        // Keep a copy in the host. A terminated web process can't translate its own alert.
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            if message.name == "gameReview", message.frameInfo.isMainFrame,
               message.webView?.url == game, NSApp.isActive {
                SKStoreReviewController.requestReview()
                return
            }
            guard message.name == "recoveryLabels", message.frameInfo.isMainFrame,
                  let strings = message.body as? [String: String],
                  let title = strings["title"], let retry = strings["retry"], let close = strings["close"]
            else { return }
            recovery = (title, retry, close)
        }

        func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
            view.window?.makeFirstResponder(view)
        }

        func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
            // Recover a lost process, but never loop on a failed launch.
            if Date.now.timeIntervalSince(lastRecovery) > 30 {
                lastRecovery = .now
                view.loadFileURL(game, allowingReadAccessTo: game)
                return
            }
            guard let window = view.window, window.attachedSheet == nil else { return }
            let alert = NSAlert()
            alert.messageText = recovery.title
            alert.addButton(withTitle: recovery.retry)
            alert.addButton(withTitle: recovery.close)
            alert.beginSheetModal(for: window) { [weak view] choice in
                if choice == .alertFirstButtonReturn {
                    view?.loadFileURL(self.game, allowingReadAccessTo: self.game)
                } else {
                    window.close()
                }
            }
        }

        func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
            guard let url = action.request.url else { return .cancel }
            if url == game { return .allow }
            // The album exports a local PNG via a download link. The sandbox
            // grants access only to the file chosen in the system save dialog.
            let prefix = "data:image/png;base64,"
            if action.shouldPerformDownload, let window = view.window,
               url.absoluteString.hasPrefix(prefix),
               let image = Data(base64Encoded: String(url.absoluteString.dropFirst(prefix.count))) {
                let panel = NSSavePanel()
                panel.nameFieldStringValue = "MonsterCross.png"
                panel.allowedContentTypes = [.png]
                panel.beginSheetModal(for: window) { choice in
                    guard choice == .OK, let target = panel.url else { return }
                    do {
                        try image.write(to: target, options: .atomic)
                    } catch {
                        window.presentError(error)
                    }
                }
            }
            return .cancel
        }
    }
}
