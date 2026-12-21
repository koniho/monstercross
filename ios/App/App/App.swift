import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            GeometryReader { window in
                // iPad can give an iPhone app a tall window even in landscape.
                // Keep the game and its touch targets together in a 4:3 or wider view.
                CapacitorView()
                    .frame(height: min(window.size.height, window.size.width * 3 / 4))
                    .frame(maxHeight: .infinity)
            }
            .background(.black)
            .ignoresSafeArea()
            .statusBarHidden()
            .persistentSystemOverlays(.hidden)
            .onOpenURL { url in
                SceneDelegateProxy.shared.handle(openURL: url)
            }
            .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                SceneDelegateProxy.shared.handle(userActivity: activity)
            }
        }
    }
}
