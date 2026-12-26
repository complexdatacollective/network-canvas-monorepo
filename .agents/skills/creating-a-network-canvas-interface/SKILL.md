---
name: creating-a-network-canvas-interface
description: 'Use when adding a NEW Network Canvas interface — a participant-facing interview stage type that does not exist yet (a new sociogram-like, name/edge generator, census, narrative, or informational screen). NOT for changing an existing interface. Keywords: new interface, new stage type, add interface, add a stage type, interview screen, interview stage, stage schema, interfaces/index, getInterface, INTERFACE_TYPES, INTERFACE_CONFIGS, interface illustration, interface documentation, schema version.'
---

# Creating a Network Canvas interface

## Overview

A Network Canvas "interface" is the fundamental data-collection unit in a Network Canvas interview. It is participant facing when administered via an interview client, and researcher facing when configured via a protocol builder. It is **one contract — a single stage-type string — realised across four surfaces that must ship together**: the protocol schema (contract), Architect (configuration builder), the interview runtime (instrument), and the documentation site. A new interface wired into only some of them is broken, not a smaller deliverable.

**Core principle:** confirm the schema target _before_ writing anything, build the same stage-type across all four surfaces in sync, reuse existing interface patterns, and prefer researcher configuration for participant-visible text — hardcode only where essential or generic boilerplate.

## When to use

- A researcher wants an interview screen / stage type that does not already exist.
- NOT for editing an existing interface — use `developing-network-canvas-ui` for its UI implementation guidance and `verifying-an-interface-change` for the verification loop — or for a non-stage UI feature, which uses only `developing-network-canvas-ui`.

## Before you write any code (in order)

1. **Invoke `developing-network-canvas-ui` (REQUIRED).** Reuse-first, accessibility, internationalisation, and participant tone are not optional add-ons here — they are the body of the work. This skill assumes you are already following it.
2. **Brainstorm the interface first.** A new stage type is a new feature; agree the interaction, the data it writes, and the configuration surface before touching files. Use your harness's brainstorming/planning flow (Claude Code: `superpowers:brainstorming`; Codex: planning mode) or a concise implementation plan when the request leaves behavior or schema shape ambiguous.
3. **Confirm the schema version with the user. Do not assume.** Ask explicitly: does this target the **current** schema version as a purely additive stage type (no migration), or does it require a **new** schema version (and therefore a migration)? "It's obviously additive" is exactly the assumption to surface to the user, not to make silently. **Determine the current version by reading `CURRENT_SCHEMA_VERSION`** (exported from `packages/protocol-validation/src/schemas/index.ts`) — never hardcode a version number. New stage files live under `src/schemas/<current>/stages/`, where `<current>` is that value. A version bump additionally means a new `schemas/<n>/` directory, a `migration.ts`, and an entry in `SchemaVersionSchema`.

## The four surfaces — all must ship together

The stage-type string (e.g. `'TimelineSorter'`) is the single contract. It is wired by hand in each surface; **the change is incomplete until all four agree.** Read the cited exemplar in each before writing. Below, `<current>` is the value of `CURRENT_SCHEMA_VERSION` (see step 3) — read it, don't assume a number.

| Surface                 | Where                          | What to do                                                                                                                                                                                                                           | Register / anchor at                                                                                                                                                                                                                                                           | Exemplar                               |
| ----------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- |
| **Contract** (schema)   | `packages/protocol-validation` | Create `src/schemas/<current>/stages/<name>.ts` extending `baseStageSchema` with `type: z.literal('<Name>')`; tag every variable reference with `entityAttributeReference(...)`; add tests under `src/schemas/<current>/__tests__/`. | Import + re-export + add to the discriminated-union array in `src/schemas/<current>/stages/index.ts`.                                                                                                                                                                          | `stages/network-composer.ts`           |
| **Builder** (configure) | `apps/architect`               | Add the picker entry; build the editor sections researchers use; give it a default name.                                                                                                                                             | `packages/protocol-builder/src/stageChooser/interfaceOptions.ts` (`INTERFACE_TYPES`), `StageEditor/Interfaces.tsx` (`INTERFACE_CONFIGS`), new `components/sections/<Name>/*` exported from `components/sections/index.tsx`, `StageEditor/autoStageName/generateStageLabel.ts`. | `components/sections/FamilyPedigree/*` |
| **Instrument** (run)    | `packages/interview`           | Create `src/interfaces/<Name>/<Name>.tsx`; consume the shared `Prompts` component; draw its illustration in `packages/interface-images`.                                                                                             | `case '<Name>'` in `getInterface` (`src/interfaces/index.tsx`); `<Name>` in `ILLUSTRATIONS` (`packages/interface-images/src/InterfaceIllustration.tsx`).                                                                                                                       | any dir under `src/interfaces/`        |
| **Documentation**       | `apps/documentation`           | Write the per-interface doc page; the sidebar auto-generates from the filesystem + frontmatter.                                                                                                                                      | `docs/design-protocols/interface-documentation/<name>.en.mdx` with `title:` frontmatter.                                                                                                                                                                                       | `sociogram.en.md`, `geospatial.en.mdx` |

**Easy-to-miss sync points** (a stage-type that compiles can still be half-wired):

