# BEACON (iPhone/iPad)

One app for Botetourt County responders and partners (Dec 2026). Bundle `com.dmurray.BEACON`, team 6N9P686FD4.

- **Guide**: the EOP Field Guide (code from `ios/FieldGuide`) with lifeline status, read from the published EM Field Guide in ArcGIS, offline.
- **Storm**: Stormwatch Map, Reports and Info (code from `ios/Stormwatch`, renamed `Storm*`, `SWTheme`).
- **Forms**: every no-sign-in Survey123 form (storm report, house check, lifeline report, responder check-in, POD tally, family check-in, volunteer sign-up).
- **Alerts**: push alerts from the `beacon-push` Worker (`push/worker.js`) and the recent list (`/inbox`). The app posts its device token and chosen topics to `/register`.

Ship: double-click `Upload to TestFlight.command` (archives, signs with automatic signing, uploads, bumps the build number).
Push needs the App ID's Push Notifications capability (automatic signing adds it from `BEACON.entitlements`) and the
`APNS_KEY` / `APNS_KEY_ID` secrets on beacon-push.
