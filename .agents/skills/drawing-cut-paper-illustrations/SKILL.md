---
name: drawing-cut-paper-illustrations
description: 'Use when drawing, designing, changing or reviewing an illustration or artwork in the Network Canvas cut-paper style, which is the style of the pictures on the Architect start screen (the compasses on its first page and the nine template cards): flat sheets of coloured paper in levels, with hard-edged shadows. Covers how to turn a subject into a picture, the drawing space, hand-cut shapes, levels, shadows, colours, movement, direction, the components in paper.tsx, and still versions for an empty state, a web page or an image file. Keywords: illustration, artwork, drawing, draw, cut paper, cut-paper, paper cutout, papercut, collage, template card, new template artwork, card art, start screen, compasses, graph paper, full-page picture, PaperLevel, Sheet, Disc, cut-paper.css, parallax, SVG illustration, empty state illustration, hero image, picture, visual metaphor.'
---

# Drawing cut-paper illustrations

![The nine drawings on the template cards](images/nine-drawings.png)

Look at this image before you draw. The maintainer chose these nine drawings as
the model for future illustrations. They are on the cards of the page "Choose a
template" of Architect's start screen. Three of them also lie on the card "Use a
template" of the page before it.

The start screen has three more pictures in the same style, in
`apps/architect/src/components/Home/cover/`: the compasses on graph paper, which
fill the first page (`Compasses.tsx`), the sheet with a pencil on the card "Start from scratch"
(`BlankSheet.tsx`), and the folder on the card "Choose a file" (`FileFolder.tsx`). Sections 1 to 7 describe a drawing on a
template card. Section 8 explains what is different in a large picture.

Each picture looks like a few sheets of coloured paper that somebody has cut
with scissors and laid on top of each other. The colours are flat. The edges
are clean but slightly uneven. A hard shadow shows that one sheet lies above
another. A picture has one idea, a few large shapes and one place where the eye
goes first. People are discs. There are no outlines, textures or small details,
so the picture stays readable when it is very small.

## References

- [`references/the-nine-drawings.md`](references/the-nine-drawings.md) explains
  the image, focal point and levels of each existing drawing. Read it before you
  choose an image.
- [`references/cutting-paths.md`](references/cutting-paths.md) contains a script
  that cuts the shapes. Read it before you write a path.
- [`references/adding-a-drawing.md`](references/adding-a-drawing.md) has the steps
  and a complete example, for a card, a page and other places. Read it before you
  write a component.
- The source is `apps/architect/src/components/Home/templates/artwork/` (the
  drawings, and the components in `paper.tsx`), `cover/` beside `templates/`, and
  `apps/architect/src/styles/cut-paper.css` (colours, shadows and entrances). If
  this document and the source disagree, the source is right.

## 1. Find the image

1. Read what the subject is about. For a template, read its summary and
   description in `templateMessages.ts`.
2. Write one sentence about the **structure** of the network, without the topic:
   "one person is missing from a crowd", "two groups share a person", "one tie
   harms and another supports".
3. List five ordinary things that have the same structure. Prefer things with a
   strong outline: a flower, a path, a branch, a lamp, a bridge, a table.
4. Remove every image that a neighbouring drawing uses, every image that needs a
   word to explain it, and every image that shows a person, a face or a hand.
5. Choose the one in which the important person, tie or gap has a natural place.
   That place is the focal point.

Show what the network does, and not the equipment of the topic. A sensitive
subject needs an image with hope or calm in it: the drawing about violence by a
partner shows a path and an open door, and no harm.

Then test the outline. Fill every shape with one colour, look at it without its
title, and name what you see. A round white table with a round yellow dish looks
like a fried egg, and a pale wedge of light with dark discs on it looks like a
slice of pizza. If the wrong reading comes first, change a shape or a colour, or
let the piece run off the edge so that its whole outline is not seen.

## 2. Compose it

The drawing space is 600 units wide and 510 high (`viewBox="0 0 600 510"`).
`x` grows to the right and `y` grows downwards.

- **The drawing stands in the lower right corner of the card.** The card is
  usually wider than the drawing, so there is empty ground on the left. The card
  is a rectangle with round corners of 20 pixels, which cut off the drawing. Only
  the pieces of the drawing look cut by hand, not the card.
