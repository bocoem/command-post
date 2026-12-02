import SwiftUI
import UserNotifications

/// BEACON: one app for county responders and partners (Dec 2026).
///   Guide   – the EOP Field Guide (read from the published EM Field Guide in ArcGIS, works offline) and lifeline status
///   Storm   – Stormwatch: storm report map, report lists and info
///   Forms   – every no-sign-in Survey123 form: storm reports, house checks, lifeline report, check-in, POD tally,
///             family check-in, volunteer sign-up
///   Alerts  – push alerts from the beacon-push service (new responder reports, lifeline changes, BOCO ALERT
///             messages) and the list of recent ones
/// Everything is read from or written to ArcGIS through public, add-only Survey123 forms and public read-only views:
/// no ArcGIS sign-in in the app.
@main
struct BEACONApp: App {
    @UIApplicationDelegateAdaptor(PushDelegate.self) private var pushDelegate
    @Environment(\.scenePhase) private var phase
    @StateObject private var store = GuideStore.shared
    @StateObject private var lifelines = LifelineStore.shared
    @StateObject private var router = Router.shared
    @StateObject private var feed = Feed.shared
    @StateObject private var push = PushCenter.shared
    @StateObject private var nav = BeaconNav.shared

    init() {
        BrandAppearance.apply()
        WebWarmup.start()
        // Keep report photos on the phone so Reports and Map still show them without a connection.
        URLCache.shared = URLCache(memoryCapacity: 50_000_000, diskCapacity: 400_000_000)
    }

    var body: some Scene {
        WindowGroup {
            BeaconRoot()
                .environmentObject(store)
                .environmentObject(lifelines)
                .environmentObject(router)
                .environmentObject(feed)
                .environmentObject(push)
                .environmentObject(nav)
                .tint(Theme.gold)
                .preferredColorScheme(.dark)
                .task {
                    await store.loadSaved()
                    Task { await lifelines.refresh(force: true) }
                    Task { await push.refreshInbox() }
                    await push.checkAuthorization()
                    await store.refresh()
                }
        }
        .onChange(of: phase) { _, p in
            guard p == .active else { return }
            Task {
                await feed.refresh()
                await push.refreshInbox()
                if store.isLoaded {
                    await lifelines.refresh()
                    await store.refresh()
                }
            }
        }
    }
}

/// The app's four tabs.
enum BeaconTab: Hashable { case guide, storm, forms, alerts }

/// Stormwatch's own page names, kept so its Map, Info and header buttons work as they do in the Stormwatch app.
enum AppTab: Hashable { case map, reports, submit, info, housecheck }

/// Which tab is showing, and which form to open in Forms. A push notification or a Stormwatch button can change it.
@MainActor
final class BeaconNav: ObservableObject {
    static let shared = BeaconNav()
    @Published var tab: BeaconTab = .guide
    @Published var formPath: [PublicForm] = []

    func openForm(_ f: PublicForm) {
        tab = .forms
        formPath = [f]
    }
}

struct BeaconRoot: View {
    @EnvironmentObject private var nav: BeaconNav
    @EnvironmentObject private var push: PushCenter

    var body: some View {
        TabView(selection: $nav.tab) {
            GuideRootView()
                .tabItem { Label("Guide", systemImage: "book.closed") }.tag(BeaconTab.guide)
            StormRoot()
                .tabItem { Label("Storm", systemImage: "cloud.bolt.rain") }.tag(BeaconTab.storm)
            FormsHub()
                .tabItem { Label("Forms", systemImage: "square.and.pencil") }.tag(BeaconTab.forms)
            AlertsView()
                .tabItem { Label("Alerts", systemImage: "bell") }.tag(BeaconTab.alerts)
                .badge(push.unread)
        }
    }
}

// MARK: - Storm

/// Stormwatch's Map, Reports and Info pages under its own header. Submit and House Check open in Forms.
struct StormRoot: View {
    @EnvironmentObject private var nav: BeaconNav
    @State private var page: AppTab = .map

    private var pageBinding: Binding<AppTab> {
        Binding(get: { page }, set: { v in
            switch v {
            case .submit: nav.openForm(.stormReport)
            case .housecheck: nav.openForm(.houseCheck)
            default: page = v
            }
        })
    }

