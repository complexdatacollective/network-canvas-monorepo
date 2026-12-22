# Architect

Architect is the protocol designer application for Network Canvas. It provides a visual interface for researchers to create and edit interview protocols used in Network Canvas data collection applications.

## Overview

Architect allows researchers to design structured network research interviews by:

- Defining **node types** (people, places, organizations, etc.) and **edge types** (relationships between nodes)
- Creating **variables** with validation rules for data collection
- Building **interview stages** including name generators, sociograms, forms, and more
- Managing **assets** like images, audio, video, and external data sources
- Validating protocols against the Network Canvas schema

## Getting Started

### Prerequisites

- Node.js >= 20.0.0
- pnpm >= 10.0.0

### Development

From the monorepo root:

```bash
# Install dependencies
pnpm install

# Start the development server
pnpm --filter @codaco/architect dev
```

The app will be available at `http://localhost:5173`.

### Editing wording in the running app

The development server includes a wording editor. Press Alt+Shift+W to turn it
on, and point at any string to see the file that defines it. Click the string to
edit it. Saving writes the new wording to the source file and updates the page.
Press Esc to turn the editor off.

After editing, run `i18n:extract` in each package that you changed, so that its
`en.json` matches. The editor does not cover the stage walkthroughs, which have
an editor of their own (`pnpm --filter @codaco/architect walkthrough-editor`).
The code is in `scripts/wording-editor`, and no build contains it.

### Environment Variables

Copy `.env.example` to `.env` and configure:

- `VITE_DISABLE_ANALYTICS` - Set to `true` to disable analytics explicitly in a
  non-development build. Vite development mode always disables analytics.

Protocols are previewed in a local browser tab using the bundled `@codaco/interview` runtime; no remote service is required.

### App updates

Architect is an offline-first PWA. On a fresh navigation it checks for and
activates a waiting service worker before React renders, leaving the static
loading spinner visible while that completes; activation does not navigate or
reload the page. Each built artifact uses its own precache. Activation advances
the controller of other already-controlled tabs without replacing their loaded
documents, and the new worker serves their old content-hashed lazy assets from
the retained build cache, including between same-version developer deployments
and while offline. If an update becomes available after the app has rendered,
the version indicator offers its release notes and an
**Install and reload** action.
The app never reloads for an update until the user chooses that action. After
the new version starts, the indicator shows the recently updated state and
links to what changed.

### Building

```bash
# Build for production
pnpm --filter @codaco/architect build

# Preview production build
pnpm --filter @codaco/architect preview
```

### Testing

```bash
# Run tests
pnpm --filter @codaco/architect test

# Type check
pnpm --filter @codaco/architect typecheck

# Run the complete Playwright suite in its pinned Docker image
pnpm --filter @codaco/architect test:e2e
```

The `codebook` and printable-summary PNGs are amd64 Linux baselines. For an
intentional pixel change, use the `regenerating-e2e-visual-snapshots` skill and
the manual `Regenerate E2E Visual Snapshots` GitHub Actions workflow. It runs
only the two `@visual` capture cases and uploads the generated artifact; normal
tests and quality checks remain separate. The local Docker fallback is
`pnpm --filter @codaco/architect test:e2e:update-snapshots`.

Repository CI runs all three E2E suites only for the generated library release
branch, the independent Architect, Interviewer, Documentation, and Website
release branches, and release-triggering merge groups. The required `quality` check
conditionally requires their results; ordinary PRs skip them. Release automation
explicitly dispatches CI for generated branches, so no manual trigger is needed.

If Architect E2E reports a visual-snapshot failure on a release PR, CI runs only
the two capture cases. A successful generation with changed baselines opens or
updates the shared PNG-only snapshot PR against `main`. Review the images before
merging it; the merge refreshes all generated release branches and reruns their
E2E gates. Functional failures do not start regeneration.

## Tech Stack

- **Vite** - Build tool and dev server
- **React** - UI framework
- **Redux** + **Redux Form** - State management
- **Tailwind CSS** - Styling (shared theme via `@codaco/tailwind-config`)
- **Wouter** - Client-side routing
- **Zod** - Schema validation (via `@codaco/protocol-validation`)
- **PostHog** - Analytics
- **Vitest** - Testing framework

## Project Structure

```
src/
├── components/       # React components
│   ├── AssetBrowser/ # Asset management UI
│   ├── Codebook/     # Variable and entity type editors
│   ├── Form/         # Form fields and input components
│   ├── StageEditor/  # Interview stage configuration
│   ├── Timeline/     # Protocol stage timeline
│   └── ViewManager/  # Main app views and routing
├── ducks/            # Redux slices (reducers, actions, selectors)
├── hooks/            # Custom React hooks
├── lib/              # Legacy UI components and utilities
├── selectors/        # Redux selectors
├── styles/           # Entry stylesheet and app theme layer
├── types/            # TypeScript type definitions
└── utils/            # Utility functions
```

## Key Concepts

### Protocols

A protocol defines the complete structure of a Network Canvas interview, including:

- **Codebook** - Definitions for node types, edge types, ego, and their variables
- **Stages** - Ordered list of interview steps
- **Assets** - Media files and external data referenced by the protocol

### Stage Types

Architect supports configuring various interview stage types:

- **Name Generators** - Create nodes through panels, forms, or quick add
- **Sociogram** - Visual network mapping interface
- **Ordinal/Categorical Bin** - Sort nodes into categories
- **Narrative** - Freeform data collection with positioned nodes
- **Dyad Census / Tie Strength Census** - Systematic edge elicitation
- **Ego Form** - Collect data about the participant
- **Information** - Display informational content

### Validation

Protocols are validated using `@codaco/protocol-validation` which provides:

- Schema validation with Zod
- Cross-reference validation (e.g., variables referenced in stages exist in codebook)
- Migration support between protocol versions

## Workspace Dependencies

This app depends on other packages in the monorepo:

- `@codaco/protocol-validation` - Protocol schema validation and migration
- `@codaco/shared-consts` - Shared constants and type definitions
- `@codaco/protocols` - Canonical bundled protocol sources for templates, Sample, Development, and fixtures
