#!/bin/sh
# Container entrypoint for service web: Next.js (:3430) + Dispatcher as a separate Node.js process.
set -e
cd "$(dirname "$0")"
npx tsx db/migrate.ts
# Dispatcher (DESIGN 6.2-6.3): restart after a crash; it retries the database by itself.
(
  while true; do
    npx tsx dispatcher/index.ts || true
    sleep 1
  done
) &
exec npx next start -H "${HOSTNAME:-0.0.0.0}" -p "${PORT:-3430}"