- **The text is in the upper left.** Keep the area with `x` below 440 and `y`
  below 250 empty: on a narrow card the text is as wide as that. High pieces
  belong at the right-hand edge.
- **The subject fills between a third and two thirds of the space.** Leave the
  rest empty. The empty ground is part of the picture.
- **Pieces run off the right and lower edges.** End them about 100 units
  or more outside, at `x` = 700 to 1000 and `y` = 610 to 800, so that their end
  is not seen when the levels move. A round piece can be cut by the edge.
- **Hills run from `x` = -2600**, because a wide card shows much more ground on
  the left than the drawing space does. Any other piece that crosses `x` = 0
  shows its end in a wide card. Give it a good end.

Use 4 to 8 levels. Use one focal point, one or two secondary shapes, and ground.

| Sizes in use                           | Units                                    |
| -------------------------------------- | ---------------------------------------- |
| Disc for the important person          | radius 31 to 56                          |
| Disc for another person                | radius 23 to 50                          |
| Disc for a place on a map              | radius 16 inside a dark rim of radius 23 |
| Strip for a tie                        | 13 wide                                  |
| Slit                                   | about 10 wide and 60 long                |
| Dot (only as a hidden name on a label) | radius 6.6                               |

Leave out anything smaller. In a window of 1280 by 720 pixels, a card is about
373 by 135 pixels, and its drawing is 90 to 120 pixels high.

## 3. Cut the shapes

- A person or a place is a `Disc`, a perfect circle. Everything else is a
  `Sheet` with an uneven outline.
- Use few nodes, with smooth curves between them. Ten nodes are enough for a
  petal, a table or a ring.
- Place the nodes unevenly. Opposite sides are not parallel, two similar pieces
  never have the same outline, and a "straight" side bows by 1 to 4 units.
- Corners are sharp when scissors would make them sharp: a roof, a label, the end
  of a strip. Do not round them.
- Make holes and slits real holes, through which the lower levels and their
  shadows can be seen.
- A tie is a filled strip. Its ends lie under the discs that it joins.
- Where two pieces of one colour meet, such as two parts of a desk lamp, hide the
  joint under another piece. Otherwise a short shadow shows across it.

## 4. Arrange the levels

![The six levels of one drawing, added one after another](images/six-levels.png)

A `PaperLevel` is one height above the ground. The later level covers the
earlier one: `z` does not change the order.

- `z` says how far the level moves with the cursor, from -0.35 to 1. A level
  with a negative `z` moves the other way and looks far away.
- `lift` sets the length of the shadow. Start at 0 and add 1 for each level.

| Level                                       | `z`         | `lift` |
| ------------------------------------------- | ----------- | ------ |
| Hills or ground at the back                 | -0.35       | 0      |
| Second row of hills                         | -0.1        | 1      |
| Large sheets, and things that people are on | 0 to 0.35   | 1 to 3 |
| Ties, and secondary shapes                  | 0.3 to 0.5  | 2 to 5 |
| People                                      | 0.25 to 0.6 | 2 to 6 |
| The focal point, or the nearest piece       | 0.55 to 1   | 3 to 6 |

At `z` = 1 a level slides up to 14 pixels to each side and 12 up or down. On the
smallest cards that is about 80 units, so:

- Pieces that must stay together, such as a hole and the discs around it, need
  `z` values within about 0.15 of each other, or the same level.
- Where two levels touch, let them overlap by about 100 units multiplied by the
  difference between their `z` values: 20 units for 0.3 and 0.5. This leaves a
  small margin.
- A piece that is woven over and under another one is drawn twice, in two levels
  with the same `z` (see `BehaviouralInfluenceNetworks.tsx`).

## 5. Shadows

The light comes from the upper left, so shadows fall to the right and down. A
shadow is a copy of the piece in one flat, nearly black violet
(`--paper-shade`). It has a hard edge and is never blurred.

- **`casts`** draws the shadow on the levels below. At rest it lies
  1 + 0.65 × `lift` pixels to the right and 2 + 1.05 × `lift` pixels down. These
  are pixels and not units, so the paper looks equally thick at every size.
- **`drops`** draws a shadow on the piece's own level, 4 units to the right and
  6.5 down. Use it for pieces of one level that overlap, such as petals.
