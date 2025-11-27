#!/usr/bin/env bash
set -euo pipefail

# Always run from the directory of this script
cd "$(dirname "$0")"

if [[ ! -d .venv ]]; then
  echo "[info] Creating virtualenv in .venv" >&2
  python3 -m venv .venv
fi

source ./.venv/bin/activate

if ! python -c "import fastapi" >/dev/null 2>&1; then
  echo "[info] Installing backend dependencies" >&2
  pip install -r requirements.txt
fi

export PYTHONPATH="$(pwd):${PYTHONPATH:-}"
echo "[info] Starting Uvicorn (http://localhost:8000)" >&2
exec uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

