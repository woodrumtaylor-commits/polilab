#!/usr/bin/env bash
# Builds the app into its own folder and serves it on a fresh, seeded database for the end-to-end tests.
set -euo pipefail
PORT="${1:-3200}"
export NEXT_DIST_DIR=.next-e2e
export DATABASE_URL="file:./.data/e2e.db"
export DEMO_MODE=1
rm -f .data/e2e.db .data/e2e.db-shm .data/e2e.db-wal
npm run db:seed >/dev/null
npx next build >/dev/null
exec npx next start -p "$PORT"
