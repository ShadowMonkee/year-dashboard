#!/bin/sh
# First run: asks a few questions, makes the data file and starts the app.
# Later runs: only start the app. Your data stays.
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is missing. Install version 22.13 or newer from https://nodejs.org, then run ./setup.sh again."
  exit 1
fi
if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=13)?0:1)'; then
  echo "Node.js $(node -v) is too old. Install version 22.13 or newer from https://nodejs.org, then run ./setup.sh again."
  exit 1
fi
exec node --disable-warning=ExperimentalWarning server/setup.js
