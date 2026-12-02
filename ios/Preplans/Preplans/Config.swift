import SwiftUI

/// Settings for the BEACON Preplans app (the Preplan Builder, built into the app).
enum AppConfig {
    static let appName = "Preplans"
    /// The builder page built into the app (ios/shared/build_web.py makes it from the website's preplan.html).
    static let pageFile = "builder"
    /// The page is served to the web view from this address, not from a file, so its drafts and photos
    /// (IndexedDB) and settings have a normal, lasting home inside the app.
    static let scheme = "beacon-preplans"
    static let host = "app"
    static var startURL: URL { URL(string: "\(scheme)://\(host)/preplan.html")! }

    /// County ArcGIS Online. Reviewers sign in with the same app item as Command Post and the website's builder.
    static let portal = URL(string: "https://botetourt.maps.arcgis.com")!
    static let clientId = "n2nFWHs6Eb9dg9Cs"
    /// Must be listed under Redirect URIs on the "Command Post - Incident Management" app item in ArcGIS Online.
    static let redirectURI = "beaconpreplans://auth"
    static let callbackScheme = "beaconpreplans"
    /// Where the page keeps its ArcGIS sign-in (arc.js, same key as the website).
    static let authKey = "bcem.cp.auth.v1"
}

/// BCEM / BEACON colors (same values as the builder's CSS and the other county apps).
enum Theme {
    static let page = Color(red: 0x0A / 255, green: 0x17 / 255, blue: 0x24 / 255)   // #0A1724
    static let gold = Color(red: 0xFD / 255, green: 0xB8 / 255, blue: 0x33 / 255)   // #FDB833
}
