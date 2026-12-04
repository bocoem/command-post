import SwiftUI
import WebKit

/// EM Operations (Dec 4 2026): the app now opens the live EM Operations hub, the same ArcGIS Experience
/// people use on a computer, so iPhone, iPad and Mac all show one BEACON. ArcGIS sign-in happens in the page
/// and is kept between launches. Push alerts stay native behind the bell.
enum EMOps {
    static let home = URL(string: "https://experience.arcgis.com/experience/0ed836c463984dcc86ab3e1a6d36831a/")!
    /// Hosts that stay inside the app. Everything else (Field Maps, phone numbers, other sites) opens outside.
    static func isInside(_ host: String?) -> Bool {
        guard let h = host?.lowercased() else { return true }
        let inside = ["arcgis.com", "arcgisonline.com", "esri.com", "botetourtva.gov",
                      "dmurray-5fa.workers.dev", "bocoem.org", "microsoftonline.com", "live.com", "office.com"]
        return inside.contains { h == $0 || h.hasSuffix("." + $0) }
    }
}

/// One WKWebView for the hub, kept alive for the life of the app so sign-in and page state survive tab switches.
@MainActor
final class EMOpsModel: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate {
    static let shared = EMOpsModel()

    @Published var loading = true
    @Published var canGoBack = false
    @Published var failed: String?
    @Published var popup: PopupPage?

    let config: WKWebViewConfiguration
    let web: WKWebView
    private var watches: [NSKeyValueObservation] = []

    struct PopupPage: Identifiable { let id = UUID(); let view: WKWebView }

    override init() {
        let c = WKWebViewConfiguration()
        c.websiteDataStore = .default()            // keeps the ArcGIS sign-in between launches
        c.allowsInlineMediaPlayback = true
        c.preferences.javaScriptCanOpenWindowsAutomatically = true
        c.defaultWebpagePreferences.preferredContentMode = .recommended   // phone layout on iPhone, desktop on iPad and Mac
        config = c
        web = WKWebView(frame: .zero, configuration: c)
        super.init()
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.isOpaque = false
        web.backgroundColor = UIColor(Theme.navy)
        web.scrollView.backgroundColor = UIColor(Theme.navy)
        web.customUserAgent = nil
        web.isInspectable = true
        // The hub changes pages without full loads, so watch Back and loading directly.
        watches = [
            web.observe(\.canGoBack, options: [.new]) { [weak self] w, _ in Task { @MainActor in self?.canGoBack = w.canGoBack } },
            web.observe(\.isLoading, options: [.new]) { [weak self] w, _ in Task { @MainActor in self?.loading = w.isLoading } },
        ]
        web.load(URLRequest(url: EMOps.home))
    }

    func goHome() { failed = nil; web.load(URLRequest(url: EMOps.home)) }
    func reload() {
        failed = nil
        if web.url == nil { goHome() } else { web.reload() }
    }
    func back() { if web.canGoBack { web.goBack() } }

    // MARK: Navigation

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .allow }
        let scheme = url.scheme?.lowercased() ?? ""
        if scheme != "http" && scheme != "https" && scheme != "about" && scheme != "blob" && scheme != "data" {
            _ = await UIApplication.shared.open(url)      // tel:, mailto:, arcgis-fieldmaps:, sms:
            return .cancel
        }
        if action.navigationType == .linkActivated, action.targetFrame?.isMainFrame == true, !EMOps.isInside(url.host) {
            _ = await UIApplication.shared.open(url)
            return .cancel
        }
        return .allow
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        if webView === web { loading = true }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard webView === web else { return }
        loading = false; failed = nil; canGoBack = web.canGoBack
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { fail(webView, error) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { fail(webView, error) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

    private func fail(_ webView: WKWebView, _ error: Error) {
        guard webView === web else { return }
        loading = false; canGoBack = web.canGoBack
        let e = error as NSError
        if e.domain == NSURLErrorDomain && e.code == NSURLErrorCancelled { return }
        if e.domain == "WebKitErrorDomain" && e.code == 102 { return }   // frame load interrupted (handed to another app)
        failed = e.domain == NSURLErrorDomain && [NSURLErrorNotConnectedToInternet, NSURLErrorNetworkConnectionLost,
                                                   NSURLErrorTimedOut, NSURLErrorCannotFindHost].contains(e.code)
            ? "No connection. EM Operations needs a signal or Wi-Fi."
            : e.localizedDescription
    }

    // MARK: New windows

    /// A tool that opens a new tab: sign-in windows (ArcGIS, the BEACON gate) open in a sheet sharing this
    /// configuration so they can hand the result back to the page; other new tabs open in Safari or their app.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        let url = action.request.url
        let s = url?.absoluteString.lowercased() ?? ""
        let isSignIn = s.isEmpty || s.hasPrefix("about:") || s.contains("oauth2") || s.contains("signin")
            || s.contains("sign-in") || s.contains("/sharing/rest/oauth") || s.contains("login")
        if isSignIn || windowFeatures.width != nil {
            let child = WKWebView(frame: .zero, configuration: configuration)
            child.navigationDelegate = self
            child.uiDelegate = self
            popup = PopupPage(view: child)
            return child
        }
        if let url {
            if EMOps.isInside(url.host) { webView.load(URLRequest(url: url)) } else { UIApplication.shared.open(url) }
        }
        return nil
    }

    func webViewDidClose(_ webView: WKWebView) {
        if popup?.view === webView { popup = nil }
    }

    // MARK: Dialogs

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo) async {
        _ = await present(message, cancel: false)
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await present(message, cancel: true)
    }

    private func present(_ message: String, cancel: Bool) async -> Bool {
        await withCheckedContinuation { done in
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            if cancel { a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in done.resume(returning: false) }) }
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in done.resume(returning: true) })
            guard let top = Self.topController() else { done.resume(returning: false); return }
            top.present(a, animated: true)
        }
    }

    static func topController() -> UIViewController? {
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            .first { $0.activationState == .foregroundActive } ?? UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
        var top = scene?.windows.first { $0.isKeyWindow }?.rootViewController
        while let p = top?.presentedViewController { top = p }
        return top
    }
}

