#!/bin/sh
# Fresh local database, start the site locally, run the end-to-end tests, stop.
set -e
cd "$(dirname "$0")/.."
W=../nucleus/node_modules/.bin/wrangler
pkill -f "wrangler dev --port 8811" 2>/dev/null || true; sleep 1
rm -rf .wrangler/state
node build.mjs >/dev/null
$W d1 execute afroledger-members --local --file ../onboarding/migrations/0001_members.sql >/dev/null 2>&1
$W d1 migrations apply afroledger-members --local >/dev/null 2>&1
$W dev --port 8811 --local-protocol http --var EDITOR_WALLETS:0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A > /tmp/dev.log 2>&1 &
DEV=$!
for i in $(seq 1 40); do curl -s -o /dev/null localhost:8811/ && break; sleep 1; done
node --test test/*.test.mjs; R=$?
kill $DEV 2>/dev/null; pkill -f "wrangler dev --port 8811" 2>/dev/null || true
exit $R
