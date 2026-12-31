# CLAUDE.md

This file provides guidance to Claude Code and Codex when working with code in this repository. `AGENTS.md` is a symlink to this file for Codex compatibility.

Repository agent skills live canonically in `.agents/skills/<name>/` (each with
a `SKILL.md` plus Codex's `agents/openai.yaml`); every `.claude/skills/<name>`
entry is a directory symlink to its `.agents` counterpart so both harnesses
read one copy. Edit the canonical `.agents` file only — never break a symlink
by writing a separate `.claude` copy — and keep harness-specific instructions
inline as parentheticals (e.g. "Claude Code: invoke X").

## Committing and opening PRs

When a change is complete and verified — the automatic gates below are clean
and the relevant tests pass — you may commit it and open a pull request
**without asking first**. Always work on a feature branch; never commit
directly to `main`. Still confirm before other outward-facing or
hard-to-reverse actions (merging, force-pushing, deleting branches, publishing
releases).

### Automatic quality gates — do not run them by hand

Formatting, lint, typecheck, and `knip` run for you through agent hooks
(`scripts/agent-hooks/`, wired in `.claude/settings.json` for Claude Code and
`.codex/hooks.json` for Codex) and git hooks. Never run whole-tree
`pnpm lint`, `pnpm typecheck`, `pnpm knip`, bare `oxlint`/`oxfmt`, or
`git commit --no-verify`: they take minutes, duplicate CI, and a hook refuses
them.

- **On every file edit** (including files written through shell commands)
  the file is formatted (`oxfmt`) and lint-fixed (`oxlint --fix`); remaining
  lint errors and any reformatting are reported back to you. Re-read a reformatted file before an edit that depends on its
  exact surrounding text.
- **When you end a turn** (main agent and subagents alike) the packages you
  changed and their dependents are typechecked through turbo (cached, so
  unchanged packages cost nothing; a turn that changed nothing is skipped);
  failures come back as an instruction to fix them before finishing. Turbo
  runs two packages at a time, and typechecks from all worktrees take turns
  through a lock in the git common directory, so a stop may wait for another
  session's check.
- **On commit** `lint-staged` formats and lints the staged files and blocks
  the commit on lint errors. It also lowers the recorded counts of `codaco/`
  violations (see "Code Standards") for the staged files.
- **On push** `knip` runs once and blocks the push on unused files, exports,
  or dependencies.
- **On demand** `pnpm agent:check` runs the same scoped typecheck, `knip`,
  and a lint/format check of the changed files in seconds. Use it instead of
  the whole-tree scripts when you want a check before you stop or push.
- **Escape hatch**: prefix a command with `AGENT_GATES=1` when a whole-tree
  run is genuinely required (for example after changing lint or TypeScript
  configuration).
- **Tests are not gated**; running one after a change is the normal loop.
  Choose the smallest scope that answers the question: a named test file
  first; then `pnpm agent:test`, which runs only the tests whose import graph
  touches the files changed on the branch (vitest `--changed`, so a test that
  reads a fixture through the filesystem rather than importing it is not
  selected; add `--dependents` to also run the packages that consume the
  change); then one package's `test` script. Leave the whole-tree
  `pnpm test` to CI.

CI remains the authority. The hooks exist so you get the same feedback locally
without spending minutes on it. In a Claude Code worktree the commit and push
gates come from the main checkout's `.husky/` scripts, so they apply once
`main` carries them and the main checkout is updated.

## Workspace mechanics

### Development VM

`dev-vm/` holds a Lima configuration for a Linux VM that carries the
repository, the toolchain and every spawned process, so that a managed Mac's
endpoint-security agents (which tax every process launch and file open on the
host) never see them. `dev-vm/README.md` documents setup, daily use, and
running Claude Code inside it. The rule that makes it work: nothing is mounted
from the host; the repo is a clone on the VM's own data disk.

### Source-first workspace packages

Internal consumption of workspace packages is **source-first**: every
`packages/*` package's `exports` map points at raw TypeScript under `src/`, and
consumers (Vite apps, Next.js apps, vitest, tsc, Storybook) compile that source
through their own pipelines. There are no dependency dist builds, no dev
watchers, and no wrapper scripts — run any package or app script directly
(`pnpm --filter <pkg> dev`, `pnpm --filter <pkg> test`); edits to a dependency's
source are picked up live (HMR across packages).

`dist/` output still exists for exactly four purposes: app product builds, the
npm publish lane, the site-navigation-element CDN bundle, and
protocol-validation's CLI (`scripts/cli.js` imports its own `dist`; run
`pnpm --filter @codaco/protocol-validation build` before using it).

