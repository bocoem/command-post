import SwiftUI

/// The header on every page, laid out like the Stormwatch Responder web app's header: the seal and the big
/// "Stormwatch Responder" lockup (the web app's own lockup picture, downloaded once and kept on the phone),
/// over the EOP cover's drone shot of the ridges with the topo lines, with the red / gold / indigo band underneath.
/// Tapping it goes to Info, like the seal and title on the web app.
struct AppHeader: View {
    @EnvironmentObject var feed: Feed
    @Binding var tab: AppTab

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 10) {
                Image("Seal")
                    .resizable()
                    .aspectRatio(1, contentMode: .fit)
                    .frame(width: 50, height: 50)
                if let l = feed.lockup {
                    Image(uiImage: l).resizable().scaledToFit().frame(height: 42)
                } else {
                    // Until the web app's lockup has been downloaded once: the same words in the same layout.
                    VStack(alignment: .leading, spacing: -2) {
                        Text("BOTETOURT COUNTY EMERGENCY MANAGEMENT")
                            .font(.custom("BarlowCondensed-SemiBold", fixedSize: 9)).tracking(0.6)
                            .foregroundStyle(SWTheme.gold)
                        Text("STORMWATCH")
                            .font(.custom("BarlowCondensed-ExtraBold", fixedSize: 30))
                            .foregroundStyle(.white)
                        Text("R E S P O N D E R")
                            .font(.custom("BarlowCondensed-SemiBold", fixedSize: 10)).tracking(2)
                            .foregroundStyle(SWTheme.gold)
                    }
                    .lineLimit(1)
                    .fixedSize()
                }
                Spacer(minLength: 0)
            }
            .shadow(color: .black.opacity(0.5), radius: 3, y: 1)
            .padding(.horizontal, 12)
            .frame(height: 70)
            HStack(spacing: 0) { SWTheme.red; SWTheme.gold; SWTheme.blue }
                .frame(height: 3)
                .accessibilityHidden(true)
        }
        // The EOP cover art: the drone shot of the ridges with the topo lines, running up behind the status bar.
        .background(alignment: .bottom) {
            Color.clear
                .overlay(alignment: .bottom) {
                    Image("HeaderTopo").resizable().scaledToFill()
                }
                .clipped()
                .background(SWTheme.navy)
                .ignoresSafeArea(edges: .top)
                .accessibilityHidden(true)
        }
        .contentShape(Rectangle())
        .onTapGesture { tab = .info }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Stormwatch Responder. Botetourt County Emergency Management")
        .accessibilityHint("Opens Info")
        .accessibilityAddTraits(.isButton)
        .task { await feed.loadLockup() }
    }
}

/// Two-line masthead text, the same as the Field Guide app: small gold Barlow SemiBold over large white Barlow ExtraBold.
struct SWMastheadText: View {
    let top: String
    let bottom: String
    var alignment: HorizontalAlignment = .leading

    var body: some View {
        VStack(alignment: alignment, spacing: -3) {
            Text(top)
                .font(.custom("BarlowCondensed-SemiBold", fixedSize: 10.5)).tracking(1.1)
                .foregroundStyle(SWTheme.gold)
            Text(bottom)
                .font(.custom("BarlowCondensed-ExtraBold", fixedSize: 17)).tracking(0.2)
                .foregroundStyle(.white)
        }
        .lineLimit(1)
        .fixedSize()
    }
}

/// The tri-bar: the one place all three program colors appear together (red, gold, indigo).
struct SWTriBar: View {
    var body: some View {
        VStack(spacing: 0) { SWTheme.red; SWTheme.gold; SWTheme.blue }
            .accessibilityHidden(true)
    }
}
