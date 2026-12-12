#!/bin/sh
set -eu
src=cockpit0451
stage=cf-cockpit-smoke
out="$stage/public"
mkdir -p "$out"
cp "$src/taxi_cockpit_v070_rc49_test.html" "$out/index.html"
for f in quick.html closing.html quick-operation-history.js forecast-archive.js shift-link.js cockpit-sync.js main-links.js window-links.js embedded-views.js highway-db.js highway.js; do
  cp "$src/$f" "$out/$f"
done
printf '%s\n' '{"name":"tokyo-taxi-cockpit-test","compatibility_date":"2026-12-12","workers_dev":true,"preview_urls":false,"assets":{"directory":"./public"}}' > "$stage/wrangler.json"
