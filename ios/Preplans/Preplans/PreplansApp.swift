import SwiftUI

/// BEACON Preplans: the Preplan Builder as an iPad/iPhone app.
/// Crews build and submit with no sign-in (to the public, add-only Intake view, like the Survey123 crew form).
/// Reviewers sign in with their county ArcGIS account to review, approve and start updates.
/// The whole builder is inside the app, so it opens with no connection and does not depend on the BEACON website.
@main
struct PreplansApp: App {
    var body: some Scene {
        WindowGroup {
            BuilderScreen()
                .tint(Theme.gold)
                .preferredColorScheme(.dark)
        }
    }
}
