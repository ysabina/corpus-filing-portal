#!/usr/bin/env bash
# Start the Corpus pilot: API on :8000, spreadsheet UI on :3000. Ctrl+C stops both.
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT/backend" && set -a && . ./.env && set +a
uv run uvicorn corpus.api.main:app --port 8000 &
API=$!
cd "$ROOT/frontend" && npm run dev &
WEB=$!
trap 'kill $API $WEB 2>/dev/null' EXIT INT TERM
sleep 4 && open http://localhost:3000
wait