- **`protocol-utilities` switches on stage type** in `generateNetwork.ts` and `SyntheticInterview.ts` for synthetic-network generation — add a case if the new stage produces, clears, or shapes alter data. (`StageType` is sourced from `@codaco/protocol-validation`, so the type tracks the schema automatically; only the per-stage behaviour needs wiring.)
- **The illustration is mandatory, not optional.** Architect, the stages menu, the documentation and networkcanvas.com show a drawing of every interface. Draw it in `packages/interface-images/src/illustrations/<Name>.tsx`, following the rules in that package's README, and add it to `ILLUSTRATIONS` in `src/InterfaceIllustration.tsx`: TypeScript refuses to compile without an entry for every stage type. If the drawing shows nodes, edges or another configured colour, check that `getIllustrationSettings` (`src/illustrationSettings.ts`) reads them from where the new stage stores them, and add the stage to `src/__tests__/illustrationSettings.test.ts`, which also refuses to compile without it.
- **Architect variable-usage detection** keys off hand-maintained reference paths. If the stage references variables at non-standard locations, mirror the schema's cross-reference keys or the variables get falsely flagged "unused".

## Essential interface design principles

**Reuse existing interface patterns before inventing new ones.** Most new interfaces are recombinations of patterns that already exist — walk the reuse ladder from `developing-network-canvas-ui` at the _interface_ level, not just the component level.

- **Multiple tasks within one stage → the `prompts` concept.** Do not invent a per-stage list of tasks/questions. Use prompts end to end: a `prompts` array in the schema, the shared prompt-list editor in Architect (reuse `EditableList` + `PromptText`, mirror `NameGeneratorPrompts`), and the runtime `Prompts` component (`packages/interview/src/components/Prompts/Prompts.tsx`) which already handles rotation, animation, and screen-reader announcement.
- **Placement / drag / roster / selection/ and forms** are solved — build on the existing canvas, node, form, field, and collection primitives rather than net-new interaction code.

**Minimise hardcoded participant text; prefer researcher configuration.** Hardcoded participant copy is sometimes unavoidable, but it is **strongly discouraged** unless the text is essential or generic boilerplate. The test before typing a string literal: _would a researcher plausibly want to change this wording for their study?_ If yes — prompt text, instructions, study-specific labels, meaningful empty states — it is a **researcher-authored configuration field**: define it in the stage schema, expose it in the Architect editor, store it in the protocol, and render it from props. Hardcoding is acceptable for **generic UI chrome and boilerplate** (button labels like "Continue", structural/navigational text with no study-specific meaning) and where externalising it genuinely adds no value — and even then prefer the existing shared components, which already carry the right copy and tone.

## Definition of done

- [ ] Schema version confirmed with the user (additive vs. new version + migration).
- [ ] **Contract:** schema file created, registered in `stages/index.ts`, variable refs tagged, tests pass.
- [ ] **Builder:** picker entry, editor sections, default name — researcher can fully configure it in Architect.
- [ ] **Instrument:** runtime component registered in `getInterface`, renders from config, consumes `Prompts`.
- [ ] **Documentation:** `<name>.en.mdx` page written in `apps/documentation`, following the `writing-user-facing-text` skill.
- [ ] Sync points: `protocol-utilities` behaviour (`generateNetwork`/`SyntheticInterview` case if it shapes data); illustration drawn, added to `ILLUSTRATIONS`, and shown in the colours of the stage's own types.
- [ ] Participant copy a researcher would want to control is configuration, not hardcoded (generic/boilerplate chrome excepted).
- [ ] One stage-type string is identical everywhere it is referenced.

## Common mistakes

| Mistake                                                    | Do instead                                                                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Assuming "schema 9, additive, no migration" without asking | Confirm the target schema version with the user before any layer.                                                               |
| Wiring schema + runtime, forgetting Architect and/or docs  | Treat all four surfaces as one deliverable; use the Definition of done.                                                         |
| Skipping the documentation page because "code works"       | The `apps/documentation` page is a required surface, not a follow-up.                                                           |
| Baking study-specific participant copy into the component  | If a researcher would want to change the wording, make it a config field; hardcode only essential/boilerplate chrome.           |
| Inventing a bespoke per-stage task list                    | Use the `prompts` concept across schema, editor, and runtime.                                                                   |
| Adding the stage type only where it's declared             | Also wire its runtime behaviour — e.g. a `generateNetwork`/`SyntheticInterview` case in `protocol-utilities` if it shapes data. |
| Forgetting the illustration                                | Draw `packages/interface-images/src/illustrations/<Name>.tsx` and add it to `ILLUSTRATIONS`.                                    |

## Quick reference

- **Schema stages + registry:** `packages/protocol-validation/src/schemas/<current>/stages/` (`index.ts` is the union); read `CURRENT_SCHEMA_VERSION` from `schemas/index.ts` for `<current>`.
- **Architect editor registry:** `apps/architect/src/components/StageEditor/Interfaces.tsx`; picker in `packages/protocol-builder/src/stageChooser/interfaceOptions.ts`; sections in `components/sections/`.
- **Runtime registry:** `packages/interview/src/interfaces/index.tsx` (`getInterface`); prompts at `src/components/Prompts/Prompts.tsx`.
- **Docs:** `apps/documentation/docs/design-protocols/interface-documentation/<name>.en.mdx`.
- **Sync points:** `packages/protocol-utilities/src/SyntheticInterview.ts` / `generateNetwork.ts` (per-stage behaviour); illustration in `packages/interface-images/src/illustrations/`, registered in `src/InterfaceIllustration.tsx`.
