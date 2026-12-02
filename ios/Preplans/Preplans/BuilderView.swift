import SwiftUI
import WebKit
import UIKit
import CoreLocation

/// The Preplan Builder: the same page as the website (preplan.html), built into the app (builder.html), in a web view.
/// The app answers the page's requests that a web view can't do on its own:
/// ArcGIS sign-in (system sign-in sheet), "use my location" (Core Location), and Print / Save as PDF (AirPrint).
struct BuilderScreen: View {
    @StateObject private var web = BuilderWeb()

    var body: some View {
        BuilderWebView(web: web)
            .ignoresSafeArea()
            .background(Theme.page.ignoresSafeArea())
            .onAppear { web.start() }
    }
}

@MainActor
final class BuilderWeb: NSObject, ObservableObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    let view: WKWebView
    private var started = false
    private let signIn = ArcSignIn()
    private let locator = Locator()
    private var printJob: PrintJob?

    override init() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()          // drafts, photos and settings stay between launches
        config.allowsInlineMediaPlayback = true
        config.preferences.javaScriptCanOpenWindowsAutomatically = true
        config.setURLSchemeHandler(PageServer(), forURLScheme: AppConfig.scheme)
        config.userContentController.addUserScript(WKUserScript(source: Self.bootScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        view = WKWebView(frame: .zero, configuration: config)
        super.init()
        config.userContentController.add(self, name: "beacon")
        view.navigationDelegate = self
        view.uiDelegate = self
        view.isOpaque = false
        view.backgroundColor = UIColor(Theme.page)
        view.scrollView.backgroundColor = UIColor(Theme.page)
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.allowsBackForwardNavigationGestures = false
        if #available(iOS 16.4, *) { view.isInspectable = true }
    }

    func start() {
        guard !started else { return }
        started = true
        view.load(URLRequest(url: AppConfig.startURL))
    }

    /// Runs before the page: tells it it's inside the app, and gives it native sign-in, print and location.
    static var bootScript: String {
        let ver = "b" + (Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "?")
        return """
        (function () {
          function post(m) { try { window.webkit.messageHandlers.beacon.postMessage(m); } catch (e) {} }
          window.BEACON_APP = {
            name: 'Preplans', ver: '\(ver)',
            signIn: function () { post({ type: 'signin' }); },
            print: function (html, name) { post({ type: 'print', html: String(html || ''), name: String(name || 'Preplan') }); }
          };
          // "Use my location": answered by the app (Core Location), so it works the same on every iPad and iPhone.
          var n = 0, waiting = {};
          window.__beaconLoc = function (id, r) {
            var c = waiting[id]; if (!c) return; delete waiting[id];
            if (r && r.ok) { if (c[0]) c[0]({ coords: { latitude: r.lat, longitude: r.lng, accuracy: r.acc, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp: Date.now() }); }
            else if (c[1]) c[1]({ code: (r && r.code) || 2, message: (r && r.msg) || 'Location unavailable', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
          };
          var geo = {
            getCurrentPosition: function (ok, no, o) {
              var id = ++n; waiting[id] = [ok, no]; post({ type: 'locate', id: id });
              setTimeout(function () { var c = waiting[id]; if (c) { delete waiting[id]; if (c[1]) c[1]({ code: 3, message: 'Timed out', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }); } }, ((o && o.timeout) || 15000) + 3000);
            },
            watchPosition: function (ok, no, o) { this.getCurrentPosition(ok, no, o); return 0; },
            clearWatch: function () {}
          };
          try { Object.defineProperty(Navigator.prototype, 'geolocation', { get: function () { return geo; }, configurable: true }); }
          catch (e) { try { Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true }); } catch (e2) {} }
        })();
        """
    }

    // MARK: messages from the page
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let b = m.body as? [String: Any], let type = b["type"] as? String else { return }
        switch type {
        case "signin":
            signIn.start { [weak self] result in self?.finishSignIn(result) }
        case "locate":
            let id = b["id"] as? Int ?? 0
            locator.once { [weak self] r in
                let js: String
                switch r {
                case .success(let loc):
                    js = "window.__beaconLoc(\(id),{ok:true,lat:\(loc.coordinate.latitude),lng:\(loc.coordinate.longitude),acc:\(max(0, loc.horizontalAccuracy))})"
                case .failure(let e):
                    js = "window.__beaconLoc(\(id),{ok:false,code:\(e.code),msg:\(Self.jsString(e.message))})"
                }
                self?.view.evaluateJavaScript(js)
            }
        case "print":
            let html = b["html"] as? String ?? ""
            guard !html.isEmpty else { return }
            printJob = PrintJob(html: html, name: b["name"] as? String ?? "Preplan", from: view) { [weak self] in self?.printJob = nil }
        default: break
        }
    }

    /// Hand the ArcGIS sign-in to the page (the same place the website keeps it) and reload, so it opens signed in.
    private func finishSignIn(_ result: Result<ArcSignIn.Auth, ArcSignIn.Failure>) {
        switch result {
        case .success(let a):
            let auth: [String: Any] = ["token": a.token, "exp": a.expiresMs, "refresh": a.refresh ?? NSNull(), "user": a.user ?? NSNull()]
            guard let data = try? JSONSerialization.data(withJSONObject: auth), let json = String(data: data, encoding: .utf8) else { return }
            view.evaluateJavaScript("localStorage.setItem(\(Self.jsString(AppConfig.authKey)), \(Self.jsString(json))); location.reload();")
        case .failure(.cancelled):
            break
        case .failure(.failed(let msg)):
            toast("Sign-in failed: " + msg)
        }
    }

    private func toast(_ msg: String) {
        view.evaluateJavaScript("try{CP.ui.toast(\(Self.jsString(msg)),'err',7000)}catch(e){}")
    }

    static func jsString(_ s: String) -> String {
        let data = (try? JSONSerialization.data(withJSONObject: [s])) ?? Data("[\"\"]".utf8)
        let arr = String(data: data, encoding: .utf8) ?? "[\"\"]"
        return String(arr.dropFirst().dropLast())
    }

    // MARK: links: anything outside the builder opens in Safari (or Mail, Phone, Maps)
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let u = a.request.url, let sc = u.scheme?.lowercased() else { return .cancel }
        if sc == AppConfig.scheme || sc == "about" || sc == "blob" || sc == "data" { return .allow }
        if ["mailto", "sms", "tel", "maps", "facetime"].contains(sc) { await UIApplication.shared.open(u); return .cancel }
        if a.targetFrame?.isMainFrame ?? true { await UIApplication.shared.open(u); return .cancel }
        return .allow
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, let sc = u.scheme?.lowercased(), sc == "http" || sc == "https" { UIApplication.shared.open(u) }
        return nil
    }

    // page dialogs are really asked, never answered on the person's behalf
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage msg: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: msg, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in done() })
        guard let vc = topController() else { done(); return }
        vc.present(a, animated: true)
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage msg: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: msg, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in done(false) })
        a.addAction(UIAlertAction(title: "OK", style: .destructive) { _ in done(true) })
        guard let vc = topController() else { done(false); return }
        vc.present(a, animated: true)
    }
    private func topController() -> UIViewController? {
        var vc = view.window?.rootViewController
        while let p = vc?.presentedViewController { vc = p }
        return vc
    }
    // if iPadOS ever stops the page's process, reload it (drafts are saved on the device as they are typed)
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }
}

