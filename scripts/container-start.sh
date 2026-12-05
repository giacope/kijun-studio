#!/usr/bin/env bash
set -euo pipefail
python3 scripts/ingest.py
exec node server/index.mjs
