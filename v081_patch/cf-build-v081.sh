#!/bin/sh
# Existing repo root, no changes to GitHub rc47 or source data. Does not deploy.
set -eu
patch=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
src=cockpit0451
stage=cf-cockpit-smoke
out="$stage/public"
for f in quick.html quick-operation-history.js forecast-archive.js shift-link.js cockpit-sync.js main-links.js window-links.js embedded-views.js highway-db.js highway.js; do
  test -f "$src/$f" || { echo "Missing: $src/$f" >&2; exit 1; }
done
mkdir -p "$out"
cp "$patch/taxi_cockpit_v081_test.html" "$out/index.html"
cp "$patch/closing.html" "$out/closing.html"
mkdir -p "$out/cockpit-emergency"
cp "$patch/cockpit-emergency/index.html" "$patch/cockpit-emergency/sw.js" "$out/cockpit-emergency/"
cp "$patch/rail-worker.mjs" "$stage/rail-worker.mjs"
for f in quick.html quick-operation-history.js forecast-archive.js shift-link.js cockpit-sync.js main-links.js window-links.js embedded-views.js highway-db.js highway.js; do cp "$src/$f" "$out/$f"; done
cat > "$stage/wrangler.json" <<'JSON'
{"name":"tokyo-taxi-cockpit-test","main":"rail-worker.mjs","compatibility_date":"2026-12-12","workers_dev":true,"keep_vars":true,"vars":{"ODPT_ENABLED":"1","ODPT_CRON_ENABLED":"0"},"preview_urls":false,"assets":{"directory":"./public","binding":"ASSETS","run_worker_first":["/api/odpt/summary"]},"durable_objects":{"bindings":[{"name":"RAIL_CACHE","class_name":"RailCache"}]},"migrations":[{"tag":"rc51-rail-v1","new_sqlite_classes":["RailCache"]}]}
JSON
printf '%s\n' "v0.8.1 assets and private rail relay prepared: $stage (not deployed)"