struct WebHost: UIViewRepresentable {
    let view: WKWebView
    func makeUIView(context: Context) -> WKWebView { view }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

/// The app's one screen: EM Operations full height, with a slim bar for Back, Home, Reload and Alerts.
struct EMOpsRoot: View {
    @EnvironmentObject private var nav: BeaconNav
    @EnvironmentObject private var push: PushCenter
    @StateObject private var model = EMOpsModel.shared

    private var alertsShown: Binding<Bool> {
        Binding(get: { nav.tab == .alerts }, set: { if !$0 { nav.tab = .guide } })
    }

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                WebHost(view: model.web)
                if let msg = model.failed {
                    VStack(spacing: 14) {
                        Image(systemName: "wifi.exclamationmark").font(.system(size: 44)).foregroundStyle(Theme.gold)
                        Text("EM Operations didn't load").font(.title3.bold())
                        Text(msg).font(.subheadline).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                        Button { model.reload() } label: {
                            Text("Try again").bold().padding(.horizontal, 28).padding(.vertical, 8)
                        }
                        .buttonStyle(.borderedProminent).tint(Theme.gold).foregroundStyle(Theme.navy)
                    }
                    .padding(32)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Theme.navy)
                }
            }
            .overlay(alignment: .top) {
                if model.loading && model.failed == nil {
                    ProgressView().progressViewStyle(.linear).tint(Theme.gold).frame(height: 2)
                }
            }
            bar
        }
        .background(Theme.navy.ignoresSafeArea())
        .sheet(item: $model.popup) { p in
            NavigationStack {
                WebHost(view: p.view)
                    .ignoresSafeArea(edges: .bottom)
                    .navigationTitle("Sign in")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { model.popup = nil } } }
            }
        }
        .sheet(isPresented: alertsShown) {
            AlertsView()
                .presentationDetents([.medium, .large])
        }
    }

    private var bar: some View {
        HStack(spacing: 0) {
            barButton("chevron.backward", "Back", enabled: model.canGoBack) { model.back() }
            barButton("house", "Home") { model.goHome() }
            barButton("arrow.clockwise", "Reload") { model.reload() }
            Button { nav.tab = .alerts } label: {
                VStack(spacing: 2) {
                    Image(systemName: push.unread > 0 ? "bell.badge.fill" : "bell").font(.system(size: 19))
                    Text("Alerts").font(.caption2)
                }
                .frame(maxWidth: .infinity, minHeight: 44)
                .overlay(alignment: .topTrailing) {
                    if push.unread > 0 {
                        Text("\(push.unread)").font(.caption2.bold()).foregroundStyle(.white)
                            .padding(.horizontal, 5).padding(.vertical, 1)
                            .background(Capsule().fill(Theme.red))
                            .offset(x: -18, y: -2)
                    }
                }
            }
            .accessibilityLabel(push.unread > 0 ? "Alerts, \(push.unread) new" : "Alerts")
        }
        .foregroundStyle(Theme.gold)
        .padding(.top, 6)
        .padding(.bottom, 2)
        .background(Theme.navy.ignoresSafeArea(edges: .bottom))
        .overlay(alignment: .top) { Rectangle().fill(Theme.gold.opacity(0.35)).frame(height: 1) }
    }

    private func barButton(_ icon: String, _ label: String, enabled: Bool = true, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 2) {
                Image(systemName: icon).font(.system(size: 19))
                Text(label).font(.caption2)
            }
            .frame(maxWidth: .infinity, minHeight: 44)
        }
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.4)
        .accessibilityLabel(label)
    }
}
