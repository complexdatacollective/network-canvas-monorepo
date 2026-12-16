---
name: interviewer-release-test
description: Run the agent-driven release smoke test of the deployed Interviewer PWA and report its release verdict. Use before approving an Interviewer release, when asked to release-test or smoke-test Interviewer, or to re-check the dev deployment after a fix lands on main. Keywords: release test, smoke test, release verdict, interviewer.networkcanvas.dev, pre-release check.
---

# Interviewer release smoke test

## Overview

The multi-agent workflow at `.claude/workflows/interviewer-release-test.js`
(workflow name `interviewer-release-test-workflow`) drives the deployed
Interviewer dev site — `https://interviewer.networkcanvas.dev`, which tracks
`main` and is **not** production — through every core user journey with
headless Playwright: a preflight gate, ten journeys in isolated browser
profiles, independent verification of every reported failure, and a
deterministic verdict. This skill is the procedure for one run: launch, wait,
report, follow up. It deliberately covers what the Playwright E2E suite does
not (service worker and offline behaviour, a complete interview conducted
entirely offline against the deployed bits — including the schema 9 runtime:
a participant-chosen language, dynamic values, the bin completion gate and
tap-to-place, empty-stage skipping, encrypted attributes, a family pedigree,
and a second finish stage reached by skip logic and recorded with the
session — the schema 8 path, where a schema 8 protocol is conducted online
and offline in the real Interviewer 8 bundled at `/v8/` rather than the e2e
suite's stub page, language negotiation — the browser's best language for
the app and for each interview until a language is chosen — full offline
readiness — the app-wide "Ready for offline" status held to its word, with
schema 9 and schema 8 protocols imported from files while offline and
conducted, reviewed and exported offline, and a protocol that needs the
internet — the export format matrix, the security wizard). (Codex: the run needs Claude Code's Workflow tool — run
this command from Claude Code.)

## Launch (Claude Code)

1. Collect options from the request; all are optional:
   - `url` — leave it unset: the default developer site is the
     certification target, because it serves `main` through the same
     Cloudflare configuration as production (edge caching, injected
     scripts, HTTPS service-worker behaviour), which a bare Netlify
     deployment skips. Pass a `url` only for a **hotfix**, whose tree the
     developer site never serves: target the hotfix branch's deploy
     preview by its immutable permalink,
     `https://<deploy-id>--interviewer-pwa-dev.netlify.app`, where the
     deploy id is the last path segment of the Netlify check run's details
     URL on the PR's head commit
     (`gh api repos/<owner>/<repo>/commits/<sha>/check-runs`).
   - `journeys` — a subset of: `protocol-management`, `conduct-offline`,
     `session-management`, `data-export`, `security-vault`,
     `schema8-interviewer8`, `pwa-offline`, `settings-and-chrome`,
     `language-negotiation`, `offline-readiness` (on a hotfix run, of the
     journeys its release line has). A subset run
     returns `coverage: "partial"` and **never certifies a release** — use
     it for diagnosis and iteration, then run the full suite to certify.
   - `model` — `haiku` | `sonnet` | `opus` | `fable` for preflight and the
     journeys; failure verifiers stay pinned regardless.
   - `expectedVersion` and `expectedCommit` — the version and full commit
     SHA the targeted deployment builds. Both are required to certify: the
     workflow refuses in code a deployment serving a different version or
     a different `/build-info.json` commit, and a run without both returns
     `certifying: false` with a "not release-certifying" banner. For the
     default target, unless the user supplied them or asked for an
     unpinned run, derive them from what `main` carries:

     ```bash
     git fetch origin main --quiet && git show origin/main:apps/interviewer/package.json | jq -r .version && git rev-parse origin/main
     ```

     This also gates a Version Packages merge: that PR adds only the
     version bump and release notes to `main`'s tree. For a hotfix
     preview, pin the hotfix's bumped version and the branch's head SHA.
     A custom `url` never inherits the `origin/main` pins; if none were
     given for one, ask rather than guess. If the pins fail right after a
     push to `main`, the developer site's Netlify deploy may simply not
     have finished — check before treating it as breakage.

   - `hotfix` and `releaseRef` — pass both, and only, when certifying a
     hotfix: `hotfix: true` and `releaseRef` set to the tag the branch was
     cut from (`@codaco/interviewer@<previous>`; run `git fetch origin
     --tags` first). Preflight stages that tag's walkers and fixtures and
     the walkers run from there, so the candidate is exercised by its own
     line's harness, and the run covers exactly the journeys that tag's
     own release test ran; the rest come back in
     `result.releaseLine.notApplicable`, and a list that disagrees with the
     tag's own workflow blocks preflight. `hotfix` also permits the
     documented pair-skip when the newest development protocol's schema is
     newer than the candidate supports. Every skip carries a
     machine-checked `skipCode` class, and the `schema-skew` class is
     rejected in code on non-hotfix runs: on a main-line candidate that
     rejection is a real protocol-support regression and fails.
