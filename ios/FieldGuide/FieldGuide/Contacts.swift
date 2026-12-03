import SwiftUI

/// One phone number from the guide.
struct GuideContact: Identifiable, Hashable {
    let name: String
    let note: String
    let number: String          // as written in the guide
    let digits: String          // for dialing and de-duplicating
    var pages: [String]         // page ids that mention it
    var category: String = ""
    var alt: String = ""
    var id: String { digits }
    var isEmergency: Bool { digits == "911" }
}

/// The county contacts directory in ArcGIS (BOCO_Contacts_public: public rows that have a number).
/// Kept on the phone so it works without signal. Staff-only numbers are never in this view.
@MainActor
final class ContactDirectory: ObservableObject {
    static let shared = ContactDirectory()
    static let publicView = URL(string: "https://services6.arcgis.com/6h5xc2eGkGuRiFia/arcgis/rest/services/BOCO_Contacts_public/FeatureServer/0/query?where=1%3D1&outFields=name,organization,handles,notes,phone,phone_alt,category,sort_order&orderByFields=sort_order,name&resultRecordCount=2000&f=json")!
    @Published private(set) var rows: [GuideContact] = []
    private var lastTry: Date?
    private static var cacheURL: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("contacts.json")
    }

    init() { if let d = try? Data(contentsOf: Self.cacheURL) { rows = Self.parse(d) } }

    func refresh() async {
        if let t = lastTry, Date().timeIntervalSince(t) < 60 { return }
        lastTry = Date()
        guard let res = try? await Config.session.data(from: Self.publicView),
              (res.1 as? HTTPURLResponse)?.statusCode == 200 else { return }
        let d = res.0
        let parsed = Self.parse(d)
        guard !parsed.isEmpty else { return }
        rows = parsed
        try? d.write(to: Self.cacheURL, options: .atomic)
    }

    static func parse(_ d: Data) -> [GuideContact] {
        guard let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let feats = j["features"] as? [[String: Any]] else { return [] }
        return feats.compactMap { f in
            guard let a = f["attributes"] as? [String: Any], let phone = a["phone"] as? String, !phone.isEmpty else { return nil }
            let name = (a["name"] as? String) ?? (a["organization"] as? String) ?? phone
            let handles = (a["handles"] as? String) ?? "", extra = (a["notes"] as? String) ?? ""
            var c = GuideContact(name: name, note: [handles, extra].filter { !$0.isEmpty }.joined(separator: " · "), number: phone,
                                 digits: phone.filter(\.isNumber), pages: [])
            c.category = (a["category"] as? String) ?? ""
            c.alt = (a["phone_alt"] as? String) ?? ""
            return c
        }
    }
}

/// Builds the Contacts list from the guide itself, so ArcGIS stays the one place numbers are kept:
/// the Key Contacts page first (in its order), then any other number a guide page mentions.
/// Add a number to the Key Contacts page in EM Operations/EM Field Guide, publish, and it shows here.
enum ContactExtractor {
    private static let blockTags: Set<String> = ["div", "p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "summary", "td", "th",
                                                 "tr", "br", "ol", "ul", "details", "section", "table", "article", "header", "footer"]
    private static let phoneRx = try! NSRegularExpression(
        pattern: "(?<![\\d-])(?:1-)?\\(?\\d{3}\\)?[-. ]\\d{3}[-. ]\\d{4}(?!\\d)")

