# Adding a drawing

Read this file when you have an image, a focal point and a list of levels.

## Contents

- [Adding a drawing to a card](#adding-a-drawing-to-a-card)
- [Looking at a drawing](#looking-at-a-drawing)
- [A complete example](#a-complete-example)
- [Drawing for a page or a large card](#drawing-for-a-page-or-a-large-card)
- [Using the style outside the cards](#using-the-style-outside-the-cards)

## Adding a drawing to a card

1. Write the sentence about the structure, the image and the focal point.
2. List the levels from back to front with `z`, `lift` and a colour for each.
3. Cut the paths with the script in [`cutting-paths.md`](cutting-paths.md).
4. Create `artwork/<Name>.tsx` from the components in `paper.tsx`: `PaperLevel`,
   `Enter`, `Sheet` and `Disc`, and `PieceShadow`, `CastShadow`, `Clip` and
   `Clipped` when you need them. Put a comment above each level that says what it
   is.
5. Add the block `&[data-template='<id>']` to `paper-card` in `cut-paper.css`,
   **before** the block `&[data-dimmed]`. Both have the same specificity, so a
   block after it would keep its colours on a dimmed card. Set
   `--shadow-strength` for a purple or ink ground. If you need a variable that
   does not exist, add it everywhere that `--cut-f` is in that file.
6. Add `Artwork` and its placement to `templateDetails.ts`:
   - `max` is the largest part of the card's height that the drawing takes, 66 to 88.
   - `outline` says where no text may lie. It is a list of steps from the right-hand
     edge to the left, each with a width and a height as parts of 600 and 510. The
     step `[0.36, 0.74]` means that the pieces in the last 36% of the width reach up
     to 74% of the height. For a step, the width is (600 − the `x` of its leftmost
     piece) ÷ 600, and the height is (510 − the `y` of its highest piece) ÷ 510. One
     to four steps are enough. Leave out hills in a quiet colour. `artworkFit.ts`
     measures the lines of the text, and draws the picture as large as possible while
     each step stays below a line or beside it. It also chooses the width of the
     summary. A drawing whose high pieces are all close to the right-hand edge
     therefore becomes the largest.
   - `beside` is the part of the drawing's width that has to stay beside the question
     when the card is open, 0.72 to 0.93: (600 − the `x` of the leftmost piece that
     must not lie under the question) ÷ 600.
   - `mirrors` is explained under "Movement and direction" in SKILL.md.
7. Render it and go through the checklist in SKILL.md.

## Looking at a drawing

For a first draft, put the paths in a plain SVG, as in
[Using the style outside the cards](#using-the-style-outside-the-cards), and take a
screenshot of that file. This is faster than the application, and it shows whether
the shapes work.

Then look at the real card. Start `pnpm --filter @codaco/architect dev --port 5310
--strictPort`, or use the server that is already running for this worktree. Port
4301 belongs to the end-to-end tests. Save this script in your scratch directory,
and run it from the root of the repository, with the id of the template and a path
for the images.

```js
import { createRequire } from 'node:module';

const { chromium } = createRequire(`${process.cwd()}/apps/architect/`)(
  'playwright',
);
const [id, out] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto('http://localhost:5310/');
await page.getByRole('button', { name: /^Create a new protocol/ }).click();
await page.getByRole('button', { name: /^Use a template/ }).click();
// Only a card in the list. The page before has three of the drawings too.
const card = page.locator(`li[data-template="${id}"]`);
await card.waitFor();
await page.waitForTimeout(2000); // the entrances
await page.screenshot({ path: `${out}-wall.png` });

const set = (values) =>
  card.evaluate((element, entries) => {
    for (const [name, value] of entries) element.style.setProperty(name, value);
  }, Object.entries(values));

for (const [name, side] of [
  ['rest', 0],
  ['near', 1],
  ['far', -1],
]) {
  await set({ '--px': 14 * side, '--py': 12 * side, '--up': Math.abs(side) });
  await card.screenshot({ path: `${out}-${name}.png` });
}
await set({ '--px': 0, '--py': 0, '--up': 0, 'filter': 'grayscale(1)' });
await card.screenshot({ path: `${out}-grey.png` });
await set({ filter: 'none' });
await card.evaluate((element) => element.setAttribute('data-dimmed', ''));
await page.waitForTimeout(500);
await card.screenshot({ path: `${out}-dimmed.png` });
await browser.close();
```

Run it again with a viewport of 1920 by 1080. For Arabic, choose the language in the
navigation bar and follow the same two buttons by their position, because their
names are then translated.

## A complete example

This is a complete drawing for the subject "who eats together, and who prepares
the food". Its structure is "several people around one thing that one of them
made".

```tsx
import { Disc, Enter, PaperLevel, Sheet } from './paper';

/** People around a table with one dish, which one of them has made. */
const SharedMealNetworks = () => (
  <>
    {/* the ground */}
    <PaperLevel z={-0.35} lift={0}>
      <Enter from="horizon">
        <Sheet
          d="M-2600 410C-2450 415 -2000 442 -1700 440C-1400 438 -1033 402 -800 400C-567 398 -443 431 -300 430C-157 429 -32 393 60 392C152 391 183 426 250 424C317 422 395 382 460 380C525 378 557 409 640 410C723 411 907 388 960 384L960 800L-2600 800Z"
          className="fill-(--cut-d)"
        />
      </Enter>
    </PaperLevel>
    {/* the people, partly under the table */}
    <PaperLevel z={0.12} lift={1}>
      <Enter from="below" delay={0.12}>
        <Disc x={222} y={418} r={44} className="fill-(--cut-b)" casts />
        <Disc x={304} y={318} r={36} className="fill-(--cut-b)" casts />
        <Disc x={424} y={290} r={50} className="fill-(--cut-c)" casts />
        <Disc x={552} y={336} r={40} className="fill-(--cut-b)" casts />
      </Enter>
    </PaperLevel>
    {/* the table */}
    <PaperLevel z={0.3} lift={2}>
      <Enter from="right">
        <Sheet
          d="M615 428C615 453 603 488 578 511C554 534 504 557 468 565C431 574 393 572 359 563C325 555 287 535 264 516C241 497 223 471 222 447C220 423 232 394 255 371C278 349 325 322 361 313C398 304 440 311 475 319C511 326 551 339 574 357C598 375 614 402 615 428Z"
          className="fill-(--cut-a)"
          casts
        />
      </Enter>
    </PaperLevel>
    {/* the dish, with slits where it is cut */}
    <PaperLevel z={0.5} lift={3}>
      <Enter from="below" delay={0.2}>
        <Sheet
          d="M516 433C516 445 507 460 497 470C486 480 470 491 454 495C437 499 418 499 399 495C380 491 353 480 341 471C328 461 324 452 325 438C326 424 337 401 347 389C356 378 365 373 383 371C402 368 438 367 457 372C476 377 489 388 499 398C509 409 517 421 516 433ZM406 418C400 414 373 400 366 396L362 404C369 408 395 422 402 426ZM426 415C428 409 433 387 435 381L426 379C424 385 419 407 417 413ZM442 428C449 426 480 415 488 412L485 404C477 407 446 417 439 420ZM433 448C440 452 465 469 472 474L477 466C470 462 445 444 439 440ZM400 438C393 441 365 453 358 456L362 464C369 461 397 449 404 446Z"
          className="fill-(--cut-e)"
          casts
        />
      </Enter>
    </PaperLevel>
  </>
);

export default SharedMealNetworks;
```

```css
&[data-template='shared-meal-networks'] {
  --cut-ground: var(--cut-lavender-2);
  --cut-text: var(--cut-ink);
  --cut-a: var(--cut-slate);
  --cut-b: var(--fresco-purple);
  --cut-c: oklch(var(--neon-coral));
  --cut-d: var(--cut-lavender-3);
  --cut-e: oklch(var(--mustard));
}
```

Its placement is
`{ max: 80, outline: [[0.38, 0.53], [0.56, 0.45], [0.71, 0.27]], beside: 0.72, mirrors: true }`.

## Drawing for a page or a large card

The utility `paper-scene` in `cut-paper.css` gives an element the variables that a
template card has: the colours, `--art-height` and `--shadow-strength`. Its default
colours are those of the compasses. Set other ones on the element itself, as the
card "Start from scratch" does. Put the drawing in an element with `paper-art`
inside it. `Cover.tsx` is the example for a page and `Choice.tsx` the one for a
large card. If the drawing should move with the cursor, as it does on a large card,
pass the outer element to `useCardParallax`. The third argument of the hook is the
slide at `z` = 1, which is 26 pixels on a large card. Neither example uses
`templateDetails.ts` or `artworkFit.ts`, so check yourself that the drawing stays
clear of the text in wide, low and portrait windows, and in Arabic.

## Using the style outside the cards

`PaperLevel` needs the variables and the hook of a card or of `paper-scene`. For an
empty state, a web page or an image, draw a plain SVG instead. Define each piece
once, and use it twice: as its shadow and as itself.

```html
<svg viewBox="0 0 600 510" aria-hidden="true">
  <defs>
    <path id="meal-table" d="…" />
    <path id="meal-dish" fill-rule="evenodd" d="…" />
  </defs>
  <!-- a level with lift 2 -->
  <g opacity="0.26" style="fill: var(--paper-shade)" transform="translate(2.3 4.1)">
    <use href="#meal-table" />
  </g>
  <use href="#meal-table" style="fill: oklch(var(--slate-blue))" />
  <!-- a level with lift 3 -->
  <g opacity="0.26" style="fill: var(--paper-shade)" transform="translate(2.95 5.15)">
    <use href="#meal-dish" />
  </g>
  <use href="#meal-dish" style="fill: oklch(var(--mustard))" />
</svg>
```

- Give the group the opacity, and not each piece, so that shadows of one level
  that overlap do not become darker.
- `--paper-shade` is defined in Architect only: 45% `oklch(var(--cyber-grape))` in
  `oklch(var(--rich-black))`. `--fresco-purple` is also Architect's own. The other
  colours are in the shared theme (`tooling/tailwind/shared/colors.css`).
- An SVG file in an `<img>` element cannot read the variables of the page. Put the
  SVG in the page, or export a PNG from a rendered page.
- An empty state needs two to four levels, one focal point and no hills. It can
  stand in the centre. A wide picture for a page can use the full width, and the
  corner for the text stays empty.
- The parallax and the entrances are optional. Leave them out unless somebody asks
  for them.
