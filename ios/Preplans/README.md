# BEACON Preplans (iPad / iPhone app)

The Preplan Builder (`preplan.html` on the BEACON site) as a native app: **com.dmurray.Preplans**, home-screen name "Preplans".

- The whole builder page is inside the app (`Preplans/builder.html`), so it opens with no connection and does not depend on the BEACON website or GitHub.
- **Crews: no sign-in.** Build, photos, outline, sketch and Submit go to the public, add-only `BOCO_Preplans_Intake` view, the same as the Survey123 crew form and the website builder.
- **Reviewers: county ArcGIS sign-in** in the system sign-in sheet (OAuth + PKCE, the Command Post app item `n2nFWHs6Eb9dg9Cs`). Return address `beaconpreplans://auth` must be listed under the app item's Redirect URIs.
- The app adds what a web view can't do itself: sign-in, "use my location" (Core Location) and Print / Save as PDF (AirPrint).
- Drafts and photos are kept on the device (IndexedDB) under the app's own address `beacon-preplans://app/`.

## After any change to the builder's web code
```
python3 ios/shared/build_web.py preplan.html ios/Preplans/Preplans/builder.html --no-gate
```

## Icon
`python3 ios/shared/icons/make_pp_icon.py ios/Preplans/Preplans/Assets.xcassets/AppIcon.appiconset/icon-1024.png`