    static func contacts(in guide: Guide) -> [GuideContact] {
        let keyPage = guide.pages.values.first { $0.title.localizedCaseInsensitiveContains("contact") }
        var order: [String] = []
        var byDigits: [String: GuideContact] = [:]

        func add(from page: GuidePage) {
            for c in extract(page.html, pageID: page.id) {
                if var existing = byDigits[c.digits] {
                    if !existing.pages.contains(page.id) { existing.pages.append(page.id) }
                    if existing.note.isEmpty, !c.note.isEmpty, page.id == keyPage?.id {
                        existing = GuideContact(name: existing.name, note: c.note, number: existing.number,
                                                digits: existing.digits, pages: existing.pages)
                    }
                    byDigits[c.digits] = existing
                } else {
                    byDigits[c.digits] = c
                    order.append(c.digits)
                }
            }
        }
        if let keyPage { add(from: keyPage) }
        for section in guide.sections {
            for id in section.pageIDs where id != keyPage?.id {
                if let p = guide.pages[id] { add(from: p) }
            }
        }
        var list = order.compactMap { byDigits[$0] }
        if let i = list.firstIndex(where: \.isEmergency) { list.insert(list.remove(at: i), at: 0) }
        return list
    }

    /// Splits a page into its text blocks (inline tags such as strong/span/a stay inside a block).
    static func blocks(_ html: String) -> [String] {
        var s = html.replacingOccurrences(of: "(?is)<(style|script)[^>]*>.*?</\\1>", with: " ", options: .regularExpression)
        s = s.replacingOccurrences(of: "(?i)<\\s*/?\\s*([a-z0-9]+)[^>]*>", with: "\u{1F}$1\u{1F}", options: .regularExpression)
        var out: [String] = []
        var current = ""
        func flush() {
            let t = GuideParser.decodeEntities(current)
                .replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
                .trimmingCharacters(in: .whitespaces)
            if !t.isEmpty { out.append(t) }
            current = ""
        }
        let parts = s.components(separatedBy: "\u{1F}")
        for (i, part) in parts.enumerated() {
            if i % 2 == 1 {
                if blockTags.contains(part.lowercased()) { flush() }
            } else {
                current += part
            }
        }
        flush()
        return out
    }

    static func extract(_ html: String, pageID: String) -> [GuideContact] {
        let bl = blocks(html)
        var result: [GuideContact] = []
        let trim = CharacterSet(charactersIn: " :—–-|·,(").union(.whitespaces)
        for (i, b) in bl.enumerated() {
            let ns = b as NSString
            var ranges = phoneRx.matches(in: b, range: NSRange(location: 0, length: ns.length)).map(\.range)
            if ranges.isEmpty, b == "911" || b == "9-1-1" { ranges = [NSRange(location: 0, length: ns.length)] }
            for r in ranges {
                let number = ns.substring(with: r)
                var before = ns.substring(to: r.location)
                // Keep only the last clause before the number ("… Key contacts. EOC line: 540-…" → "EOC line").
                if let cut = before.range(of: "[·|.;!?]\\s", options: [.regularExpression, .backwards]) {
                    before = String(before[cut.upperBound...])
                }
                before = before.trimmingCharacters(in: trim)
                if before.lowercased().hasSuffix(" or") { before = String(before.dropLast(3)).trimmingCharacters(in: trim) }
                var after = ns.substring(from: r.location + r.length).trimmingCharacters(in: trim)
                if let cut = after.range(of: "[.;]\\s", options: .regularExpression) { after = String(after[..<cut.lowerBound]) }
                if phoneRx.firstMatch(in: after, range: NSRange(location: 0, length: (after as NSString).length)) != nil { after = "" }
                if after.count > 90 { after = String(after.prefix(90)) + "…" }
                let name: String
                if !before.isEmpty, before.count <= 45 { name = before }
                else if i > 0, bl[i - 1].count <= 60, phoneRx.firstMatch(in: bl[i - 1], range: NSRange(location: 0, length: (bl[i - 1] as NSString).length)) == nil { name = bl[i - 1] }
                else if !before.isEmpty { name = before }
                else { continue }
                let digits = number.filter(\.isNumber)
                result.append(GuideContact(name: tidy(name), note: after, number: number, digits: digits, pages: [pageID]))
            }
        }
        return result
    }

