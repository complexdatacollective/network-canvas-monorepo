# Proof: private editor packages in Fresco's mirrored release

Worktree: `<scratchpad>/spike-release` (detached at `b22cdb9717`, uncommitted). Below, paths are relative to a repository root unless they are absolute. `$S` is `<scratchpad>`.

- Rough version as a patch: `$S/plan/proof-release.patch` (the page `apps/fresco/app/editor-proof/`, the dependency additions and the version changes are not in it; they are in the worktree)
- Screenshot of the editor in the production build: `$S/plan/proof-release-editor.png`
- Repeatable stage, install and build: `$S/stage.sh`; log `$S/next-build3.log`

## Result

The private packages can ship as source workspace members under `vendor/<directory name>`, without npm publication. The staged tree installs on its own with `--frozen-lockfile`, `next build` passes in it, and its standalone server renders a page on which a stage opens in the real stage editor, with no page or console errors.

The proof needed fixes to three defects that are not in the mirror scripts. Two of them (B and C below) do not depend on the editor.

**Not proved: the Docker image.** The Docker daemon is not running (`docker info`: no socket). I did not start it.

## What I ran and saw

| Check                                                                                                                               | Result                                                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile` in the spike                                                                                       | passed                                                                                                                                |
| `turbo run build --filter='fresco^...'`                                                                                             | 8 of 8 tasks passed (before the editor dependencies were added; `fresco-ui` and `network-query` were rebuilt after their fixes)       |
| `changeset version` in the spike                                                                                                    | passed; Fresco 5.0.0, interview 12.0.0, protocol-validation 16.0.0, fresco-ui 9.0.0                                                   |
| `mirror-app.mjs --stage-only`                                                                                                       | 5 members vendored: effect-query, interface-images, protocol-builder, protocol-builder-core, protocols                                |
| `bundle-pending-packages.mjs`                                                                                                       | all 9 public packages packed as tarballs, none left to the registry                                                                   |
| Lockfile generation and `--assert-lockfile`                                                                                         | passed; no vendored package depends on a registry `@codaco` package                                                                   |
| Frozen install of the staged tree                                                                                                   | passed                                                                                                                                |
| Same instance for the app and `protocol-builder`                                                                                    | react, react-dom, motion, effect, zod and 6 `@codaco` packages all resolve to the same real path                                      |
| `next build`, first run                                                                                                             | compiled; type checking failed (A and B)                                                                                              |
| `next build`, second run                                                                                                            | types passed; page data collection failed (C)                                                                                         |
| `next build`, third run                                                                                                             | passed: 60 s, 3.5 GB peak memory, 25 static pages                                                                                     |
| Standalone server on port 3987, Chromium                                                                                            | `/editor-proof` returned 200, listed the template's stages, and opened an Information stage in the editor; no errors. Server stopped. |
| `mirror-app`, `vendor-workspace-packages`, `wait-for-npm-versions` and `classic-mirror-overrides` tests against the changed scripts | 61 passed (2 failed first, because my helper joined an absolute app path to the working directory; fixed)                             |

The local build copied the files that `.dockerignore` lets through by hand, on macOS. It imitates the Dockerfile's deps and builder stages. The runner stage was not exercised at all.

Sizes: `.next/standalone` 91 MB, `.next/static` 36 MB. Members: protocol-builder 13 MB (6.7 MB is locale catalogs), interface-images 4.7 MB, protocols 3.3 MB (127 MB if copied whole), core 120 KB, effect-query 20 KB.

## Defects found

**A. The published fresco-ui types turn the form store into `never`.** `packages/fresco-ui/src/form/store/formStore.ts` declares `FormStoreApi` as `Mutate<…, [['zustand/immer', never]]>`. That name comes from a module augmentation in `zustand/middleware/immer`, which the emitted declaration does not import. The monorepo consumes source, so nothing fails there. In the mirror it caused about 110 type errors in `protocol-builder`. Confirmed: importing the augmentation by hand removed all of them. The spike writes the type out instead.

**B. Two Fresco tests import a subpath that is not published.** `apps/fresco/lib/protocol/__tests__/validateImportedProtocol.test.ts` and `apps/fresco/scripts/__tests__/migrate-interview-categoricals.test.ts` import `@codaco/protocol-validation/testing`, which is in `exports` but not in `publishConfig.exports`. `next build` type-checks them because the tsconfig includes `**/*.ts`. **I expect this to fail the next Fresco release from this branch even without the editor**; I did not build a tree without the editor. The spike adds `**/__tests__/` to `apps/fresco/.dockerignore`.

**C. `@codaco/network-query`'s bundle calls `document` when it is imported.** It inlines the browser build of `decode-named-character-reference`. Any server route that imports it fails: `/api/export-interviews/batch`, `/onboard/[protocolId]`, `/api/generate-test-interviews`. `packages/protocol-validation/vite.config.ts` already removes the `browser` condition for this reason; `packages/network-query/vite.config.ts` does not. **This also does not depend on the editor.** After the same setting, the bundle loads in Node and the build passes.

**D. The bundler mixes versions when the tree has not been versioned.** On my first run, before `changeset version`, the pending packages had the same version numbers as the published ones. Vendored packages then resolved registry copies of `shared-consts` 6.2.0, `protocol-validation` 15.0.0 and `network-query` 1.2.6, and `--assert-lockfile` still passed. After `changeset version` there were none. So a proof on an ordinary branch must run `changeset version` first, and the guard needs a stricter check.

**E. `resolveManifest` silently drops private runtime dependencies** (read in the code). Without this work, adding the editor would produce a mirror that lacks it, found only when the image build fails after the push.

## How unreleased versions resolve

In a real release (read in the workflow, not run):

1. Merging Version Packages lands the new versions on `main`.
2. The `release` job publishes the public packages to npm.
3. `apps-release-fresco` needs `release`. It runs `wait-for-npm-versions.mjs --app apps/fresco`, which polls until npm serves every version in `collectClosure`.
4. `mirror-app.mjs --with-lockfile` turns `workspace:^` into `^<new version>` and generates the lockfile from npm. `minimumReleaseAgeExclude` exempts `@codaco/*` from the waiting period.
5. The push starts the image build in the Fresco repository.

The private members are copied from the same commit, so they always match the public versions that they were developed with.

In the proof, `changeset version` stood in for step 1, and `bundle-pending-packages.mjs` for steps 2 to 4: it packs each public package with `pnpm pack`, which applies `publishConfig` as publishing does, and adds pnpm overrides to `file:vendor/*.tgz`. The difference is resolution from tarballs instead of the registry. Registry resolution of these versions is therefore not proved.

## Decisions

1. **Source workspace members, not `file:` dependencies or tarballs.** The members get their own lockfile importers and link to the app's single copies.
2. **Members are derived** from Fresco's `dependencies` and `optionalDependencies`, then followed through members. A public package that depends on a private one is still an error.
3. **The members are listed by path** in `pnpm-workspace.yaml`. `vendor/*` would also match `vendor/vitest-config`, which is a `file:` dependency.
4. **`vendor` is excluded in Fresco's tsconfig.** Files that the app imports are still type-checked.
5. **`protocols` ships only** `manifest.json`, `templates` and `sample`.
6. **The product must not ship `protocol-builder/src/testing`.** The spike does, because its page uses the in-memory host.

## Not settled

- Docker build, both architectures, and the runner stage.
- The runner patch copies all of `vendor` to `/tmp/vendor` and never removes it, so a bundled or hotfix image would carry the member sources. A normal release does not run that patch.
- The hotfix lane with members. `assertSpecifierDrivenChanges` and `assertBranchResolutionsCarried` consider the app and the public closure only (read).
- `pnpm peers check` reports the bundled schema 8 packages wanting older `motion`, `tailwind-config` and `effect`. I did not check whether the branch has the same warnings without the editor.
- Netlify, whose build memory is a separate risk in the design.

## Plan

### 1. Correct the published `FormStoreApi` type

- Change `packages/fresco-ui/src/form/store/formStore.ts`: `export type FormStoreApi = Omit<StoreApi<FormStore>, 'setState'> & { setState: (next: FormStore | Partial<FormStore> | ((state: Draft<FormStore>) => void), replace?: false) => void }`.
- Add a changeset for `@codaco/fresco-ui` (patch).
- Test: a type check against the built declarations asserts that `FormStoreApi` is not `never` and that `getState()` returns `FormStore`. It must fail with the old type.

### 2. Make `network-query` load on a server

- Change `packages/network-query/vite.config.ts`: `resolve.conditions` is `defaultClientConditions` without `browser`.
- Add a changeset for `@codaco/network-query` (patch).
- Test: extend `scripts/release/verify-publish-exports.mjs` (or add a check beside it) to import, in plain Node, the entries of the packages that servers use: `network-query`, `network-exporters`, `protocol-validation`, `protocol-utilities`, `shared-consts`. Assert that each import resolves. It must fail for the old `network-query` bundle.

### 3. Keep tests out of the image build

- Change `apps/fresco/.dockerignore`: add `**/__tests__/`.
- Test: covered by task 8, which must fail when the line is removed while those tests import the unpublished subpath.

### 4. Vendor private packages as source members

- Create `scripts/release/vendor-source-members.mjs`:
  - `memberPath(name: string, wsPackages): string`
  - `collectSourceMembers(wsPackages, appDir: string): string[]` (sorted; accepts absolute and relative `appDir`)
  - `vendorSourceMembers({ staging, members, wsPackages }): void`
  - `withWorkspaceMembers(workspaceYaml: string, paths: string[]): string`
- Change `scripts/release/resolve-manifest.mjs`: `resolveManifest(appDir, { catalog, wsPackages, keepPrivate = new Set() })`. Throw for a private package in `dependencies` or `optionalDependencies` that is not in `keepPrivate`; continue to drop private `devDependencies`. Check the classic apps first, because they use the same function.
- Create `scripts/release/vendor-source-members.test.mjs`. Assertions:
  - private packages reached through another member are included; packages reached only from `devDependencies` are not
  - a copied member has no `__tests__`, stories, `src/testing`, `scripts` or `devDependencies`, and no export that points at a file that was not copied
  - its public dependencies are `^<version>`, its private ones `workspace:^`, and no `catalog:` remains
  - two members with the same directory name throw, and so does a missing `packages:` block
  - an unlisted private runtime dependency throws with its name

### 5. Stage the members and follow them in the closure

Depends on 4.

- Change `scripts/release/mirror-app.mjs` `stage()`: collect, resolve with `keepPrivate`, vendor, and rewrite `packages:` after any seeding.
- Change `scripts/release/vendor-workspace-packages.mjs` `collectClosure` to walk through members. `wait-for-npm-versions.mjs` then waits for public packages that only a member uses.
- Tests, in `mirror-app.test.mjs`, `vendor-workspace-packages.test.mjs` and `wait-for-npm-versions.test.mjs`:
  - a staged fixture app with one private and one nested private package has both under `vendor/` and in `packages:`
  - a public package used only by a member is in the closure and is waited for
  - a public package that depends on a private one still throws

### 6. Guard the lockfile

Depends on 5.

- In `vendor-workspace-packages.mjs`, add `assertMembersShareInstances(lockfile, members): void`: every package that both `importers['.']` and a member name must have the same version and peer suffix.
- Extend `assertVendoredLockfile`: a `file:vendor/` snapshot may not depend on a registry copy of a package that is also vendored.
- Call the first from `mirror-app.mjs --with-lockfile`, before the push, and both from `--assert-lockfile`.
- Tests: a fixture with two `fresco-ui` peer suffixes throws and names both; the mixed lockfile of defect D throws; the schema 8 stack's own registry packages pass.

### 7. Dockerfile, tsconfig and the hotfix lane

Depends on 5.

- `apps/fresco/Dockerfile`: `COPY vendor ./vendor` in deps before the install; `COPY --from=deps /app/vendor ./vendor` in builder before `COPY . .`.
- `patchDockerfileForVendor`: stop adding the deps `COPY` when the Dockerfile has it (older hotfix branches do not); copy only `vendor/*.tgz` to the runner and remove `/tmp/vendor` afterwards.
- `apps/fresco/tsconfig.json`: exclude `vendor`.
- Include members' manifests and importers in `assertSpecifierDrivenChanges` and `assertBranchResolutionsCarried`, and count a changed member as a change for `packagesChangedSince`.
- Update `apps/fresco/CLAUDE.md` and the mirroring section of the root `CLAUDE.md`.
- Tests: exactly one deps-stage `COPY vendor`; the runner stage names only tarballs; an older Dockerfile is still patched; a lockfile change explained by a member's manifest passes.

### 8. CI job without credentials

Depends on 1 to 7. It must land before, or together with, the first Fresco import of the editor.

- Change `apps/fresco/release-test/build-image.sh`: run the guards of task 6. Do not duplicate its steps in the workflow.
- Change `.github/workflows/ci-and-release.yml`:
  - `detect` gains a `fresco_mirror` output, true when the **cumulative** pull request diff touches Fresco, a package in its closure or members, `scripts/release/`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` or `.changeset/`. It must be cumulative because `quality` will require the job.
  - New job `fresco-mirror-build`, `needs: detect`, `permissions: contents: read`, `timeout-minutes: 45`, no `environment` and no `secrets`:
    1. checkout with `persist-credentials: false`
    2. pnpm, Node and a frozen install
    3. `pnpm exec changeset version`, only in the runner's checkout, never committed (needed because of defect D; on a Version Packages head it has nothing to do). It worked locally with no token given to it by me; confirm in CI.
    4. `bash apps/fresco/release-test/build-image.sh`: build the closure, `--stage-only`, bundle, lockfile, guards, `docker build` for linux/amd64
    5. start the image with a Postgres service, wait for `/api/health`, and assert that the editor route's page loads without a missing module
  - Add the job to `quality`'s `needs`, accepting `skipped` only when `fresco_mirror` is false.
- Tests, in `scripts/release/release-credential-canary.test.mjs` or beside it: the job references no secret, environment or write permission, and never runs `mirror-app.mjs` without `--stage-only` or a dry run.
- Prove it red once: revert task 2 on a throwaway branch and see the job fail.

### 9. Build the image once by hand

Depends on 7, and needs Docker.

- Run `bash apps/fresco/release-test/build-image.sh`, then the `fresco-release-test` workflow.
- Assert: the container starts and migrates; `/app/vendor` and `/tmp/vendor` have no member sources; record the image size against the released image.
- Assert the sweep at startup, which only the real image proves: put a file in storage and insert its key in `UnreferencedFile` with a `deleteAfter` in the past, then restart the container. The row and the file are gone, and a file that an `Asset` row names remains.
