# Screenshots to Regenerate

Screenshots that need to be replaced, grouped by the documentation page they appear on.
Image paths are relative to `apps/documentation/public`.

## September 2026 releases (Architect 8.3.0, Interviewer 8.3.0, Fresco 4.2.0)

Every image in the Building a protocol tutorial was recaptured for 8.3.0,
not only the ones these releases changed: that article's screenshots all
predated the new stage editor, so the whole set was retaken together.

Every Architect and Fresco image these releases made stale has been recaptured
from the release builds (the `changeset-release/main` tree, which carries the
release version numbers): Architect 8.3.0 driving the bundled Sample Protocol,
and Fresco 4.2.0 running locally against Postgres and MinIO, with the sample
protocol imported and six participants and interviews. Interviewer's dashboard,
setup and shell captures were recaptured the same way, and it gained
`interviewer-guide/interview-settings.png`, a new capture of the in-interview
settings menu, now shown in Using Interviewer. Its in-interview captures are
the exception, and are listed as outstanding below.

One set is still outstanding: the **interview interface stage** captures below,
and `finish.png` in the table above, were taken before 8.3 moved Exit into a
settings popover, so they show the old rail with an exit icon at the top. `interviewer-ui.png`, which the navigation
walkthrough depends on, has been recaptured; the stage shots need an interview
driven through the sample protocol with representative data, which is a
separate pass. Every other row of the 8.3.0 work is done.
`architect-guide/information-interface.png` and `architect-guide/edit-item.png`,
which were recaptured for 8.3.0, are outstanding again, because an Information
stage is now written in a single rich text editor (see "Information page as
one text" below).

## Protocol editing in Fresco

You can create, edit and publish protocols in Fresco, and the dashboard has a new
navigation bar. These images show the previous interface:

| Image                                    | Page                                      | What changed                                                                                    |
| ---------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `fresco-images/protocols-page.png`       | `collect-data/fresco/using-fresco.en.mdx` | The page lists each protocol once, with **New protocol**, **Import** and **Templates** buttons. |
| `fresco-images/features/dashboard.png`   | `collect-data/fresco/about.en.mdx`        | The dashboard lists the live protocols and what needs attention.                                |
| `fresco-images/interviews-filtering.png` | `collect-data/fresco/using-fresco.en.mdx` | The table has a **Version** column and a **Protocol and version** filter.                       |
| `fresco-images/participants-page.png`    | `collect-data/fresco/using-fresco.en.mdx` | The buttons have new sizes and colors.                                                          |
| `fresco-images/settings-page.png`        | `collect-data/fresco/using-fresco.en.mdx` | The buttons have new sizes and colors.                                                          |
| `fresco-images/activity-feed.png`        | `collect-data/fresco/using-fresco.en.mdx` | The table is now on its own page, **Recent activity**.                                          |

`collect-data/fresco/editing-protocols.en.mdx` has no images yet. It needs pictures of the
**Stages** page, the **Overview** page and the publish dialog.

## Protocol localization (schema 9)

Protocols can now be written in more than one language, and the interview
gained a Language Chooser interface. These images predate that work:

| Image                                      | Page                                                | What changed                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------ | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `key-concepts/interfaces/utilities.png`    | `design-protocols/key-concepts/interfaces.en.mdx`   | The utility interfaces now include **Language Chooser**, between Information and Anonymisation.                                                                                                                                                                                                                  |
| `interviewer-guide/interview-settings.png` | `collect-data/interviewer/using-interviewer.en.mdx` | The Display options panel shows **Text size** and **Language** as labelled fields, not under headings, and the **Exit interview** and **Display options** buttons have the same border as the navigation toolbar. Retake it once the interview controls are final. The alt text already describes the new panel. |

`architect/new-protocol-dialog.png` was recaptured in October 2026 from
Architect on the schema 9 line, together with a new set under
`architect/localization/` for the Translating Your Protocol article (the
Languages page, the Add languages dialog, the translation table, the stage-list
notes, the stage editor's language menu and missing-translation note), the
Language Chooser page (its stage editor) and Preview Mode (the Preview language
menu). Still outstanding for Translating Your Protocol: the **Change language**
dialog, and a **Summary** tab stage listing a text in every language.

## Architect start screen (December 2026)

Architect's start screen was redesigned. The three images that show it were
recaptured on 31 December 2026 in English, with headless Chromium and reduced
motion. They were taken from the development server, after the notice about
installing Architect was dismissed and the **Development Protocol** button, which
released versions do not have, was hidden:

- `architect/home-screen.png`: the first page, with its three buttons and the
  drawing of the compasses (window of 1540 by 866, scale 1).
- `architect/library-tabs.png`: the **Open a protocol** page with four saved
  protocols (window of 1540 by 866, scale 1). The file keeps its old name
  because the translated pages use it too.
- `cegrm-tutorial/template-library.jpg`: the **Choose a template** page with the
  CEGRM template open (window of 1440 by 987, scale 2).

The other images of Architect that show the pages of an open protocol are still to
be recaptured. They show a bar with Architect's icon and the links to the pages
above the protocol's card, and no header above the bar. The links are now on the
card, and the bar is shown on the other pages and after the card has scrolled out
of view. The name of a stage is now in line with its picture and its sections.

The Spanish and French pages use the same files, and are outstanding: their text and
descriptions still describe the old screen. They are updated in the next
translation pass: `getting-started.es.mdx`, `getting-started.fr.mdx`,
`implementing-cegrm.es.mdx` and `implementing-cegrm.fr.mdx`.

## Narrative preset filters (schema 9)

Schema 9 gives each Narrative preset a filter of its own and removes the
stage's filter. The Building a protocol tutorial's captures of the Narrative
stage editor and the preset dialog (`architect-guide/narrative.png`,
`architect-guide/edit-preset.png` and `architect-guide/edit-preset2.png`) were
recaptured in November 2026 and show this. The Narrative interface page
(`interface-documentation/narrative.en.md`) has no capture of the preset filter
yet; one would help.

## Stage introduction panels removed (schema 9)

Schema 9 removed the introduction panel from the Per Alter Form, Per Alter
Edge Form, Dyad Census and Tie-Strength Census. Instructions now go in an
Information stage placed before the stage; the Ego Form keeps its panel. The
Building a protocol tutorial now shows this capture only to Architect Classic
readers; Architect needs a fresh one:

| Image                                | Page                                                    | What changed                                                                                                               |
| ------------------------------------ | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `architect-guide/per-alter-form.png` | `design-protocols/tutorials/building-a-protocol.en.mdx` | Shows the removed **Task introduction** section. Recapture the Per Alter Form editor, then show it in the `current` block. |

The Per Alter Form and Per Alter Edge Form interface pages no longer show
`interface-documentation/per-alter-form/architect-intro.png` and
`interface-documentation/per-edge-form/architect-intro.png`.

## Information page as one text (schema 9)

An Information stage's page heading and list of items became one text, written
in a single editor, with images, audio and video placed in it as blocks. These
images predate that work:

| Image                                                     | Page                                                                                                                   | What changed                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `interface-documentation/information/architect-items.png` | `design-protocols/interface-documentation/information.en.mdx`                                                          | ✅ Recaptured on 15 December 2026, with the image block selected and its settings open, because the image settings became a compact popup.                                                                                                                                                                                                         |
| `architect/localization/editor-missing-translation.png`   | `design-protocols/tutorials/translating-your-protocol.en.mdx`, `design-protocols/tutorials/building-a-protocol.en.mdx` | ✅ Recaptured on 15 December 2026, because the note under the field now ends with "English wording": the Welcome stage's **Rich Text** field with Spanish chosen, and a toolbar with buttons for conditional text and conditional sections. The image's description names that field on both pages, in English, Spanish and French.                |
| `architect/localization/translation-table.png`            | `design-protocols/tutorials/translating-your-protocol.en.mdx`, `design-protocols/tutorials/building-a-protocol.en.mdx` | ✅ Recaptured on 15 December 2026, because it showed the removed **Page heading** and **Item** rows: the Language Chooser and Welcome stages, with the Welcome stage's name and heading translated into Spanish, and the whole page in one **Content** row. Its description on the Translating your protocol page was rewritten in English.        |
| `architect-guide/information-interface.png`               | `design-protocols/tutorials/building-a-protocol.en.mdx`                                                                | Shows the removed **Page heading** field and list of items. Recapture the Information stage editor as it opens: the **Configure content** section with its empty **Create or edit content** editor.                                                                                                                                                |
| `architect-guide/edit-item.png`                           | `design-protocols/tutorials/building-a-protocol.en.mdx`                                                                | Shows the removed **Create item** dialog, so the tutorial now shows this capture only to Architect Classic readers. Recapture the **Configure content** section with "Welcome to the Sample Protocol" as a heading and an image block selected so that its settings show, then show it in the `current` block of "Adding images, video and audio". |

The Architect captures that show a rich text editor's toolbar were retaken on
2 December 2026, so they show its current grouping and its button for conditional text
(see "Forms as rich text" below). `information-interface.png` and
`edit-item.png`, listed above, are still outstanding, and are marked as
outstanding in the Building a protocol table.

The Sample Protocol's default language is now English (`en`), and no longer
American English (`en-US`), so the new `translation-table.png` shows English
columns and the tag "Shown in English", as `editor-missing-translation.png`
shows "English wording". `architect/localization/languages-page.png` and
`architect/localization/editor-language-menu.png` still show American English,
and the "Offering the protocol in more than one language" section of Building a
protocol and the Translating your protocol page still say that the Sample
Protocol is written in American English.

## Interface documentation (Architect and interview captures)

In November 2026 every Architect Classic stage-editor capture on the
interface documentation pages was recaptured from Architect (schema 9),
keeping the same file names and the same example content (stage names,
prompts, fields, the census-tract GeoJSON and the Mapbox key):
`shared/shared-configuration.png` (re-annotated), `ego-form/architect-ego-form.png`,
`information/architect-items.png`, `name-generators/add-screen.png`,
`name-generators/side-panel.png`, `name-generators/architect-search.png`,
`ordinal-bin/architect_1.png`, `ordinal-bin/architect_2.png`,
`per-alter-form/add-screen.png`, `per-alter-form/architect-node-type.png`,
`per-alter-form/architect-form.png`, `per-edge-form/architect-edge-type.png`,
`per-edge-form/architect-form.png`, `geospatial/geojson.png`,
`geospatial/selection-property.png` and `geospatial/upload-api-key.png`.
`per-alter-form/architect-node-type.png`, `per-edge-form/architect-edge-type.png`
and `name-generators/architect-search.png` were retaken on 2 December 2026,
because the stage editor's section list now names the **Form** section (in
place of **Form configuration**) and includes **Data file columns** for a
roster.

The Interviewer 6.x interview captures on the name generator pages were
recaptured from the current interview runtime in the same pass, with the same
prompts, names and form fields: `name-generators/preview.png` (re-annotated),
`name-generators/ng-form.png` and `name-generators/ng-quick.png`.

## Using Interviewer (Interviewer screenshots)

Source: `docs/collect-data/interviewer/using-interviewer.en.mdx`

This article switches between **Interviewer Classic** and **Interviewer** via
`<AppSwitch axis="interviewer">`. Screens that exist in both versions use
`<InterviewerScreenshot name="<name>">`, which shows the 6.x shot from
`/assets/img/sample-protocol/<name>.png` (these already exist) and the
Interviewer shot from `/assets/img/interviewer-guide/<name>.png` — the name
must match the 6.x screenshot it replaces. Interviewer-8-only screens (the setup
wizard, security, import/delete dialogs) use plain `![](…)` images pointing
directly at `/assets/img/interviewer-guide/`.

> Note: the article now defaults to the **Interviewer** tab, so a missing 8 image
> shows as broken by default. `start-new-section` and `export-section` are now
> **6.x-only** (inside `app="classic"` blocks) and need no 8 capture.

**Dashboard / setup / shell:**

| Image (`/assets/img/interviewer-guide/…`) | Screen                                                 | Status                                           |
| ----------------------------------------- | ------------------------------------------------------ | ------------------------------------------------ |
| `start-screen.png`                        | Dashboard (deck + Protocols / Data toggle)             | ✅ Recaptured for 8.3.0                          |
| `protocol-card.png`                       | Protocol card (anatomy + Start new interview button)   | ✅ Captured                                      |
| `case-id.png`                             | Case ID entry dialog                                   | ✅ Captured                                      |
| `import-protocol.png`                     | Import a protocol dialog (file + URL) — 8 only         | ✅ Captured                                      |
| `delete-protocol.png`                     | Delete-protocol confirmation — 8 only                  | ✅ Captured                                      |
| `welcome.png`                             | First-run welcome screen — 8 only                      | ✅ Recaptured for 8.3.0                          |
| `setup-intro.png`                         | Setup wizard introduction — 8 only                     | ✅ Recaptured for 8.3.0                          |
| `securing-data.png`                       | Wizard "Securing your data" step — 8 only              | ✅ Recaptured for 8.3.0                          |
| `auth-method.png`                         | Wizard "Choose an authentication method" — 8 only      | ✅ Recaptured for 8.3.0                          |
| `analytics.png`                           | Wizard analytics-preference step — 8 only              | ✅ Recaptured for 8.3.0                          |
| `settings.png`                            | Settings screen — 8 only                               | ✅ Recaptured for 8.3.0                          |
| `interviewer-ui.png`                      | In-interview navigation (rail / bar: up / down / exit) | ✅ Captured                                      |
| `finish.png`                              | Finish screen                                          | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `finish-confirm.png`                      | Finish confirmation dialog — 8 only                    | ✅ Captured                                      |
| `interview-complete.png`                  | Interview-complete screen — 8 only                     | ✅ Captured                                      |
| `resume-section.png`                      | The Data page (status, progress, multi-select)         | ✅ Captured                                      |
| `lock-screen.png`                         | The lock screen — 8 only                               | ✅ Captured                                      |

**Interview interface stages** (version-swapped — each matches a 6.x shot of the same name in `sample-protocol/`):

| Image (`/assets/img/interviewer-guide/…`) | Interface                          | Status                                           |
| ----------------------------------------- | ---------------------------------- | ------------------------------------------------ |
| `welcome-info.png`                        | Information (welcome stage)        | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `consent-form.png`                        | Ego Form (consent)                 | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `ego-form.png`                            | Ego Form (full)                    | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `quick-add.png`                           | Quick Add name generator           | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `side-panel.png`                          | Name generator with side panel     | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `using-forms.png`                         | Name generator using forms         | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `blue-nodes.png`                          | Multiple node types (clinic nodes) | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `small-roster.png`                        | Small roster name generator        | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `large-roster.png`                        | Large roster name generator        | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `per-alter-form.png`                      | Per-Alter Form                     | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `sociogram-positioning.png`               | Sociogram                          | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `dyad-census.png`                         | Dyad Census                        | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `cat-bin.png`                             | Categorical Bin                    | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `narrative.png`                           | Narrative                          | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |
| `ordinal-bin.png`                         | Ordinal Bin (contact frequency)    | 🔄 Recapture — pre-8.3 rail (exit icon, no gear) |

## Building a protocol (Architect screenshots)

Source: `docs/design-protocols/tutorials/building-a-protocol.en.mdx`

This article switches every screenshot between Architect and Architect
Desktop via `<AppScreenshot name="<name>" web="true"></AppScreenshot>`. The
component derives both paths from `name`: the Desktop shot at
`/assets/img/architect-classic-guide/<name>.png` (these already exist) and the Web shot at
`/assets/img/architect-guide/<name>.png`. Without `web="true"`, the Desktop
shot is shown in both views. To wire a new Web capture, drop it at
`/assets/img/architect-guide/<name>.png` and add `web="true"` to that
screenshot in the article.

| Image (`/assets/img/architect-guide/…`) | Status                                                  |
| --------------------------------------- | ------------------------------------------------------- |
| `add-a-stage.png`                       | ✅ Recaptured for 8.3.0                                 |
| `information-interface.png`             | 🔄 Recapture (see above)                                |
| `edit-item.png`                         | 🔄 Recapture (see above)                                |
| `completed-stage.png`                   | ✅ Recaptured for the map of the stages                 |
| `node-type.png`                         | ✅ Recaptured for 8.3.0                                 |
| `node-type-shape.png` (Web-only)        | ✅ Recaptured for 8.3.0                                 |
| `edit-prompt.png`                       | ✅ Recaptured for forms as rich text on 2 December 2026 |
| `side-panel.png`                        | ✅ Recaptured for forms as rich text on 2 December 2026 |
| `form-fields.png`                       | ✅ Recaptured on 15 December 2026                       |
| `input-control.png` (Web-only)          | ✅ Recaptured on 15 December 2026                       |
| `validation.png`                        | ✅ Recaptured on 15 December 2026                       |
| `fields-inputs-prompts.png`             | ✅ Recaptured for forms as rich text on 2 December 2026 |
| `adding-roster.png`                     | ✅ Recaptured on 15 December 2026                       |
| `roster-sort.png`                       | ✅ Recaptured for forms as rich text on 2 December 2026 |
| `roster-search.png`                     | ✅ Recaptured for forms as rich text on 2 December 2026 |
| `ego-form.png`                          | ✅ Recaptured on 15 December 2026                       |
| `ego-form-fields.png`                   | ✅ Recaptured on 15 December 2026                       |
| `per-alter-form.png`                    | ✅ Recaptured for 8.3.0                                 |
| `sociogram-background.png`              | ✅ Recaptured for 8.3.0                                 |
| `sociogram-layout.png`                  | ✅ Recaptured for 8.3.0                                 |
| `edge-creation.png`                     | ✅ Recaptured for 8.3.0                                 |
| `dyad-skip.png`                         | ✅ Recaptured for forms as rich text on 2 December 2026 |
| `dyad-prompt.png`                       | ✅ Recaptured for forms as rich text on 2 December 2026 |
| `variable-toggling.png`                 | ✅ Recaptured for 8.3.0                                 |
| `catbin-variables.png`                  | ✅ Recaptured for 8.3.0                                 |
| `filter-skip.png`                       | ✅ Recaptured for 8.3.0                                 |
| `skip.png`                              | ✅ Recaptured for 8.3.0                                 |
| `catbin-prompt.png`                     | ✅ Recaptured for forms as rich text on 2 December 2026 |
| `followup.png`                          | ✅ Recaptured for 8.3.0                                 |
| `narrative.png`                         | ✅ Recaptured for 8.3.0                                 |
| `edit-preset.png`                       | ✅ Recaptured for 8.3.0                                 |
| `edit-preset2.png`                      | ✅ Recaptured for 8.3.0                                 |
| `narrative-behaviors.png`               | ✅ Recaptured for 8.3.0                                 |

## About Fresco

Source: `docs/collect-data/fresco/about.en.mdx`

| Image                                              | Alt text              | Status                  |
| -------------------------------------------------- | --------------------- | ----------------------- |
| `/assets/img/fresco-images/features/dashboard.png` | The Fresco dashboard. | ✅ Recaptured for 4.2.0 |

## Using Fresco

Source: `docs/collect-data/fresco/using-fresco.en.mdx`

| Image                                                   | Alt text                                | Status                  |
| ------------------------------------------------------- | --------------------------------------- | ----------------------- |
| `/assets/img/fresco-images/protocols-page.png`          | The protocols page in the dashboard.    | ✅ Recaptured for 4.2.0 |
| `/assets/img/fresco-images/participants-page.png`       | The participants page in the dashboard. | ✅ Recaptured for 4.2.0 |
| `/assets/img/fresco-images/participants-add-single.png` | Adding a single participant             | ✅ Replaced             |
| `/assets/img/fresco-images/csv-import.png`              | The CSV import dialog                   | ✅ Replaced             |
| `/assets/img/fresco-images/settings-page.png`           | The settings page in the dashboard.     | ✅ Recaptured for 4.2.0 |

## Workflows overview (Planning a Study)

Source: `docs/get-started/planning-a-study/workflows.en.mdx`

| Image                                             | Alt text                                                                                                | Status                                                                                 |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `/assets/img/offline-data/workflows-overview.svg` | The three-step Network Canvas workflow (design → collect → export) with per-step app/options and icons. | ✅ New hand-authored SVG (brand colors, Quicksand). Revisit if app names/icons change. |

## Deployment guide

Sources: `docs/collect-data/fresco/guide.en.mdx` and `docs/collect-data/fresco/guide-vercel.en.mdx` (both reference the same images)

| Image                                   | Alt text / caption                                                  | Status                  |
| --------------------------------------- | ------------------------------------------------------------------- | ----------------------- |
| `/assets/img/fresco-images/fresco1.png` | Enter a username and password                                       | ✅ Recaptured for 4.2.0 |
| `/assets/img/fresco-images/fresco2.png` | Paste your environment variable into the form                       | ✅ Recaptured for 4.2.0 |
| `/assets/img/fresco-images/fresco3.png` | Upload a protocol                                                   | ✅ Recaptured for 4.2.0 |
| `/assets/img/fresco-images/fresco4.png` | The final setup step links to documentation and opens the dashboard | ✅ Recaptured for 4.2.0 |

---

# ✅ DONE: Document the two storage backend options (S3 vs UploadThing)

> **Status: implemented** — the prose/spec changes below have been written across all
> six articles and the documentation app builds cleanly. Still outstanding: the two
> **new screenshots** (storage provider selector + S3 config form) listed at the end.
>
> The deployment docs previously presented **UploadThing as the only storage option**.
> Fresco offers a storage-provider choice during first-run setup:
> **UploadThing** (hosted) **or any S3-compatible store** (AWS S3, MinIO, Cloudflare R2,
> Backblaze B2). This is now documented across the articles below.

## Background (verified against the Fresco source at `../Fresco`)

- First-run **setup wizard** has steps: **Create account → Configure storage → Upload protocol → Documentation**. The storage step lets the user pick a provider via a selector (`StorageProviderSelector.tsx`), then fill a provider-specific form.
- **Provider selection precedence** (`lib/storage/config.ts`): `STORAGE_PROVIDER` env var (pins the choice, locks the UI) → `storageProvider` DB setting → default **`uploadthing`**.
- **The chosen provider cannot be changed once any protocol/asset has been uploaded** (`hasProtocols()` guard). Worth calling out explicitly in the docs.
- **Per-file upload limit is 256 MB** for both providers (`fresco.config.ts` → `MAX_PROTOCOL_UPLOAD_BYTES`).
- Storage can be configured **in the UI** (saved to DB) or **pinned via env vars** (then shown read-only/"locked" in the UI).

### Environment variables (exact names, from `env.js`)

| Provider           | Env vars                                                                                             |
| ------------------ | ---------------------------------------------------------------------------------------------------- |
| Switch             | `STORAGE_PROVIDER` = `s3` \| `uploadthing` (optional; pins provider)                                 |
| UploadThing        | `UPLOADTHING_TOKEN`                                                                                  |
| S3 / S3-compatible | `S3_ENDPOINT`, `S3_PUBLIC_URL`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` |

- `S3_ENDPOINT` = server-side API URL; `S3_PUBLIC_URL` = browser-facing URL used to sign GET/PUT URLs. **They differ for MinIO behind a reverse proxy** (public URL = your Fresco domain); for AWS S3 / R2 they're usually the same.
- ⚠️ Note: `advanced.en.mdx` still documents the **outdated** `UPLOADTHING_SECRET` / `UPLOADTHING_APP_ID` vars — these are superseded by the single `UPLOADTHING_TOKEN`. Fix while we're in here.

### When to choose which (for a "choosing a backend" callout)

- **UploadThing** — easiest: paste one token, no infra. Free tier is US-only (2 GB); EU regions require a paid plan. Requires the `/api/uploadthing` endpoint to be reachable from the public Internet (upload callback).
- **S3-compatible** — full control over region/data residency, self-hostable (MinIO), low lock-in. No public callback endpoint required. More setup (6 fields + bucket/CORS prep).

## Documentation changes needed, by article

> **Decision (2026-06-15):** the standard guides keep S3 light — they recommend
> UploadThing for most studies, list the reasons to choose S3, and link out. The full
> S3 setup detail lives in **advanced deployment**.

### 1. `deployment/guide.en.mdx` and `deployment/guide-vercel.en.mdx` — PRIMARY

- Renamed the **"Create a storage bucket using UploadThing"** section → **"Configure storage"**.
- Added an intro explaining the two options, recommending **UploadThing for most studies**, listing the reasons to choose S3, and linking S3 users to `advanced#storage-configuration`.
- Kept the existing 8-step **UploadThing** path under the H4 `#### Create a storage bucket using UploadThing` (preserves the in-app deep-link anchor).
- Noted that the provider is chosen during onboarding and **cannot be changed from the dashboard afterward** (only credentials are editable later), plus the 256 MB protocol file limit.
- **No new screenshots needed** here — S3 detail is not in these guides.

### 2. `deployment/advanced.en.mdx` (self-hosted Docker) — home for S3 detail

- Replaced outdated `UPLOADTHING_SECRET` / `UPLOADTHING_APP_ID` with `UPLOADTHING_TOKEN`.
- Added a `### Storage Configuration` section documenting both providers: `UPLOADTHING_TOKEN`, or `STORAGE_PROVIDER=s3` + all six `S3_*` vars (with a reference table), the endpoint-vs-public-URL nuance, CORS, and the bucket prep. Added storage hints to the Docker Compose example.
- Noted that self-hosting with MinIO removes the public `/api/uploadthing` callback requirement.

### 3. `deployment/it-faq.en.mdx`

- Already covers S3-compatible backends well — add a cross-link to the new "Configure storage" section so the setup guide and IT FAQ stay consistent.

### 4. `deployment/cloud-pricing.en.md`

- UploadThing pricing is covered. Add a short note on S3-compatible cost models (AWS S3 storage/egress, R2 flat/no-egress, B2, self-hosted MinIO).

### 5. `using-fresco.en.mdx`

- Line ~57 says assets upload "to the UploadThing service" — generalize to "to your configured storage provider".

### 6. `faq.en.mdx`

- Verify storage/GDPR answers reflect both backends (mostly OK; check the "study assets stored in S3 via UploadThing" line reads correctly for the S3 case).

## Storage docs screenshots

- `fresco2.png` — UploadThing token form (Configure Storage step) — ✅ Replaced.
- `configure-storage-s3.png` — Configure Storage step with S3-compatible selected — ✅ Added to the basic guides (`guide.en.mdx` / `guide-vercel.en.mdx`) in the new "Use an S3-compatible bucket" steps. (The advanced guide is env-based: no screenshot.)

## Custom node shapes (schema 9)

The Node appearance section of the node type editor gained a **Custom
shapes** area, and the Codebook page now opens the same node type editor as
the stage editors (titled **Edit this node type**, with a **Save entity**
button). The captures of that dialog were retaken to show both. The other
images in `/assets/img/custom-node-shapes/` are new and current.

| Image                                                                   | Status        |
| ----------------------------------------------------------------------- | ------------- |
| `/assets/img/architect/edit-node-type-web.png` (Codebook)               | ✅ Recaptured |
| `/assets/img/architect-guide/node-type-shape.png` (Building a protocol) | ✅ Recaptured |
| `/assets/img/custom-node-shapes/architect-custom-shapes.png`            | ✅ Recaptured |

## Forms as rich text (schema 9)

Stage forms became rich text documents with field blocks, and the rich text
toolbar gained buttons that add an attribute, a field, conditional text and a
conditional section
in place of the syringe and the inline versions. The captures that showed the
old field list, the field dialog, the Ego Form introduction panel or the old
toolbar were first retaken on 27 November 2026. Block frames (a field has no
border of its own, and its attribute and its settings button appear only when
it is hovered or selected), the button for conditional text, the "First node: Label" wording,
the **Data file columns** section of a roster stage, the name of the
**Form** section and the removal of the **Task introduction** section all
arrived after that, so these captures were retaken again on 2 December 2026
from Architect driving the Sample Protocol. Each capture keeps its size and
its example content, with two exceptions. `adding-roster.png` now shows the
**Data file columns** section with a row for each column of the data file, in
place of the data file and the box that listed its attributes, because the
tutorial asks the reader to map each column at that point.
`piped-text/logic-block.png` is now 1496 by 882 pixels (it was 1504 by 758),
because each version of the conditional section is now drawn in a frame of its own,
which makes the section taller. In `editor-missing-translation.png`, the
guidance under **Rich Text** now names both conditional text and conditional
sections.
The retaken captures are:

- Building a protocol: the captures marked "2 December 2026" in the table
  above, including the roster captures, `dyad-skip.png`, whose section list no
  longer includes **Task introduction**, and `side-panel.png`, whose panel
  title is now a rich text field.
- Forms: `key-concepts/forms/form.png` (with a field hovered) and `field.png`
  (with its settings opened from the field's settings button).
- Interface documentation, from a protocol named "Interface Documentation"
  with the same stage names as before:
  `interface-documentation/ego-form/architect-ego-form.png`,
  `per-alter-form/architect-form.png`, `per-edge-form/architect-form.png`,
  `name-generators/side-panel.png` and `information/architect-items.png`.
- Piped Text: `piped-text/logic-block.png`.
- Translating your protocol: `architect/localization/editor-missing-translation.png`.

`piped-text/dynamic-attribute.png` is new, on the Piped Text page, with
descriptions in English, Spanish and French. `piped-text/missing-value-versions.png`,
which no page used, was removed.

The English descriptions of these images still describe them. Still
outstanding: `architect-guide/information-interface.png` and
`architect-guide/edit-item.png` (see "Information page as one text" above),
and the Spanish and French descriptions listed at the end of the next
section.

### Retaken on 15 December 2026

The editor has changed again since 2 December:

- A field is a framed block that always shows its attribute. Its settings and
  delete buttons are beside the attribute.
- A field's settings open in a popup beside the field. The popup shows the
  validation rules as a list of checkboxes, and the **Show validation hints**
  and **Show the question beside the answer** switches.
- The input control opens in its own **Input control** popup.
- The settings of an image block open in a smaller popup, and the settings
  button of a conditional section has moved.
- The button for conditional text has a new icon, and the **Attribute** button has an
  arrow.
- The **Data file columns** section of a roster stage shows a **Type** control
  beside an attribute whose type nothing else in the protocol depends on.
- The Attribute list shows a node's Label in its own group, above the
  attributes.

These captures were retaken on 15 December 2026 from Architect driving the
Sample Protocol and the "Interface Documentation" protocol. Each keeps its
size, framing and example content:

- Forms: `key-concepts/forms/form.png` and `field.png`.
- Building a protocol: `form-fields.png`, `input-control.png`,
  `validation.png`, `adding-roster.png` (which now shows the **Type** control
  for `first_language`), `ego-form.png` and `ego-form-fields.png`.
- Interface documentation: `ego-form/architect-ego-form.png`,
  `per-alter-form/architect-form.png`, `per-edge-form/architect-form.png` and
  `information/architect-items.png`.
- Piped Text: `insert-menu.png`, `value-in-question.png`, `pair-prompt.png`,
  `dynamic-attribute.png` and `logic-block.png`.
- Translating your protocol: `architect/localization/editor-missing-translation.png`.

The other captures in the 2 December list above, such as
`fields-inputs-prompts.png`, `roster-sort.png`, `roster-search.png`,
`dyad-skip.png`, both `side-panel.png` captures, `dyad-prompt.png` and
`catbin-prompt.png`, were compared with the current editor and still match
it. The English descriptions of `field.png` and
`insert-menu.png` were rewritten. Their Spanish and French descriptions still
describe the earlier captures: `forms.es.mdx`, `forms.fr.mdx`,
`piped-text.es.mdx` and `piped-text.fr.mdx`.

### Outstanding: settings in the block

The settings of a block no longer open in a popup. A block's settings button
and delete button are now in a tab beside the block, at the end of its first
line, and its settings open in the block itself, below its content. A field is
different. Its tab is on the top edge of the field and also shows its
attribute, which is no longer shown inside the field. Its settings open in a
popup from the settings button, and begin with the **Attribute** control. These
captures show the earlier popups or the earlier place of the buttons or of the
attribute, and need to be retaken:

- Forms: `key-concepts/forms/form.png` (with a field hovered) and `field.png`.
- Building a protocol: `form-fields.png`, `input-control.png`,
  `validation.png`, `ego-form.png` and `ego-form-fields.png`.
- Interface documentation: `ego-form/architect-ego-form.png`,
  `per-alter-form/architect-form.png` and `per-edge-form/architect-form.png`.

This capture needs to be compared with the current editor, and retaken if
it shows a block's buttons or settings:
`interface-documentation/information/architect-items.png`.

## Node labels, dynamic attributes and conditional text (schema 9)

Every node type has a Label, which is a translatable string. Dynamic
attributes have a type, and belong to a node type, an edge type, the ego or the
interview. The names **Conditional text** and **Conditional section** are new. The Attribute list shows the label of a node
first, and then its attributes, dynamic attributes and functions. These
captures were retaken on 25 December 2026 from Architect with the Sample
Protocol, and their English descriptions were rewritten where the content
changed. Each keeps its file name, but some have a new size.

| Image                                          | Page                                     | Status                            |
| ---------------------------------------------- | ---------------------------------------- | --------------------------------- |
| `/assets/img/piped-text/insert-menu.png`       | Piped Text                               | ✅ Recaptured on 25 December 2026 |
| `/assets/img/piped-text/value-in-question.png` | Piped Text, Building a protocol          | ✅ Recaptured on 25 December 2026 |
| `/assets/img/piped-text/pair-prompt.png`       | Piped Text, Building a protocol          | ✅ Recaptured on 25 December 2026 |
| `/assets/img/piped-text/dynamic-attribute.png` | Dynamic Attributes and Functions         | ✅ Recaptured on 25 December 2026 |
| `/assets/img/piped-text/logic-block.png`       | Piped Text (it is a conditional section) | ✅ Recaptured on 25 December 2026 |
| `/assets/img/architect/codebook-web.png`       | Codebook (with the Interview section)    | ✅ Recaptured on 25 December 2026 |

For `dynamic-attribute.png`, the ego was given the Text attributes `nickname`
and `name`. For `logic-block.png`, the conditional section was added to the
"Generating Nodes" stage. For `codebook-web.png`, the interview was given the
dynamic attribute `network_size`, and the sections other than Clinic and
Interview were closed.

Outstanding: the Spanish and French descriptions of these images still
describe the earlier captures. They are updated with the other translations of
these pages.

## Preview settings and language (December 2026)

Architect renamed the preview settings, added **Generate example entities** to
the stage editor's preview settings, and removed the **Preview language** menu
from the preview window.

| Image                                                     | Status                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `/assets/img/architect/preview-settings.png`              | Outstanding: shows the old setting names and not **Generate example entities** |
| `/assets/img/architect/localization/preview-language.png` | Outstanding: shows the **Preview language** menu above the preview             |

## Data file columns of a roster stage (December 2026)

The **Data file columns** table of a roster stage is now part of the **Roster
configuration** section, which was named **Roster source**. The table no longer shows **Matched by name** on its rows. The section
list of a roster stage no longer includes **Data file columns**.

Outstanding: `adding-roster.png`, and `name-generators/architect-search.png`,
whose section list names the old sections.

## Renamed sections, fields and validation rules (December 2026)

Architect renamed several sections, fields, buttons and validation rules of
the stage editors. A capture that shows any of the old names is outstanding:

| Where                            | Old name                                                                         | New name                                                                                                  |
| -------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Information stage                | **Content**, **Rich Text**                                                       | **Configure content**, **Create or edit content**                                                         |
| Stages with a form               | **Form**                                                                         | **Form Configuration**                                                                                    |
| Stages with prompts              | **Prompt collection**, **Prompts**                                               | **Prompts**, **Create or edit prompts for this stage**                                                    |
| Stages about one node type       | **Node setup**, **Node type**, **Create new node type**, **Edit this node type** | **Node configuration**, **Select a node type**, **Create new**, **Edit**                                  |
| Name Generators with side panels | **Panels**                                                                       | **Create or edit panels**                                                                                 |
| Name Generator for Roster Data   | **Additional display properties**, **Roster sorting**, **Roster search**         | **Card display properties**, **Sort behavior**, **Search behavior**                                       |
| Sociogram                        | **Layout** (the field)                                                           | **Select a layout attribute**                                                                             |
| Family Pedigree                  | **Words for family members**, **Additional person fields**                       | **Family member wording**, **Additional form fields**                                                     |
| Validation section               | **Required answer**, **Unique value**                                            | **Required**, **Must be unique**                                                                          |
| Validation section               | **Email address**, **Text pattern**                                              | **Must be a valid email address**, **Must match a regular expression**                                    |
| Validation section               | **Same as another attribute**, **Different from another attribute**              | **Must have the same value as another attribute**, **Must have a different value than another attribute** |

The descriptions of `editor-missing-translation.png` still name the **Rich
Text** field, because the image shows that name. Change them when the image is
recaptured.

## One-row toolbar with an Insert menu (December 2026)

The toolbar of Architect's rich text editor is now one row. **Attribute**,
**Form field**, **Conditional text**, **Conditional section**, images, audio,
video, the horizontal line and emoji are in an **Insert** menu. Undo and redo
are at the end of the row. A field of one line has its buttons at the end of the line, and has no toolbar above it.

Outstanding: every Architect capture that shows a rich text editor. These
include:

- Forms: `key-concepts/forms/form.png` and `field.png`.
- Building a protocol: `form-fields.png`, `input-control.png`,
  `validation.png`, `ego-form.png`, `ego-form-fields.png`,
  `fields-inputs-prompts.png`, `dyad-prompt.png` and `catbin-prompt.png`.
- Interface documentation: `ego-form/architect-ego-form.png`,
  `per-alter-form/architect-form.png`, `per-edge-form/architect-form.png`,
  `information/architect-items.png` and both `side-panel.png` captures.
- Translating your protocol:
  `architect/localization/editor-missing-translation.png` and
  `architect/localization/editor-language-menu.png`.

## One table on the Codebook page (December 2026)

The Codebook page of Architect is now one table with a list of its sections
beside it. An attribute is edited in its own row, dynamic attributes are rows
of the table, and network files are no longer on the page.

`architect/codebook-web.png` (Codebook) was retaken on 25 December 2026.
Outstanding: every other Architect capture that shows the Codebook page.

## Rule matching in the list of rules (December 2026)

In skip logic and in filters, a sentence above the rules now contains the choice
between **all** and **any**, and the **Rule Matching** heading is gone. The rules
are numbered lines of text beside a line, which is solid for **all** and dotted
for **any**.

`key-concepts/network-filtering/filtering-panel.png` and
`key-concepts/skip-logic/must-match.png` were retaken on 26 December 2026 from
the "Relationship Type" stage of the Sample Protocol, with a second rule about
`provides_advice` and with **any** chosen. Both have a new size.

`key-concepts/network-filtering/example.png` and
`key-concepts/skip-logic/example.png` were retaken on the same day from a small
protocol made for these pictures, because the Sample Protocol does not contain
the attributes that the two extended examples describe. Its Person node type
has the attributes `HIV_pos` and `relationship`, and it has the edge type
`sex`. Both pictures have a new size, and the skip logic picture now shows only
the **Skip logic** section.

Outstanding: every other Architect capture that shows two or more rules.

## Contextual attributes (December 2026)

Values that Network Canvas supplies, such as **Node number** and **Today’s
date**, are now contextual attributes. Their pills have a small frame around a
dot at the end, and the **Sort by** control of a sort rule lists them under
**All node types**.

No image in the English pages shows one of these values.
`piped-text/insert-menu.png` ends above the contextual attributes of the first
node, so it still matches.

Outstanding: `architect-guide/roster-sort.png` (Building a Protocol). Its sort
rule has a control named **Attribute** instead of **Sort by**, and the attribute
is not shown as a pill. The section list also has the old names of sections.