    /// "EOC LINE" → "EOC line"; ordinary names are left alone.
    private static func tidy(_ name: String) -> String {
        guard name == name.uppercased(), name.count > 3 else { return name }
        let words = name.split(separator: " ")
        return words.enumerated().map { i, w in
            w.count <= 4 && i == 0 ? String(w) : w.lowercased()
        }.joined(separator: " ")
    }
}

struct ContactsView: View {
    @EnvironmentObject private var store: GuideStore
    @EnvironmentObject private var router: Router
    @State private var query = ""
    @State private var copied: String?

    @ObservedObject private var directory = ContactDirectory.shared

    /// The ArcGIS contacts directory first (grouped by its categories), then any other number the guide mentions.
    private var all: [GuideContact] {
        var seen = Set<String>()
        var out: [GuideContact] = []
        let fromGuide = ContactExtractor.contacts(in: store.guide)
        for var c in directory.rows where !seen.contains(c.digits) {
            seen.insert(c.digits)
            if let g = fromGuide.first(where: { $0.digits == c.digits }) { c.pages = g.pages }
            out.append(c)
        }
        for c in fromGuide where !seen.contains(c.digits) {
            seen.insert(c.digits)
            var g = c
            if g.category.isEmpty { g.category = directory.rows.isEmpty ? "Phone numbers" : "Also in the guide" }
            out.append(g)
        }
        return out
    }

    private var shown: [GuideContact] {
        let q = query.trimmingCharacters(in: .whitespaces)
        guard !q.isEmpty else { return all }
        let qd = q.filter(\.isNumber)
        return all.filter {
            $0.name.localizedCaseInsensitiveContains(q) || $0.note.localizedCaseInsensitiveContains(q) || $0.category.localizedCaseInsensitiveContains(q) ||
            (!qd.isEmpty && $0.digits.contains(qd))
        }
    }

    var body: some View {
        List {
            let list = shown
            let top = list.filter { $0.isEmergency || $0.name.localizedCaseInsensitiveContains("EOC") }
            let rest = list.filter { c in !top.contains(c) }
            if !top.isEmpty {
                Section {
                    ForEach(top) { c in
                        Button { call(c) } label: { BigContact(contact: c) }
                            .listRowBackground(c.isEmergency ? Theme.red : Theme.card)
                            .contextMenu { menu(c) }
                    }
                } header: { BrandLabel("Call first") }
            }
            let groups = rest.reduce(into: [String: [GuideContact]]()) { $0[$1.category.isEmpty ? "Phone numbers" : $1.category, default: []].append($1) }
            let order = rest.map { $0.category.isEmpty ? "Phone numbers" : $0.category }.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
            ForEach(order, id: \.self) { cat in
                Section {
                    ForEach(groups[cat] ?? []) { c in
                        Button { call(c) } label: { ContactRow(contact: c, pageTitle: pageTitle(c)) }
                            .listRowBackground(Theme.card)
                            .contextMenu { menu(c) }
                    }
                } header: { BrandLabel(cat) }
                  footer: {
                      if cat == order.last {
                          Text("Tap a number to call. Touch and hold to copy it, call the other number, or open the guide page it comes from.")
                              .font(BrandFont.body(13, relativeTo: .footnote))
                      }
                  }
            }
            if list.isEmpty {
                Section {
                    Text(query.isEmpty ? "No phone numbers in the guide yet." : "No contact matches \"\(query)\".")
                        .font(BrandFont.body()).foregroundStyle(Theme.muted)
                }
                .listRowBackground(Theme.card)
            }
            Section {
                Text("Numbers come from the county contacts directory in ArcGIS, plus any number in the guide. They update by themselves and work without signal. ")
                    .font(BrandFont.body(13, relativeTo: .footnote))
                    .foregroundStyle(Theme.muted)
                    .listRowBackground(Color.clear)
            }
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Theme.page)
        .navigationTitle("CONTACTS")
        .navigationBarTitleDisplayMode(.inline)
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Name or number")
        .autocorrectionDisabled()
        .task { await directory.refresh() }
        .refreshable { await directory.refresh() }
        .overlay(alignment: .bottom) {
            if let copied {
                Text("Copied \(copied)")
                    .font(BrandFont.body(15, weight: .semibold))
                    .padding(.horizontal, 16).padding(.vertical, 10)
                    .background(Theme.slate, in: Capsule())
                    .padding(.bottom, 24)
                    .transition(.opacity)
            }
        }
    }

