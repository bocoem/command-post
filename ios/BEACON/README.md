# EM Ops (iPhone, iPad and Mac) — was the BEACON app

**Since Dec 4 2026 (version 2.0, build 8) this app is EM Operations** (Daniel: "make EM ops the app for apple… change the
current app so it matches. make sure it works well on both phone and ipad as well as computer"). Home-screen name **EM Ops**;
bundle `com.dmurray.BEACON` and App Store Connect app 6841967904 unchanged, so testers just update.

- `EMOpsView.swift`: one WKWebView on the live EM Operations Experience Builder app
  (`experience.arcgis.com/experience/0ed836c463984dcc86ab3e1a6d36831a/`). Phone layout on iPhone, desktop layout on iPad/Mac.
  ArcGIS sign-in happens in the page and is kept between launches (default website data store).
- Pop-up windows a tool opens (ArcGIS sign-in, beacon-web `signin.html`) open in a sheet sharing the web view's configuration,
  so `window.opener` hand-back works. Other new-tab links: ArcGIS/county/beacon-web hosts load in the app, anything else opens
  in Safari; `tel:`, `mailto:`, `arcgis-fieldmaps:` etc. open their apps.
- Bottom bar: Back · Home · Reload · **Alerts** (the push sign-up and inbox below, as a sheet, with the unread count).
  A push tap opens Alerts. No-signal screen with Try again.
- Mac: runs as "Designed for iPad" (`SUPPORTS_MAC_DESIGNED_FOR_IPHONE_IPAD = YES`); turn on Mac availability in App Store Connect.
- Everyone needs an ArcGIS account in the EM group to see EM Operations. The old Guide / Storm / Forms screens are still in the
  project (unused by `BeaconRoot`); people without ArcGIS accounts use the Field Guide and Stormwatch Responder apps.

The rest of this file describes the app before Dec 4:

One app for Botetourt County responders and partners (Dec 2026). Bundle `com.dmurray.BEACON`, team 6N9P686FD4.

- **Guide**: the EOP Field Guide (code from `ios/FieldGuide`) with lifeline status, read from the published EM Field Guide in ArcGIS, offline.
- **Storm**: Stormwatch Map, Reports and Info (code from `ios/Stormwatch`, renamed `Storm*`, `SWTheme`).
- **Forms**: every no-sign-in Survey123 form (storm report, house check, lifeline report, responder check-in, POD tally, family check-in, volunteer sign-up).
- **Alerts**: push alerts from the `beacon-push` Worker (`push/worker.js`) and the recent list (`/inbox`). The app posts its device token and chosen topics to `/register`.

Ship: double-click `Upload to TestFlight.command` (archives, signs with automatic signing, uploads, bumps the build number).
Push needs the App ID's Push Notifications capability (automatic signing adds it from `BEACON.entitlements`) and the
`APNS_KEY` / `APNS_KEY_ID` secrets on beacon-push.
