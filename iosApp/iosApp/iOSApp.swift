import SwiftUI
import UIKit
import Shared

// The whole app is Compose (shared/, MainViewController.kt); this only hosts it,
// and hides the status bar and the home indicator while the video has the whole
// screen (SystemChrome, Fullscreen.ios.kt).
@main
struct iOSApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate
    @StateObject private var chrome = Chrome()

    var body: some Scene {
        WindowGroup {
            ComposeView()
                .ignoresSafeArea()
                .statusBarHidden(chrome.fullscreen)
                .persistentSystemOverlays(chrome.fullscreen ? .hidden : .automatic)
        }
    }
}

/** Kotlin's SystemChrome, for SwiftUI. */
final class Chrome: ObservableObject {
    @Published var fullscreen = false

    init() {
        SystemChrome.shared.observe { [weak self] on in
            self?.fullscreen = on.boolValue
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate {
    // Notifications (IosNotifications.kt): the background check's task and the
    // notification tap handler must be set before launching finishes.
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        IosNotifications.shared.launch()
        return true
    }

    // Full screen is sideways only, either way up; otherwise as Info.plist allows.
    func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
        if SystemChrome.shared.fullscreen { return .landscape }
        return UIDevice.current.userInterfaceIdiom == .pad ? .all : .allButUpsideDown
    }
}

struct ComposeView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> UIViewController {
        ComposeHost()
    }

    func updateUIViewController(_ uiViewController: UIViewController, context: Context) {}
}

/// Holds Compose's view controller and tells Kotlin when the window starts and
/// ends changing size (ScreenTurns, Keyboard.ios.kt): the phone turning, either
/// way round, or an iPad's window resized. Compose's own view controller gets
/// the same calls through super.
final class ComposeHost: UIViewController {
    private let content = MainViewControllerKt.MainViewController()

    override func viewDidLoad() {
        super.viewDidLoad()
        addChild(content)
        content.view.frame = view.bounds
        content.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(content.view)
        content.didMove(toParent: self)
    }

    override var childForStatusBarHidden: UIViewController? { content }
    override var childForHomeIndicatorAutoHidden: UIViewController? { content }

    override func viewWillTransition(to size: CGSize, with coordinator: UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to: size, with: coordinator)
        ScreenTurns.shared.willTurn()
        coordinator.animate(alongsideTransition: nil) { _ in ScreenTurns.shared.didTurn() }
    }
}
