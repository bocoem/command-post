#!/bin/bash
# Stormwatch Responder (iPhone/iPad): archive, sign and upload to TestFlight. Double-click in Finder.
# Archives unsigned; export signs it for App Store Connect (automatic signing, team 6N9P686FD4).
# Uses the build number in the project, then bumps it by one for the next upload.
# The internal group "Internal testers" gets each build automatically once Apple has processed it.
cd "$(dirname "$0")" || exit 1
LOCK="/tmp/stormwatch-upload.lock"
if ! mkdir "$LOCK" 2>/dev/null; then echo "An upload is already running."; sleep 4; exit 0; fi
trap 'rmdir "$LOCK" 2>/dev/null' EXIT
LOG="$(pwd)/upload.log"; : > "$LOG"; exec > >(tee -a "$LOG") 2>&1

PROJECT="Stormwatch.xcodeproj"
BUILD=$(grep -m1 -o 'CURRENT_PROJECT_VERSION = [0-9]*;' "$PROJECT/project.pbxproj" | grep -o '[0-9]*')
VERSION=$(grep -m1 -o 'MARKETING_VERSION = [0-9.]*;' "$PROJECT/project.pbxproj" | grep -o '[0-9.]*')
ARCHIVE_DIR="$HOME/Library/Developer/Xcode/Archives/$(date +%Y-%m-%d)"
ARCHIVE="$ARCHIVE_DIR/Stormwatch $VERSION ($BUILD).xcarchive"
EXPORT_DIR="$(mktemp -d)"; OPTIONS="$EXPORT_DIR/ExportOptions.plist"; mkdir -p "$ARCHIVE_DIR"

echo "Stormwatch Responder — building version $VERSION ($BUILD)"
echo "STEP 1/2: archiving…"
if ! xcodebuild -project "$PROJECT" -scheme Stormwatch -configuration Release \
      -destination 'generic/platform=iOS' -archivePath "$ARCHIVE" -allowProvisioningUpdates archive -quiet \
      CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO; then
  echo "RESULT: FAILED while archiving."; read -r -t 600 -p "Press Return to close." _; exit 1
fi
cat > "$OPTIONS" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>6N9P686FD4</string>
  <key>signingStyle</key><string>automatic</string>
  <key>uploadSymbols</key><true/>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
PLIST
echo "STEP 2/2: signing and uploading…"
if ! xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportOptionsPlist "$OPTIONS" -exportPath "$EXPORT_DIR" -allowProvisioningUpdates; then
  echo "RESULT: FAILED while uploading."; read -r -t 600 -p "Press Return to close." _; exit 1
fi
NEXT=$((BUILD + 1))
sed -i '' "s/CURRENT_PROJECT_VERSION = $BUILD;/CURRENT_PROJECT_VERSION = $NEXT;/g" "$PROJECT/project.pbxproj"
echo "RESULT: UPLOADED build $BUILD. Next upload will be build $NEXT."
read -r -t 20 -p "This window closes in 20 seconds." _
