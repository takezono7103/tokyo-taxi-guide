#!/bin/sh
# Run from the existing repository root. Does not deploy or alter GitHub rc47 files.
set -eu
patch=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
src=cockpit0451
stage=cf-cockpit-smoke
out="$stage/public"
for f in quick.html quick-operation-history.js forecast-archive.js shift-link.js cockpit-sync.js main-links.js window-links.js embedded-views.js highway-db.js highway.js; do
  test -f "$src/$f" || { echo "Missing: $src/$f" >&2; exit 1; }
done
mkdir -p "$out"
cp "$patch/taxi_cockpit_v070_rc50_test.html" "$out/index.html"
cp "$patch/closing.html" "$out/closing.html"
for f in quick.html quick-operation-history.js forecast-archive.js shift-link.js cockpit-sync.js main-links.js window-links.js embedded-views.js highway-db.js highway.js; do
  cp "$src/$f" "$out/$f"
done
printf '%s\n' '{"name":"tokyo-taxi-cockpit-test","compatibility_date":"2026-12-12","workers_dev":true,"preview_urls":false,"assets":{"directory":"./public"}}' > "$stage/wrangler.json"
printf '%s\n' "rc50 assets prepared: $out (not deployed)"
