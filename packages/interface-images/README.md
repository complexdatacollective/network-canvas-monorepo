# @codaco/interface-images

A drawing of every interview interface, as a React component. Each drawing is
an SVG that is written by hand, and it can use the colours and the background
of a particular stage. The package is private: it is versioned with the other
packages, but it is not published to npm.

It is used by:

- Architect, on the map of the stages, in the stage editor, in the list of new
  stage types and in the printable summary
- `@codaco/interview`, in the stages menu
- the documentation site, on the page of each interface
- networkcanvas.com, on the page about the summer update

## Showing an illustration

```tsx
import InterfaceIllustration from '@codaco/interface-images/InterfaceIllustration';

<InterfaceIllustration
  type="Sociogram"
  label="The Sociogram interface"
  className="w-full rounded"
/>;
```

| Prop         | Purpose                                                                                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`       | The stage type to show.                                                                                                                                   |
| `label`      | The accessible name of the picture. Leave it out where the picture is decorative, and the picture is then hidden from assistive technology.               |
| `colors`     | The colours to use, as references such as `node-color-seq-3`. Each one that is left out has a default.                                                    |
| `background` | What the canvas of a Sociogram, Narrative or Network Composer is drawn on: `'circles'` (the default), `'blank'` or `{ imageUrl }`. Other types ignore it. |
| `className`  | Classes for the `<svg>` element.                                                                                                                          |

The picture is four units wide for every three units high. Set its width, and
its height follows.

The colours come from the interview theme, which the component applies to the
drawing itself with `data-theme-interview`. The page must load the theme
stylesheets of `@codaco/tailwind-config`.

TypeScript refuses a `type` that is not a stage type of the current schema. For
a type that is read from a document, check it first with
`isIllustratedInterface`, which is exported from the same module, and show no
picture if there is no illustration.

The package contains untranspiled TypeScript. Vite apps use it directly. A
Next.js app must list it in `transpilePackages`.

## Showing a stage as it is configured

`getIllustrationSettings` finds the colours and the background of a stage:

```tsx
import { getIllustrationSettings } from '@codaco/interface-images/illustrationSettings';
import InterfaceIllustration from '@codaco/interface-images/InterfaceIllustration';

const { colors, background } = getIllustrationSettings(stage, {
  codebook,
  stages,
});

<InterfaceIllustration
  type={stage.type}
  colors={colors}
  background={
    typeof background === 'object'
      ? { imageUrl: urlOf(background.assetId) }
      : background
  }
/>;
```

- `colors` contains the colours of the node and edge types that the stage uses,
  and those of an Ordinal Bin's scale, a Narrative Pedigree's first condition
  and a Geospatial stage's areas.
- `background` is `'circles'`, `'blank'` or `{ assetId }`. The app that shows
  the picture finds the address of the asset. In the example above, `urlOf`
  stands for the function that does so.
- `stages` is every stage of the protocol, because a Narrative Pedigree takes
  its types from its source stage.

The stage may be one that is still being edited. Anything that is missing or
not valid is left out, and the illustration then uses its default.

## Drawing an illustration for a new interface

1. Create `src/illustrations/<Name>.tsx`, which exports a component named after
   the stage type. Build it from the shapes in `src/illustrations/kit.tsx`, such
   as `Node`, `Edge`, `Prompt`, `Panel` and `Control`.
2. Add the component to `ILLUSTRATIONS` in `src/InterfaceIllustration.tsx`.
   TypeScript refuses to compile while a stage type has no illustration.
3. If the stage names its node or edge types in a new place, or has another
   colour that the drawing shows, read it in `src/illustrationSettings.ts`.
4. Add the stage type to `src/__tests__/illustrationSettings.test.ts`, which
   also refuses to compile without it.

Follow these rules:

- Draw on a canvas of 400 × 300 units. The visible area, `FRAME`, adds a margin
  around the canvas so that rounded corners never cut into the drawing. Only a
  backdrop that covers the whole picture, such as a map, is drawn in the margin.
- The picture is often about 160 pixels wide. Make every shape at least 8 units
  across and every line at least 3 units thick, or they disappear.
- Use the theme colours in `color`, or `edgeFill`, `ordinalFill`,
  `conditionFill` and `areaFill`. For a node, set the `slot` property of `Node`.
  Never write a colour value.
- Give each node and edge a colour slot, from 0 to 7. The colours of the stage
  repeat over the slots, so use low slots first: a stage with two node types
  shows both of them only if the drawing uses slots 0 and 1.
- Never use an `id`, and therefore no gradients, masks, clip paths or markers.
  The same drawing appears many times on one page, and every reference to an id
  would find the first copy.
- Draw no words. Use `Bar` for a line of writing, so that nothing needs to be
  translated.
- If the interface has a canvas, draw `CanvasBackground` first and pass the
  `background` prop to it.
