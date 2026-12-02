import SwiftUI
import UIKit
import UserNotifications

/// Push alerts from the beacon-push Cloudflare Worker (https://beacon-push.dmurray-5fa.workers.dev).
/// The app registers its device token with the topics the person picked; the Worker checks the public ArcGIS layers
/// every 2 minutes and pushes what's new. Nothing here signs in to ArcGIS.
enum PushTopic: String, CaseIterable, Identifiable {
    case reports, lifelines, alerts
    var id: String { rawValue }
    var title: String {
        switch self {
        case .reports: return "New responder storm reports"
        case .lifelines: return "Lifeline status changes"
        case .alerts: return "BOCO ALERT messages"
        }
    }
    var icon: String {
        switch self {
        case .reports: return "cloud.bolt.rain"
        case .lifelines: return "waveform.path.ecg"
        case .alerts: return "megaphone"
        }
    }
}

struct InboxItem: Codable, Identifiable, Hashable {
    let topic: String
    let title: String
    let body: String
    let ref: String?
    let at: Double
    var id: String { "\(topic)-\(ref ?? "")-\(Int(at))" }
    var date: Date { Date(timeIntervalSince1970: at / 1000) }
}

@MainActor
final class PushCenter: ObservableObject {
    static let shared = PushCenter()
    static let base = URL(string: "https://beacon-push.dmurray-5fa.workers.dev")!

    @Published var status: UNAuthorizationStatus = .notDetermined
    @Published var topics: Set<String>
    @Published var inbox: [InboxItem] = []
    @Published var registered = false
    @Published var error: String?
    @Published var unread = 0

    private let d = UserDefaults.standard
    private var token: String? { d.string(forKey: "pushToken") }

    init() {
        if let saved = d.array(forKey: "pushTopics") as? [String] { topics = Set(saved) } else { topics = Set(PushTopic.allCases.map(\.rawValue)) }
        if let data = d.data(forKey: "inbox"), let items = try? JSONDecoder().decode([InboxItem].self, from: data) { inbox = items }
        unread = d.integer(forKey: "unread")
    }

    func checkAuthorization() async {
        status = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        if status == .authorized || status == .provisional { UIApplication.shared.registerForRemoteNotifications() }
    }

    /// Asks once for permission, then registers with Apple; the token comes back to PushDelegate.
    func enable() async {
        do {
            let ok = try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])
            await checkAuthorization()
            if !ok { error = "Notifications are off for BEACON. Turn them on in Settings › Notifications › BEACON." }
        } catch { self.error = error.localizedDescription }
    }

    func setTopic(_ t: PushTopic, on: Bool) {
        if on { topics.insert(t.rawValue) } else { topics.remove(t.rawValue) }
        d.set(Array(topics), forKey: "pushTopics")
        Task { await register() }
    }

    func gotToken(_ data: Data) {
        d.set(data.map { String(format: "%02x", $0) }.joined(), forKey: "pushToken")
        Task { await register() }
    }

    /// Sends the token and topics to beacon-push. With no topics, the device is removed.
    func register() async {
        guard let token else { return }
        var req = URLRequest(url: Self.base.appendingPathComponent("register"))
        req.httpMethod = topics.isEmpty ? "DELETE" : "POST"
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["token": token, "topics": Array(topics), "app": "beacon"])
        do {
            let (_, r) = try await Config.session.data(for: req)
            registered = (r as? HTTPURLResponse)?.statusCode == 200 && !topics.isEmpty
            error = registered || topics.isEmpty ? nil : "BEACON couldn't sign this phone up for alerts. It will try again next time the app opens."
        } catch {
            registered = false
            self.error = "No connection to the alert service. BEACON will try again next time it opens."
        }
    }

    func refreshInbox() async {
        do {
            let (data, _) = try await Config.session.data(from: Self.base.appendingPathComponent("inbox"))
            struct R: Decodable { let items: [InboxItem] }
            let items = try JSONDecoder().decode(R.self, from: data).items
            let newest = inbox.first?.at ?? 0
            let fresh = items.filter { $0.at > newest && topics.contains($0.topic) }.count
            inbox = items
            if fresh > 0 && BeaconNav.shared.tab != .alerts { unread += fresh; d.set(unread, forKey: "unread") }
            if let enc = try? JSONEncoder().encode(items) { d.set(enc, forKey: "inbox") }
        } catch { /* keep the saved list */ }
    }

    func markRead() {
        unread = 0
        d.set(0, forKey: "unread")
        UNUserNotificationCenter.current().setBadgeCount(0)
    }
}