struct BuilderWebView: UIViewRepresentable {
    let web: BuilderWeb
    func makeUIView(context: Context) -> WKWebView { web.view }
    func updateUIView(_ v: WKWebView, context: Context) {}
}

/// Serves the built-in page at beacon-preplans://app/…, so it has a normal web address of its own inside the app.
final class PageServer: NSObject, WKURLSchemeHandler {
    func webView(_ w: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let name = url.lastPathComponent
        guard name.isEmpty || name == "/" || name.hasSuffix(".html"),
              let file = Bundle.main.url(forResource: AppConfig.pageFile, withExtension: "html"),
              let data = try? Data(contentsOf: file) else {
            let r = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "text/plain"])!
            task.didReceive(r); task.didReceive(Data()); task.didFinish(); return
        }
        let r = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                headerFields: ["Content-Type": "text/html; charset=utf-8", "Content-Length": String(data.count), "Cache-Control": "no-store"])!
        task.didReceive(r)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ w: WKWebView, stop task: WKURLSchemeTask) {}
}

/// One location fix for "use my location".
@MainActor
final class Locator: NSObject, CLLocationManagerDelegate {
    struct Failure: Error { let code: Int; let message: String }
    private let mgr = CLLocationManager()
    private var waiting: [(Result<CLLocation, Failure>) -> Void] = []