    var body: some View {
        VStack(spacing: 0) {
            AppHeader(tab: pageBinding)
            Picker("Page", selection: pageBinding) {
                Text("Map").tag(AppTab.map)
                Text("Reports").tag(AppTab.reports)
                Text("Info").tag(AppTab.info)
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(SWTheme.page)
            Group {
                switch page {
                case .reports: ReportsTab()
                case .info: InfoTab(tab: pageBinding)
                default: MapTab(tab: pageBinding)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .background(SWTheme.navy.ignoresSafeArea(edges: .top))
    }
}

// MARK: - Forms

/// The public Survey123 forms. None needs a sign-in; each only adds a record. Survey123 saves it and starts any alert flows.
enum PublicForm: String, CaseIterable, Identifiable, Hashable {
    case stormReport, houseCheck, lifeline, checkIn, podTally, familyCheckIn, volunteer
    var id: String { rawValue }

    var title: String {
        switch self {
        case .stormReport: return "Storm situation report"
        case .houseCheck: return "House check"
        case .lifeline: return "Update my lifeline"
        case .checkIn: return "Responder check-in / out"
        case .podTally: return "POD distribution tally"
        case .familyCheckIn: return "Family check-in"
        case .volunteer: return "Volunteer sign-up"
        }
    }
    var detail: String {
        switch self {
        case .stormReport: return "Flooding, roads, trees, power lines and damage from the field. Goes to EM, and to NWS or VDOT when it applies."
        case .houseCheck: return "Welfare check at a home. Details stay with House Check reviewers."
        case .lifeline: return "Lifeline leads: Stabilized, Impacted or Destabilized, and what changed."
        case .checkIn: return "Check in on arrival (ICS 211). To check out, fill it in again with Checked Out."
        case .podTally: return "Loads received, items handed out and households served at a POD."
        case .familyCheckIn: return "For families at a reunification site: looking for someone, safe, or picking up a child."
        case .volunteer: return "Sign up to volunteer with Emergency Management."
        }
    }
    var icon: String {
        switch self {
        case .stormReport: return "cloud.bolt.rain"
        case .houseCheck: return "house"
        case .lifeline: return "waveform.path.ecg"
        case .checkIn: return "person.badge.clock"
        case .podTally: return "shippingbox"
        case .familyCheckIn: return "figure.2.and.child.holdinghands"
        case .volunteer: return "hand.raised"
        }
    }
    /// Survey123 form item. The lifeline form's address comes from the published guide instead.
    var item: String? {
        switch self {
        case .stormReport: return ReportForm.responder.formItem
        case .houseCheck: return ReportForm.housecheck.formItem
        case .lifeline: return nil
        case .checkIn: return "8e8b061ab7424a14b9d99d9ab77e64f4"
        case .podTally: return "d040ce1cee7b4678865a68daeb17b79c"
        case .familyCheckIn: return "beb3f36b58c14c24a2c80813b341055e"
        case .volunteer: return "1eb82dd5f6014779aaf328effeef5e4a"
        }
    }
    var url: URL? {
        item.map { URL(string: "https://survey123.arcgis.com/share/\($0)?portalUrl=https://botetourt.maps.arcgis.com&hide=footer")! }
    }
    var section: String {
        switch self {
        case .stormReport, .houseCheck, .lifeline: return "REPORT"
        case .checkIn, .podTally: return "INCIDENT"
        case .familyCheckIn, .volunteer: return "PUBLIC"
        }
    }
}

struct FormsHub: View {
    @EnvironmentObject private var nav: BeaconNav

    private let sections = ["REPORT", "INCIDENT", "PUBLIC"]

    var body: some View {
        NavigationStack(path: $nav.formPath) {
            List {
                Section {
                    Text("No sign-in. Each form only adds a report; nobody can read others' answers through it. Life-threatening? Radio or 911 first.")
                        .font(.footnote).foregroundStyle(Theme.muted)
                }
                ForEach(sections, id: \.self) { s in
                    Section(s) {
                        ForEach(PublicForm.allCases.filter { $0.section == s }) { f in
                            NavigationLink(value: f) {
                                HStack(alignment: .top, spacing: 12) {
                                    Image(systemName: f.icon).font(.title3).foregroundStyle(Theme.gold).frame(width: 30)
                                    VStack(alignment: .leading, spacing: 3) {
                                        Text(f.title).font(.headline)
                                        Text(f.detail).font(.footnote).foregroundStyle(Theme.muted)
                                    }
                                }
                                .padding(.vertical, 4)
                            }
                        }
                    }
                }
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background(Theme.page)
            .navigationTitle("FORMS")
            .navigationBarTitleDisplayMode(.inline)
            .brandNavBar()
            .navigationDestination(for: PublicForm.self) { f in
                Group {
                    if f == .lifeline { FormView() } else if let u = f.url { SurveyTab(title: f.title, url: u) }
                }
                .navigationTitle(f.title.uppercased())
                .navigationBarTitleDisplayMode(.inline)
                .brandNavBar()
            }
        }
    }
}