    private func pageTitle(_ c: GuideContact) -> String? {
        c.pages.first.flatMap { store.guide.pages[$0]?.title }
    }

    private func call(_ c: GuideContact) {
        if let u = URL(string: "tel:" + c.digits) { UIApplication.shared.open(u) }
    }

    @ViewBuilder private func menu(_ c: GuideContact) -> some View {
        Button { call(c) } label: { Label("Call \(c.number)", systemImage: "phone.fill") }
        if !c.alt.isEmpty, let u = URL(string: "tel:" + c.alt.filter(\.isNumber)) {
            Button { UIApplication.shared.open(u) } label: { Label("Call \(c.alt)", systemImage: "phone") }
        }
        Button {
            UIPasteboard.general.string = c.number
            withAnimation { copied = c.number }
            Task { try? await Task.sleep(nanoseconds: 1_600_000_000); withAnimation { copied = nil } }
        } label: { Label("Copy number", systemImage: "doc.on.doc") }
        if let id = c.pages.first, let t = store.guide.pages[id]?.title {
            Button { router.push(.page(id)) } label: { Label("Open \(t)", systemImage: "book") }
        }
    }
}

private struct BigContact: View {
    let contact: GuideContact
    var body: some View {
        HStack(spacing: 14) {
            Image(systemName: contact.isEmergency ? "phone.fill.arrow.up.right" : "phone.fill")
                .font(.system(size: 20, weight: .bold))
                .foregroundStyle(contact.isEmergency ? .white : Theme.navy)
                .frame(width: 44, height: 44)
                .background(contact.isEmergency ? Color.white.opacity(0.18) : Theme.gold, in: Circle())
            VStack(alignment: .leading, spacing: 2) {
                Text(contact.isEmergency ? "EMERGENCY · DIAL 911" : contact.name.uppercased())
                    .font(BrandFont.display(20)).tracking(0.4)
                    .foregroundStyle(.white)
                Text(contact.isEmergency ? "Fire, EMS, law enforcement" : contact.note.isEmpty ? contact.number : contact.note)
                    .font(BrandFont.body(14, relativeTo: .footnote))
                    .foregroundStyle(.white.opacity(0.8))
                    .lineLimit(2)
            }
            Spacer(minLength: 4)
            if !contact.isEmergency {
                Text(contact.number)
                    .font(BrandFont.label(15, relativeTo: .body))
                    .foregroundStyle(Theme.gold)
                    .lineLimit(1).minimumScaleFactor(0.7)
            }
        }
        .padding(.vertical, 6)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityHint("Calls \(contact.number)")
    }
}

private struct ContactRow: View {
    let contact: GuideContact
    let pageTitle: String?
    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text(contact.name)
                    .font(BrandFont.body(17, weight: .semibold))
                    .foregroundStyle(Theme.text)
                if !contact.note.isEmpty {
                    Text(contact.note)
                        .font(BrandFont.body(14, relativeTo: .footnote))
                        .foregroundStyle(Theme.muted)
                        .lineLimit(3)
                }
                Text(contact.number)
                    .font(BrandFont.label(15, relativeTo: .body))
                    .foregroundStyle(Theme.gold)
            }
            Spacer(minLength: 8)
            Image(systemName: "phone.fill")
                .font(.system(size: 16, weight: .bold))
                .foregroundStyle(Theme.navy)
                .frame(width: 38, height: 38)
                .background(Theme.gold, in: Circle())
        }
        .padding(.vertical, 4)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityHint("Calls \(contact.number)")
    }
}