- `--shadow-strength` is the opacity of the cast shadows: 0.26 on light and slate
  grounds, 0.42 on purple and 0.45 on ink, where a weaker shadow is not seen.
- The furthest hills, light, and marks that belong to another piece, such as the
  dot in the centre of a disc, have no shadow. Every other piece has one.
- In a mirrored drawing the `casts` shadows still fall to the right, but the
  `drops` shadows are mirrored with the pieces. Use `drops` only where you need it.

## 6. Colour

Each card has a block of variables in `cut-paper.css`. The drawing uses only
these, as `fill-(--cut-a)`, and never a colour of its own. That is also what
makes the dimmed version work.

| Variable                     | Usual role                                                              | Grey when dimmed |
| ---------------------------- | ----------------------------------------------------------------------- | ---------------- |
| `--cut-ground`, `--cut-text` | The card and its text                                                   | 9%, 80%          |
| `--cut-d`                    | Hills at the back. Very close to the ground: a contrast of 1.03 to 1.35 | 14%              |
| `--cut-deep`, `--cut-near`   | A nearer row of hills, slightly further from the ground                 | 19%              |
| `--cut-a`                    | The main paper of the large shapes                                      | 28%              |
| `--cut-b`                    | The second paper                                                        | 40%              |
| `--cut-c`                    | The accent of the focal point                                           | 55%              |
| `--cut-e`                    | White paper: labels, a path, other people                               | 0%               |
| `--cut-f`                    | One more accent, only if the subject needs it                           | 40%              |
| `--cut-rim`, `--cut-inside`  | A dark edge around land and places; the light inside an opening         | 46%, 0%          |

The last column is the part of ink in the light table colour, when the card is
dimmed because its template does not match the filter. You need no second drawing,
but two pieces that touch must use variables with different greys. This is a good
reason to keep the usual roles, and `--cut-c` for the focal point.

- **Ground.** The nine grounds are slate blue, deep purple, ink, or a very pale
  tint of lavender, green or blue (9 to 20% of a colour in `--cut-table`). Dark
  and pale cards alternate like the squares of a chessboard, so choose the
  opposite of the neighbours.
- **Family.** Slate blue, as itself or as a pale tint, is in every drawing. It makes
  the nine look like one set.
- **Accents.** Use one strong accent, or two. The accents are mustard, neon coral
  and sea green. Together they cover a small part of the picture. More accents
  need a reason, such as the four kinds of support around one person.
- **Shades.** Make a shade with `color-mix(in oklab, …)` from two of the
  variables, for example 84% `--cut-a` in `--cut-paper` for every second petal.
  Use theme tokens only, and no hexadecimal colours.
- **Contrast.** The text has a contrast of at least 5.2 with every ground. Keep
  it above 4.5.

- **Dark theme.** A drawing is never recoloured by hand for the dark theme. The
  papers that depend on the theme are the `--paper-*` variables in
  `cut-paper.css`, which have a value for each theme. Use them for a sheet that
  has to stay close to the page or to a surface. Look at every new drawing in
  both themes: a pale sheet that disappears in the light theme can be the
  brightest thing on the page in the dark one.

Lightness carries the picture for readers who cannot see the difference in hue:

| Accent     | on slate | on purple | on ink | on lavender (17%) |
| ---------- | -------- | --------- | ------ | ----------------- |
| Mustard    | 2.8      | 6.8       | 7.4    | 1.3               |
| Neon coral | 1.1      | 2.8       | 3.0    | 3.3               |
| Sea green  | 2.3      | 5.6       | 6.1    | 1.6               |
| White      | 5.2      | 12.9      | 13.9   | 1.4               |

Compare an accent with the sheet that it lies on, which is often not the ground.
Mustard belongs on dark paper. **Neon coral on slate blue disappears in
greyscale.** Put coral on ink, white or a pale sheet, or give it a dark rim, as the
places on the map have. (On the left half of the drawing about life transitions,
coral lies on slate blue, and is hard to see in greyscale.) People are white or
pale on a dark sheet, and ink or purple on a pale one.

## 7. Movement and direction

- **Parallax** comes from `z`. A drawing has no code of its own for it. There is
  no parallax for touch or when the user prefers reduced motion, so the picture
  must be complete at rest.