2. Invoke the Workflow tool:
   `Workflow({ name: 'interviewer-release-test-workflow', args: { url, expectedVersion, expectedCommit, hotfix, releaseRef, journeys, model } })`
   (equivalently `scriptPath: '<repo-root>/.claude/workflows/interviewer-release-test.js'`).
   If the workflow file changed during the CURRENT session, invoke via
   `scriptPath` — name resolution has been observed serving a stale
   snapshot after a same-session scriptPath resume, and two validation
   runs silently executed an old gate before this was caught.
   Requirements: a checkout of this monorepo with `pnpm install` done;
   preflight installs Playwright's chromium if missing.
3. A full run takes roughly 25–40 minutes in the background. Wait for its
   completion notification — never predict or fabricate results. If this
   session cannot run workflows, say so; do not simulate the test.

## Report

Lead with the verdict, then render the returned `summaryMarkdown`, and
always report the served `version` and `commit` (and, on a hotfix run, the
release line, its tag and the journeys not applicable to it):

- `PASS` / `PASS_WITH_ISSUES` — releasable ONLY when
  `result.certifying === true` (full coverage, pinned with both
  `expectedVersion` and `expectedCommit`); otherwise the verdict is
  diagnostic and approving a release from it is not permitted. List verifier-confirmed minor findings
  so they can be tracked; they do not block.
- `BLOCK` — do not release. Name each blocking failure with its
  reproduction steps and evidence path (under the returned `workDir`),
  drawing from BOTH result fields: `confirmedFailures` (independently
  reproduced) and `unverifiedFailures` (no verifier adjudicated them —
  present these explicitly as unverified, never as confirmed; they block at
  blocker/major severity until verified).
- `INCOMPLETE` — do not certify the release; the summary's "Certification
  gaps" section names every cause (a dead or inconsistent journey, missing
  evidence, an unadjudicated failure, or a deployment that changed mid-run —
  the run fingerprints the deployment's built assets, manifest, and
  service worker at preflight and re-checks them at the end, so a redeploy during the 25–40 minute run is
  caught even at the same version). If a journey **died**, resume
  with `Workflow({ scriptPath, resumeFromRunId })` so completed journeys
  replay from cache. If a journey **completed but reported inconsistently**
  (wrong check count or numbering, an impermissible skip, a misreported
  key), a resume replays the same cached malformed result — instead rerun
  those journeys fresh with `args: { journeys: [...] }` to diagnose, then
  run the full suite again to certify.
- `BLOCKED` — preflight failed (target unreachable, tooling missing); fix
  and rerun.

## Scope and known limits

This is a smoke gate over representative journeys, not an exhaustive
behaviour suite — per-feature coverage belongs to the app's unit and e2e
suites. Harness limits, each evaluated and declined on the record: native
OS dialogs and OS file-handler launches (no headless surface), biometric
(needs virtual-authenticator infrastructure the e2e suite also excludes),
cross-origin IndexedDB upgrade seeding, and header/raw-HTML fingerprinting
(edge-injected per-request content). Propose new oracles only with a
validating run — unvalidated prompt text is where this gate's
false-failure bugs have come from.

## Changing this workflow

The journey prompts are stateful natural-language programs with no unit
harness — reading them, whether by an author or a reviewer, has proven
insufficient to validate them. Two rules follow:

- **A change to the journey prompts merges only after a full validation
  run**: invoke the workflow from the edited branch (unpinned, against the
  dev deployment is fine) and require a verdict free of gate-caused false
  failures — every INCOMPLETE cause and failure record must trace to the
  app or the deployment, never to the gate's own text. The offline suite
  (`scripts/release-test/interviewer-release-test-workflow.test.mjs`) guards the
  synthesis code; only execution guards the prompts.
- **Review findings against prompt text are adjudicated by execution.**
  Accept and fix synthesis-code findings directly (with a regression test,
  mutation-checking the guard). Park plausible prompt-sequencing findings
  until a validation run confirms or refutes them before rewriting the
  text — blind textual repair has measurably introduced about one new
  defect per review round.

## Follow up

- Spin off a follow-up task for each confirmed app defect, carrying the
  run's root-cause analysis and reproduction steps.
- Findings in deployment infrastructure (edge caching, headers, DNS) belong
  to whoever owns the deployment config — report them; do not file code
  tasks.
- A failure the verifier ruled an automation-issue is a harness lesson: if
  it is durable, encode it into the workflow's KNOWN APP QUIRKS list in the
  same change.
- Never merge a Version Packages PR that releases Interviewer over a
  `BLOCK` verdict.