/// Receives the device token and notification taps.
final class PushDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        Task { @MainActor in PushCenter.shared.gotToken(deviceToken) }
    }
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        Task { @MainActor in PushCenter.shared.error = "Apple didn't give BEACON a notification address: \(error.localizedDescription)" }
    }
    // Show alerts while the app is open, too.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        Task { @MainActor in await PushCenter.shared.refreshInbox() }
        return [.banner, .sound, .list]
    }
    // A tap opens the right tab.
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let topic = response.notification.request.content.userInfo["topic"] as? String
        await MainActor.run {
            BeaconNav.shared.tab = topic == "reports" ? .storm : (topic == "lifelines" ? .guide : .alerts)
        }
        await PushCenter.shared.refreshInbox()
    }
}

struct AlertsView: View {
    @EnvironmentObject private var push: PushCenter

    var body: some View {
        NavigationStack {
            List {
                Section {
                    if push.status == .authorized || push.status == .provisional {
                        ForEach(PushTopic.allCases) { t in
                            Toggle(isOn: Binding(get: { push.topics.contains(t.rawValue) }, set: { push.setTopic(t, on: $0) })) {
                                Label(t.title, systemImage: t.icon)
                            }
                            .tint(Theme.gold)
                        }
                        if push.registered {
                            Label("This phone gets these alerts.", systemImage: "checkmark.circle").font(.footnote).foregroundStyle(Theme.muted)
                        }
                    } else if push.status == .denied {
                        Text("Notifications are off for BEACON.").font(.headline)
                        Button("Open Settings") {
                            if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
                        }
                    } else {
                        Text("Get a notification for new responder storm reports, lifeline status changes and BOCO ALERT messages.")
                            .font(.subheadline)
                        Button { Task { await push.enable() } } label: {
                            Text("Turn on alerts").bold().frame(maxWidth: .infinity).padding(.vertical, 6)
                        }
                        .buttonStyle(.borderedProminent).tint(Theme.red).foregroundStyle(.white)
                    }
                    if let e = push.error { Text(e).font(.footnote).foregroundStyle(Theme.gold) }
                } header: { Text("PUSH ALERTS") }

                Section {
                    if push.inbox.isEmpty {
                        Text("No alerts yet.").foregroundStyle(Theme.muted)
                    }
                    ForEach(push.inbox) { i in
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(label(i.topic)).font(.custom("IBMPlexMono-Medium", size: 11)).tracking(1.2)
                                    .foregroundStyle(i.topic == "alerts" ? Theme.red : Theme.gold)
                                Spacer()
                                Text(i.date, style: .relative).font(.caption2).foregroundStyle(Theme.muted)
                            }
                            Text(i.title).font(.headline)
                            if !i.body.isEmpty { Text(i.body).font(.subheadline).foregroundStyle(Theme.muted) }
                        }
                        .padding(.vertical, 4)
                    }
                } header: { Text("RECENT") } footer: {
                    Text("Life-threatening emergencies: call 911. BOCO ALERT messages also go out by text and email to people signed up at botetourtva.gov.")
                }
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background(Theme.page)
            .refreshable { await push.refreshInbox() }
            .navigationTitle("ALERTS")
            .navigationBarTitleDisplayMode(.inline)
            .brandNavBar()
        }
        .onAppear { push.markRead() }
    }

    private func label(_ topic: String) -> String {
        switch topic {
        case "reports": return "RESPONDER REPORT"
        case "lifelines": return "LIFELINE"
        case "alerts": return "BOCO ALERT"
        default: return topic.uppercased()
        }
    }
}