- **Entrances.** Put the pieces of a level in `Enter`. `from` says how they
  arrive, in 0.75 seconds: hills from the `horizon`; sheets from the `left` or
  `right`, whichever edge is nearer; people from `below`, last, with a `delay` of
  0.12 to 0.34 seconds; colour that depends on other pieces from `nowhere`, which
  shows it at the end. `centre` and `fold` turn around fixed points (396, 446 and
  322, 440), which belong to the flower and the torn sheet. The global rule for
  reduced motion removes the entrances.
- **Direction.** In a right-to-left language the drawing moves to the lower left
  and is mirrored. Set `mirrors: false` if a mirrored version would be wrong: a
  map, a pedigree, a clock, or anything with letters or digits. Draw the ground of
  such a drawing to `x` = 2600 as well, and give its left side enough to look at,
  because it stands at the left edge of the card.

## 8. A large picture

![The first page of the start screen, with the compasses](images/compasses.png)

`Compasses.tsx` fills a whole page. It uses the same components, colours and
shadows as a card, and these things are different:

- **More depth.** It has eight levels, with a `lift` of up to 11 and a `z` between
  -0.5 and 0.72, and it slides up to 56 pixels at `z` = 1. A large picture has room
  for longer shadows and for more movement. The needle still has to stay on the
  coral disc, and the pencil near the line that it draws.
- **A drawn object.** The compasses are made of several sheets: two legs, a
  pencil, a needle and a hinge. Each leg has a lighter half. Detail of this size is
  possible because the picture is more than 500 pixels high.
- **Graph paper.** `paper-squares` draws the squares behind the picture. It
  belongs to the whole app (`PaperBackground.tsx`) and not to the drawing, and it
  does not move.
- **Exits.** Inside an element with `data-flies`, the pieces also leave the way they
  came, when the page does. `above` works only there, and is for a tool that is set
  down on the paper.
- **One subject.** The coral disc is still the only focal point, and the people
  are still discs.
- **Space for the text.** `--art-height` of `paper-scene` limits the size of the
  drawing, so that the pencil stays clear of the buttons. In a portrait window the
  drawing lies below the text.

## 9. Build it

[`references/adding-a-drawing.md`](references/adding-a-drawing.md) has the steps
for a new template card, with a complete example in code. It also explains how to
draw a picture for a page or a large card of the start screen, and how to use the
style elsewhere, for example in an empty state or on a page of the website, as a
plain SVG without parallax.

## What to avoid

- Drawn people, faces, bodies or hands. Use discs, petals, dots or strips.
- Gradients, blur, glows, transparency, textures and paper grain.
- Outlines and strokes used as line drawing. The only outline is `outlined`, a
  slightly larger dark sheet under the coasts of the map. The only thin lines are
  those of graph paper, also on the sheet of the card "Start from scratch". A large
  picture had thin circles behind it as well, and they were removed as clutter.
- Words, letters, digits, emoji and icons in the drawing.
- Detail that is smaller than the sizes in section 2, in a drawing on a card.
- Perfect ellipses and rectangles, repeated copies of one shape, and noise along
  an edge.
- Perspective and shading. The only depth is one sheet above another.
- An image that another drawing on the same wall uses.

## Checklist

Render the drawing with headless Playwright. Never open a visible browser window.
Look at the pictures yourself, beside three of the existing cards.
[`references/adding-a-drawing.md`](references/adding-a-drawing.md) has a script.

- [ ] Without the title, the picture reads as what you intended.
- [ ] You can say its structure in one sentence, and the focal point shows it.
- [ ] The eye goes to one place first. Nothing else has the same accent, unless
      the two belong together.
- [ ] It has the same number of shapes, the same scale and the same amount of
      empty ground as its neighbours.
- [ ] The edges look cut: not mechanical, and not wavy.
- [ ] The shadows show which sheet is above, on dark paper too.
- [ ] It works on the smallest card, about 373 by 128 pixels, with a name that
      takes two lines, and on a large card.
- [ ] It works in greyscale (`filter: grayscale(1)`), and the focal point is still
      visible.
- [ ] It works with `data-dimmed` on the card: no piece disappears into another.
- [ ] No gap or cut end appears with `--px: 14; --py: 12` and with `--px: -14;
      --py: -12` on the card, or on a card that is twice as wide as the drawing.
- [ ] It works in Arabic, mirrored or not as `mirrors` says.
- [ ] No text lies on a busy part of the drawing.
