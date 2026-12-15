# @codaco/interface-images

Generated screenshots of every Network Canvas interview interface, shipped
with a React component for responsive display. Internal and unversioned —
not published. Consumed by `architect` (stage thumbnails) and the
`documentation` site (the hero image on each interface-documentation page).

## Consuming

```tsx
import InterfacePicture from '@codaco/interface-images/InterfacePicture';

<InterfacePicture
  type="Sociogram"
  ratio="4:3"
  sizes="(min-width: 64rem) 50vw, 100vw"
  alt="The Sociogram interface"
/>;
```

`InterfacePicture` renders a `<picture>` element with a WebP `srcset` of
width variants for the chosen aspect ratio (`1:1`, `4:3`, `16:9`), and an
`<img>` fallback carrying explicit `width`/`height` so space is reserved
before the image loads (no layout shift). Pass `artDirection` to serve
different ratios at different breakpoints. The raw manifest (per-interface
URLs and dimensions) is available from `@codaco/interface-images/manifest`.

The package ships untranspiled TSX. Vite apps consume it directly; Next.js
apps must add it to `transpilePackages`. Asset URLs use
`new URL(..., import.meta.url)` so both bundlers resolve them to strings.

## How images are generated

Each interface has a hand-tuned capture story in `@codaco/interview`
(`src/interfaces/<Name>/<Name>.capture.stories.tsx`, tagged `capture`, with
a `parameters.capture` block). The `generate` task builds the interview
storybook, screenshots each story with Playwright at one live viewport per
aspect ratio (so each ratio is a true responsive re-layout, not a crop),
then derives WebP width variants with sharp into `src/generated/assets/`.

Both `src/generated/assets/` (the WebP variants) and `src/generated/manifest.ts`
(a small file mapping each interface and ratio to its variant URLs and
dimensions) are **committed**. Consumers (`@codaco/architect`,
`@codaco/documentation`) build directly against the committed assets, and no
CI build regenerates them. `manifest.ts` only changes when interfaces are
added/removed or the ratio config changes.

To change how an interface is pictured, edit its capture story. To add an
interface, add a capture story; to remove one, delete the story. Then
regenerate the images and commit the result (see below).

## When images regenerate

Generation is **manual only**. Capturing each interface requires building the
interview storybook and screenshotting it with Playwright and Chromium, which is
too slow and unreliable to run on every CI build. The committed assets are the
source of truth, and they are refreshed deliberately rather than automatically.
You can regenerate them on your own computer or in GitHub Actions (see below).

Between regenerations the committed images can lag the code. `@codaco/interview`'s
Chromatic build snapshots the `capture` stories, so a rendering change shows up
there as a visual diff. Treat that diff as the signal that the images need to be
regenerated, then regenerate them and commit the updated `assets/` and
`manifest.ts`.

## Regenerating

### In GitHub Actions

The **Regenerate Interface Images** workflow
(`.github/workflows/regenerate-interface-images.yml`) runs the same command on
a GitHub runner. It sets `STORYBOOK_MAPBOX_TOKEN` to the sandbox testing token
(`TESTING_MAPBOX_TOKEN` in `@codaco/shared-consts`), so the Geospatial images
include map tiles. The token is restricted to a few domains, including
`localhost`, which is where the capture serves the storybook. The run stops
before it captures anything if Mapbox does not accept the token.

Start the workflow in one of two ways:

- Dispatch it from the Actions tab, choosing the branch to capture.
- Push the commit to a branch whose name starts with `interface-images/`, for
  example `git push origin HEAD:refs/heads/interface-images/<name>`. This also
  works before the workflow file reaches `main`. Delete the branch after the
  run.

The run uploads an artifact named `interface-images`, which contains
`packages/interface-images/src/generated/` at its repository path. Download it,
copy the files that you intend to change into your checkout, and commit them.

### On your own computer

```sh
pnpm generate:interface-images   # from the repo root; builds storybook + captures
```

This runs on the host, without Docker. It needs a Chromium browser
(`pnpm exec playwright install chromium`). The Geospatial map also needs
`STORYBOOK_MAPBOX_TOKEN` to be set, because the token is included in the
storybook when it is built. Without the token, the Geospatial capture shows no
map tiles. You can use the same sandbox testing token as the CI run. From the
repository root, run:

```sh
STORYBOOK_MAPBOX_TOKEN="$(node --input-type=module -e \
  "import { TESTING_MAPBOX_TOKEN } from './packages/shared-consts/src/mapbox.ts'; process.stdout.write(TESTING_MAPBOX_TOKEN)")" \
  pnpm generate:interface-images
```

Commit the regenerated `src/generated/assets/` and
`src/generated/manifest.ts` together.