Rules that keep this working:

- **Publishing** — each published package keeps its live `exports` on `src/` and
  carries a dist-pointing override in `publishConfig`; `changeset publish`
  delegates to `pnpm publish`, which applies the swap at pack time.
  `scripts/release/verify-publish-exports.mjs` (run in the release job, or manually
  after `pnpm build`) asserts every packed tarball resolves into `dist/`.
  fresco-ui's 140-entry map pair is generated: after adding/removing a subpath
  in `exports`, run `pnpm --filter @codaco/fresco-ui sync-exports`; a vitest
  guard fails if the maps drift.
- **First publications are made by hand.** The release job publishes through
  npm trusted publishing (OIDC), which can only publish to a package npm
  already knows — a new package's first version never goes out through the
  lane. `changeset publish` publishes every public package whose current
  version is absent from npm, changeset or not, so do not add a changeset for
  a package that has never been published: it moves the version away from the
  one `.github/npm-first-publications.json` approves, and the Version
  Packages PR then fails the npm version guard. Instead, from a clean checkout
  of the merged commit, with an npm token that may create packages in the
  scope, run
  `pnpm --filter <pkg> build && node scripts/release/verify-publish-exports.mjs <pkg> && pnpm --filter <pkg> publish --access public`,
  push the `<pkg>@<version>` tag the lane would have created, and add the
  package's trusted publisher on npmjs.com (package Settings → Trusted
  publishing: repository `complexdatacollective/network-canvas-monorepo`,
  workflow `ci-and-release.yml`, environment `npm-publish`).
  `scripts/release/check-first-publications.mjs` refuses the Version Packages merge
  and the release job's publish path until npm knows every lane package.
- **No `~/` path aliases in package source.** Consumers typecheck package
  source inside their own TS program, where the consumer's `paths` win — an
  alias inside a consumed package resolves against the wrong root. Apps may
  keep their own `~/` aliases (their source is never consumed).
- **Ambient declarations must be imported to be seen.** A `.d.ts` module
  augmentation that a package pulls in via its own tsconfig `include` is
  invisible to consumers; put augmentations in (or type-import them from) a
  module that using code imports.
