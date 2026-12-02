import SwiftUI

/// One phone number from the guide.
struct GuideContact: Identifiable, Hashable {
    let name: String
    let note: String
    let number: String          // as written in the guide
    let digits: String          // for dialing and de-duplicating
    var pages: [String]         // page ids that mention it
    var id: String { digits }
    var isEmergency: Bool { digits == "911" }
}

/// Builds the Contacts list from the guide itself, so ArcGIS stays the one place numbers are kept:
/// the Key Contacts page first (in its order), then any other number a guide page mentions.
/// Add a number to the Key Contacts page in EM Watch/EM Field Guide, publish, and it shows here.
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

    private var all: [GuideContact] { ContactExtractor.contacts(in: store.guide) }

    private var shown: [GuideContact] {
        let q = query.trimmingCharacters(in: .whitespaces)
        guard !q.isEmpty else { return all }
        let qd = q.filter(\.isNumber)
        return all.filter {
            $0.name.localizedCaseInsensitiveContains(q) || $0.note.localizedCaseInsensitiveContains(q) ||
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
            if !rest.isEmpty {
                Section {
                    ForEach(rest) { c in
                        Button { call(c) } label: { ContactRow(contact: c, pageTitle: pageTitle(c)) }
                            .listRowBackground(Theme.card)
                            .contextMenu { menu(c) }
                    }
                } header: { BrandLabel("Phone numbers") }
                  footer: {
                      Text("Tap a number to call. Touch and hold to copy it or open the page it comes from.")
                          .font(BrandFont.body(13, relativeTo: .footnote))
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
                Text("Numbers come from the guide in ArcGIS (Key contacts page first). They update when the guide is published and work without signal.")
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
                        .lineLimit(2)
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
