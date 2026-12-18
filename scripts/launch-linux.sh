#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js 22+ is required. Install from https://nodejs.org/"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "Installing SpecBench dependencies..."
  npm install
fi

if [ ! -d "dist" ] || [ ! -d "dist-server" ]; then
  echo "Building SpecBench frontend & local hardware agent..."
  npm run build:all
fi

PORT="${PORT:-3001}"
echo "Starting SpecBench Desktop & OS Hardware Agent on http://localhost:$PORT ..."
(sleep 2 && (xdg-open "http://localhost:$PORT" >/dev/null 2>&1 || true)) &
NODE_ENV=production PORT="$PORT" node dist-server/server/index.js