    override init() {
        super.init()
        mgr.delegate = self
        mgr.desiredAccuracy = kCLLocationAccuracyBest
    }

    func once(_ done: @escaping (Result<CLLocation, Failure>) -> Void) {
        waiting.append(done)
        switch mgr.authorizationStatus {
        case .notDetermined: mgr.requestWhenInUseAuthorization()
        case .denied, .restricted: finish(.failure(Failure(code: 1, message: "Location is off for Preplans. Turn it on in Settings → Preplans → Location, or tap the map instead.")))
        default: mgr.requestLocation()
        }
    }
    private func finish(_ r: Result<CLLocation, Failure>) {
        let list = waiting; waiting = []
        list.forEach { $0(r) }
    }
    nonisolated func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        Task { @MainActor in
            guard !self.waiting.isEmpty else { return }
            switch m.authorizationStatus {
            case .notDetermined: break
            case .denied, .restricted: self.finish(.failure(Failure(code: 1, message: "Location is off for Preplans. Turn it on in Settings → Preplans → Location, or tap the map instead.")))
            default: m.requestLocation()
            }
        }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didUpdateLocations locs: [CLLocation]) {
        guard let l = locs.last else { return }
        Task { @MainActor in self.finish(.success(l)) }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didFailWithError e: Error) {
        Task { @MainActor in self.finish(.failure(Failure(code: 2, message: "No location fix yet. Step outside or tap the map instead."))) }
    }
}

/// Print or save a preplan as a PDF. The print page has map tiles and photos, so it is laid out in its own
/// web view first (images loaded), then handed to AirPrint; Share → Save to Files in the preview makes a PDF.
@MainActor
final class PrintJob: NSObject, WKNavigationDelegate {
    private let web: WKWebView
    private let name: String
    private weak var host: UIView?
    private let done: () -> Void

    init(html: String, name: String, from host: UIView, done: @escaping () -> Void) {
        self.web = WKWebView(frame: CGRect(x: 0, y: 0, width: 816, height: 1056))
        self.name = name
        self.host = host
        self.done = done
        super.init()
        web.navigationDelegate = self
        web.loadHTMLString(html, baseURL: URL(string: "https://botetourt.maps.arcgis.com/"))
    }

    func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
        // give the map tiles and photos a moment to draw
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in self?.present() }
    }
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { done() }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { done() }

    private func present() {
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = name
        let pc = UIPrintInteractionController.shared
        pc.printInfo = info
        pc.printFormatter = web.viewPrintFormatter()
        let finish: UIPrintInteractionController.CompletionHandler = { [weak self] _, _, _ in self?.done() }
        if UIDevice.current.userInterfaceIdiom == .pad, let h = host {
            pc.present(from: CGRect(x: h.bounds.midX, y: h.bounds.maxY - 80, width: 1, height: 1), in: h, animated: true, completionHandler: finish)
        } else {
            pc.present(animated: true, completionHandler: finish)
        }
    }
}
