#!/usr/bin/env bash
# Builds Fresco and runs its end-to-end suite with the browsers of the pinned
# Playwright image, which draw text in the same way on every computer. Pictures
# are compared in CI only. The workflow regenerate-e2e-visual-snapshots.yml makes
# their baselines.
#
#   ./e2e/scripts/run.sh                       # every spec
#   ./e2e/scripts/run.sh --project=firefox     # arguments go to Playwright
#   ./e2e/scripts/run.sh --grep @visual --update-snapshots
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

SKIP_ENV_VALIDATION=true pnpm build
E2E_BROWSERS=container node ../../node_modules/playwright/cli.js test \
  --config e2e/playwright.config.ts "$@"
