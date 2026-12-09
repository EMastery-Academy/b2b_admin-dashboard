#!/usr/bin/env bash
# Refresh openapi/{prod,b2b}.json. prod hides /openapi.json, so it is generated from
# newwebsitebackend origin/main inside the backend image; b2b comes from the local docker API.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
BACKEND=${NEWWEBSITEBACKEND:-$ROOT/../../newwebsitebackend}
WT=$(mktemp -d)
git -C "$BACKEND" fetch -q origin
git -C "$BACKEND" worktree add -q --detach "$WT/src" origin/main
trap 'git -C "$BACKEND" worktree remove --force "$WT/src"' EXIT
docker run --rm -v "$WT/src:/src" -w /src --env-file "$BACKEND/.env" -e APP_ENV=development -e PYTHONPATH=/src \
  --entrypoint /app/.venv/bin/python mastery-b2c-backend:latest \
  -c 'import json; from app.main import app; json.dump(app.openapi(), open("/src/openapi.gen.json","w"))'
cp "$WT/src/openapi.gen.json" "$ROOT/openapi/prod.json"
curl -fsS "${B2B_API:-http://localhost:8020}/openapi.json" -o "$ROOT/openapi/b2b.json"
echo "openapi/prod.json and openapi/b2b.json refreshed"
