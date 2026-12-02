#!/usr/bin/env bash
# Decides whether a push needs the (Mac) app compile. Prints native=true|false to $GITHUB_OUTPUT.
#   needs-compile.sh <app dir> [extra regex of paths that never need a compile]
# No compile for: notes (*.md), the upload helper (*.command), logs, and a project.pbxproj change that only
# bumps the build/version number (what "Upload to TestFlight" does after each upload).
# GitHub's Mac runners are often short on capacity; skipping needless compiles avoids most
# 15-minute "job was not acquired by Runner" failures.
set -euo pipefail
DIR="$1"; EXTRA="${2:-^$}"
out() { echo "native=$1" >> "$GITHUB_OUTPUT"; echo "compile needed: $1${2:+ ($2)}"; }
if [ "${GITHUB_EVENT_NAME:-push}" != "push" ]; then out true "$GITHUB_EVENT_NAME"; exit 0; fi
BEFORE="${BEFORE_SHA:-}"; SHA="${GITHUB_SHA}"
if [ -z "$BEFORE" ] || [ "$BEFORE" = "0000000000000000000000000000000000000000" ] || ! git cat-file -e "$BEFORE^{commit}" 2>/dev/null; then
  out true "no earlier commit to compare"; exit 0
fi
FILES=$(git diff --name-only "$BEFORE" "$SHA" -- "$DIR" || true)
echo "Changed in $DIR:"; echo "${FILES:-  (none)}"
NEED=""
while IFS= read -r f; do
  [ -z "$f" ] && continue
  if echo "$f" | grep -qE '\.(md|command|log)$' || echo "$f" | grep -qE "$EXTRA"; then continue; fi
  if echo "$f" | grep -qE 'project\.pbxproj$'; then
    REAL=$(git diff -U0 "$BEFORE" "$SHA" -- "$f" | grep -E '^[+-]' | grep -vE '^(\+\+\+|---)' \
           | grep -vE '(CURRENT_PROJECT_VERSION|MARKETING_VERSION) = ' || true)
    [ -z "$REAL" ] && continue
  fi
  NEED="$f"; break
done <<< "$FILES"
if [ -n "$NEED" ]; then out true "$NEED"; else out false "notes, build number or nothing in the app's code"; fi