- **Node-loaded contexts need explicit `.ts` extensions.** Anything loaded by
  Node's own ESM loader rather than a bundler (a `vite.config.ts` import chain,
  scripts) can load package source only if relative specifiers carry explicit
  `.ts` extensions (Node 24 type-stripping + `erasableSyntaxOnly`).
  protocol-validation and shared-consts are extension-explicit for this reason
  (architect's `vite.config.ts` → protocol-source-authoring plugin loads them);
  keep them that way, and treat any new "config imports a workspace package"
  chain the same.

#### Turbo graph

Cross-package cache invalidation uses a synthetic, input-less transit task:
`"topo": { "dependsOn": ["^topo"] }`. Tasks that used to depend on `^build`
(`build`, `test`, `typecheck`, `build-storybook`, …) now depend on `^topo`, so
a dependency **source** change still re-hashes and re-selects consumers
(including under `--affected`) without building anything. `dev`/`storybook`
have no dependency edge at all. `test:e2e*` keeps `dependsOn: ["build"]`
(same-package app build). Don't add `inputs` to `topo` — the all-files default
is the conservative fail-safe against under-invalidation across the dependency
edge.

### Version Management

#### Changeset lanes: normal vs separately gated products

- **The normal Changesets lane** contains publishable libraries under
  `packages/*` plus the private Architect, Background Creator, Interviewer, and
  Fresco apps. All use normal semver and are versioned by `changesets/action` in
  the **Version Packages** PR (`changeset-release/main`). Libraries publish to
  npm; changed apps deploy and receive a GitHub release after that PR merges —
  Architect, Background Creator, and Interviewer to Netlify, Fresco via the
  mirror described below. Merge the Version Packages PR only while it is
  current: a head generated before main's newest normal-lane changeset lands a
  tree that still carries a changeset, and `changesets/action` then
  regenerates the PR instead of publishing (on 2026-09-01 that left three
  bumped versions unpublished). The `version-packages-freshness` job refuses
  that merge from the queue; wait for the regenerated head. Pushes to main
  run concurrently, so the `release` job also stops when its commit is no
  longer main's tip (`.github/scripts/superseded-push-guard.sh`) rather than
  regenerating a release PR that has already merged, release jobs run one at
  a time, and a tip run with nothing left to version closes any release PR a
  superseded run opened. Before merging it, rewrite the generated Architect,
  Interviewer and Fresco release notes for users with the
  `simplifying-release-notes` skill; the same job refuses a head whose
  bumped apps still carry generated notes. The `release-translations` job
  also refuses it until every translation that the release ships is complete
  and stamped; a translation pass (the `verifying-translations` skill) lands
  on main through its own pull request, and the bot then regenerates the
  release PR. The Documentation and Website release PRs are gated in the same
  way.
- **Separately gated products** are Documentation, networkcanvas.com, and
  the protocol review Worker. Documentation and Website keep
  independent stable-semver release PRs, production deploys, and Git tags. The
  protocol review Worker (`@codaco/protocol-review-worker`, the service behind
  Architect's automated protocol review) does the same: merging its "Release
  Protocol Review Worker" PR deploys it to Cloudflare with Wrangler
  (`apps-release-protocol-review`) and tags the version. Nothing else deploys
  it, and its credentials live in the `protocol-review-worker` GitHub
  environment; see `workers/protocol-review/README.md`, "Releasing".
- **One release lane per changeset.** A normal-lane changeset may combine
  libraries, Architect, Background Creator, Interviewer, and Fresco. Never mix
  Documentation, Website, or the protocol review Worker with the normal lane
  or with another gated lane; the `pnpm check:changesets` guard rejects it.
- See the `creating-a-changeset` skill.

#### Hotfix releases for Architect, Interviewer and Fresco

The apps' production jobs build `main`, so the normal lane cannot ship a patch
without everything else merged since the last release. When `main` holds work
that must not go out yet, cut `hotfix/<app>-<version>` from the released tag,
cherry-pick the fix, bump `package.json` + `CHANGELOG.md`, and run the
**Hotfix Release** workflow (`.github/workflows/hotfix-release.yml`) from
`main`, naming that branch in `source_ref`. The lane only ships the newest
line — one production target per app means a deploy always replaces what is
live. Fresco's image installs the published `@codaco/*` packages rather than
workspace source, so its hotfix mirrors the branch with every workspace package
changed since the release tag (and its dependents) vendored as tarballs, and
publishes nothing to npm. Afterwards, merge the hotfix branch into `main`
(dropping only that app's entry from the changeset it consumed). Both release
lanes refuse to deploy a tree that does not contain the newest released
commit, and the tag-driven guard skips a version whose tag already exists — so
until that merge lands, `main` cannot release the app at all. Cherry-picking
does not count: the guard checks commit ancestry. Full procedure in
`apps/architect/RELEASING.md`, `apps/interviewer/RELEASING.md` and
`apps/fresco/CLAUDE.md`.

An older Architect or Interviewer major line (8.x once 9.x is production)
never goes through either lane. The **App Maintenance Release** workflow
(`.github/workflows/app-maintenance-release.yml`, with `app`) releases a
`maintenance/<app>-<version>` branch. It checks the version with
`resolve-hotfix-release.mjs`'s `SCOPE=line` mode, tags the release, creates a
GitHub release that is never "Latest", and deploys nothing. There is no merge
back to main. See "Maintenance releases" in `apps/architect/RELEASING.md` and
`apps/interviewer/RELEASING.md`.

#### Architect 8 inside Architect 9

Architect 9 bundles Architect 8 at `/v8/` from a tarball. The
**App Sub-path Dist** workflow (`.github/workflows/app-subpath-dist.yml`,
`app: architect`) builds each released 8.x tag with `ARCHITECT_BASE_PATH=/v8/`
and attaches `architect-v8-dist.tgz` to its GitHub release. It never replaces
an attached tarball unless dispatched with `replace`. The normal, hotfix and
maintenance lanes chain it by `workflow_call`. Its run summary prints the pin (URL and sha256) for
`apps/architect/legacy-architect.json` on the schema-9 line. See "Sub-path dist
tarball" in `apps/architect/RELEASING.md`.

Interviewer 9 bundles Interviewer 8 at `/v8/` the same way: the same workflow
with `app: interviewer` builds each released 8.x tag with
`INTERVIEWER_BASE_PATH=/v8/` and attaches `interviewer-v8-dist.tgz`, chained
from `apps-release-interviewer`, the hotfix lane and the maintenance lane; the
pin goes in `apps/interviewer/legacy-interviewer.json`. See "Sub-path dist
tarball" in `apps/interviewer/RELEASING.md`.

#### Apps that release by mirroring

Fresco and the two classic apps are developed here but ship from their own
GitHub repositories. `scripts/release/mirror-app.mjs` replaces the external repo's
default branch with the app's source as a single linear-append commit, resolving
every `workspace:`/`catalog:` specifier to a registry version
(`scripts/release/resolve-manifest.mjs`) so the mirrored tree installs standalone. The
external repository is a mirror, never a source of truth — changes made there
are overwritten by the next release.

Fresco additionally gets a generated `pnpm-workspace.yaml` and a
pnpm lockfile, because its `Dockerfile` builds the mirrored tree directly. A
private workspace package that Fresco uses at runtime is not on npm, so the
mirror copies its source to `vendor/<directory name>` as a workspace member; see
"Private packages in the image" in `apps/fresco/CLAUDE.md`. For any other app, a
private package in `dependencies` stops the release. The
push to the Fresco repo's `main` is what triggers its container image build and
push to GHCR; see `apps-release-fresco` in `.github/workflows/ci-and-release.yml`
and `apps/fresco/CLAUDE.md`. The lane is tag-driven and self-healing like the
Netlify app lanes, and shares their guard: one concurrency group per app and
`.github/scripts/app-release-guard.sh`, which refuses an older version or a
tree missing the newest released commit, so a run for a superseded main commit
skips instead of pushing older code over the newest release.

## Architecture Overview

### Package pointers

- **`@codaco/fresco-ui`** — its `package.json` exports and co-located Storybook
  stories are the authoritative component API.
- **`@codaco/protocol-builder`** and **`@codaco/protocol-builder-core`** — the
  protocol editors that Architect and Fresco share, and the part of them that
  needs neither React nor a browser. Both are private. Read their README files
  before you change an editor, and add editing features there, not in one app.
- **`@codaco/shared-consts`** — place shared code, types, and constants here to
  avoid circular dependencies between packages.

### Protocol System

Network Canvas uses a protocol-based system where:

- **Protocols** define the structure and flow of network data collection interviews
- **Stages** are individual interview steps (name generators, sociograms, forms, etc.)
- **Codebook** defines the data structure (nodes, edges, ego variables)
- **Variables** define data fields with validation rules and input controls

### Data Flow

1. Protocols are designed in Architect or Fresco, with the editors of
   `packages/protocol-builder`.
2. They are validated and migrated by `@codaco/protocol-validation`.
3. The `@codaco/interview` runtime executes them in Interviewer or another host.
4. Completed interview data can be transformed by `@codaco/network-exporters`.

### Schema versions and migration

- **Stored interviews are never rewritten by a protocol migration**, in any
  app. Fresco and Interviewer do not upgrade stored protocols either. When a
  researcher edits a schema 8 protocol in Fresco and confirms the upgrade,
  Fresco makes a schema 9 draft, and the stored version does not change.
- **A protocol migration need not be deterministic.** Migrating one file twice
  may give different results (for example different object ids).
- **Data in an unreleased schema version is development data.** Change an
  unreleased schema in place, with no handling for existing documents.

## Development Guidelines

Before adding code for any feature, fix, or refactor, search for the existing package, module, helper, component, or pattern. Prefer reuse, composition, or a focused extension over a parallel implementation. If nothing fits, state what you checked and why the new code belongs in its chosen package.

**Immediately before the first code edit that changes a user-facing interface, interaction, or user-visible output, invoke the `developing-network-canvas-ui` skill once for that implementation task.** Do not invoke it for backend, schema, worker, CI, tooling, dependency, test-only, or documentation changes unless they alter a user-facing surface, and do not re-invoke it for follow-up messages within the same implementation task.

**Write English only. Never write, change, stamp or re-stamp a translation**
— any non-English text in a locale catalog, in the website or documentation
messages or pages, in localized website content, or in a protocol's
localization — and never update an `en-GB` override or a translated page to
follow an English edit. An English change leaves its translations missing or
stale, and that is expected: the catalog guards report it as pending
translation work, which does not fail an ordinary pull request. Translations
are brought up to date in a separate translation pass before a release, and
the `release-translations` CI job refuses the Version Packages, Documentation
and Website release PRs until every translation is complete and stamped. Run
a translation pass only when the user asks for one in so many words; then
invoke the `verifying-translations` skill, which describes the pass and the
adversarial reverse translation that each translation must pass.

**Before writing or editing English text that a person will read —
documentation, website content, interface copy and messages, release notes, or
a README, in any app, package or website — invoke the
`writing-user-facing-text` skill.** Its rules always apply:

- Keep the words that standard written English uses, in the usual order and an
  ordinary tense. Write "Problems reported by Architect" (or "Problems that
  Architect reports"), not "Problems Architect reports".
- Use the standard term and never coin a phrase. Write "Wording for singular or
  plural numbers", not "Wording that agrees with a number".
- Say the concrete thing. Write "during the interview", not "in the
  interview's own wording".
- Do not make "the interview" the subject that acts. Write "the label that the
  node would be given during the interview", not "the label the interview
  would give the node".
- Call a string a "string". Never call it "a text", and do not use "text" as
  its name. Use "translatable string" or "localized string" only where the
  sentence is about translation.
- Do not use "holds" for "contains". Write "the protocol contains the wording",
  not "the protocol holds the wording".

**If a skill that this file names is not in your skill list, read
`.agents/skills/<name>/SKILL.md` directly and follow it. Never skip it.** A
worktree session lists skills from the main checkout, which can be older than
the worktree.

### Code Standards

- **NO `any` types** - explicitly forbidden, always use proper TypeScript typing
- **No barrel files** - avoid index.js/ts except in exceptional circumstances
- **Edge type fields**: read an edge type's `directed` and `endpointRules`
  only through the helpers in
  `packages/protocol-validation/src/utils/edgeTypeRules.ts`. The permanent
  guard `scripts/invariants/edge-type-field-readers.test.mjs` fails on any
  other read; see "Reading edge types" in `packages/protocol-validation/README.md`.
- **Workspace dependencies**: Use `workspace:^` for internal `@codaco/*`
  dependencies used by multiple packages, or tooling dependencies. Use regular
  versioning for app-specific dependencies. Prefer `workspace:^` over
  `workspace:*`: `workspace:*` publishes as an exact pin and changesets treats it
  as the exact current version, so a minor/major bump of a package listed as a
  `peerDependency` escalates every dependent to a spurious major release (and
  external consumers cannot deduplicate shared packages). `workspace:^` publishes
  as a caret range, which avoids both.
- **Classic app dependencies**: Keep `architect-classic` on its GitHub
  `protocol-validation` dependency and `interviewer-classic` on its external npm
  `@codaco/protocol-validation` dependency. Do not migrate either to the
  workspace package unless the task explicitly modernizes the classic apps.
- **`codaco/` lint rules** (`tooling/oxlint/plugins/codaco/`) report habits of
  generated code. Violations that existed when a rule was added are recorded in
  `tooling/oxlint/baseline/`, with a count for each file. A file that gains one
  more violation fails, and all of its violations are then reported. Fix the
  new one. Do not raise the count by hand, because CI compares the totals with
  the base of the pull request.
  - **An effect** (`useEffect` and similar) needs a reason: look for an
    alternative first, then write what the effect synchronizes in a disable
    comment, after `--`. Every other suppression needs a reason too.
  - **A manual memo** (`useMemo`, `useCallback`) is not allowed where the React
    Compiler compiles the code. Write the plain value or function.
  - **A mock of our own module** (`vi.mock` of a relative, `~/` or `@codaco/`
    path) is not allowed. Use the real module, pass the dependency in, or fake
    the network, the clock or a browser API.
  - **A comment** has four lines or fewer, gives a reason that the code does not
    show, and contains no issue or pull request number.
  - A commit lowers the counts of the staged files, and a renamed file keeps its
    count. It does neither if the record itself has uncommitted changes. After
    you move code between files, run `pnpm lint:baseline --update`, which moves
    the counts and names each file whose count it raises.
    `pnpm lint:baseline --add-rule <rule>` records the violations of a new rule.

### Testing

- If a storybook exists for a component, consider creating interactive tests within storybook

### CI and E2E policy

Which E2E suites CI selects and why, the two-job pixel/native split, release-branch
verdict reuse, Storybook interaction-test determinism, Chromatic/TurboSnap wiring, and
the visual snapshot baseline workflow all live in the `ci-and-e2e-policy` skill.

# Learning more about Effect

This repository uses the Effect Typescript library.

Before writing any Effect code, first read `node_modules/effect/AGENTS.md`
**completely**, and follow the links in the file when required.

If you need to learn more about particular Effect apis and concepts that the
guide doesn't cover, search through the source code in `node_modules/effect/src`.

A package that contains Effect code typechecks with `effect-tsgo tsc`, Effect's
build of the TypeScript 7 compiler, in place of `tsc`. It also reports Effect
mistakes, such as an Effect that is never yielded, and every such finding fails
the typecheck. When you add Effect to a package, change its `typecheck` script
to match. The rules are configured in `tooling/typescript/base.json` and
repeated in `apps/fresco/tsconfig.json`. Where a finding is wrong for one piece
of code, put `// @effect-diagnostics-next-line <rule>:off` above it, with a
comment that says why.
