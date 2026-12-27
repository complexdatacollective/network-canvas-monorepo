# Cutting paths

Read this file when you are ready to write the `d` strings of a drawing.

## Contents

- [How the existing paths are built](#how-the-existing-paths-are-built)
- [A script that cuts shapes](#a-script-that-cuts-shapes)
- [Which function to use](#which-function-to-use)
- [Holes, slits and clips](#holes-slits-and-clips)
- [Checking a path](#checking-a-path)

## How the existing paths are built

Every piece is a filled path. No piece is a stroked line. The paths have few
nodes, joined by cubic curves, and the unevenness comes from where the nodes
are, never from noise that is added along an edge.

| Piece                               | Nodes | Distance between nodes  | What makes it look cut by hand                                             |
| ----------------------------------- | ----- | ----------------------- | -------------------------------------------------------------------------- |
| Petal                               | 10    | 20 to 60 units          | It is wider near its outer end, and no two petals have the same outline    |
| Ring or large loop                  | 10    | 64 to 171 units         | It is not an ellipse. The band is about 33 units wide, and varies a little |
| Hills                               | 16–23 | 130 to 380 units        | The crests are 20 to 60 units high, at uneven distances                    |
| Straight-sided sheet (house, label) | 5–10  | 50 to 300 units         | The corners are sharp. The sides bow by 1 to 4 units and are not parallel  |
| Strip (a tie or a pedigree line)    | 7–17  | 30 to 80 units          | It is 13 units wide, with ends cut straight. The path to the house is 25   |
| Torn edge                           | 56    | 7 to 17 units, straight | It is a zigzag of `L` segments, about 8 units to each side                 |
| Frond                               | 48    | 19 to 140 units         | It has one outline, with round tips and tight curves between the lobes     |

A `Disc` is the exception: it is a perfect circle, because it stands for a
person or a place. The contrast between the exact circles and the uneven sheets
is part of the style.

## A script that cuts shapes

Copy this module to your scratch directory as `cut.mjs`. Do not commit it: only
the finished `d` strings belong in the repository. The result is the same on
every run. Change `seed` to cut the same shapes differently.

```js
let seed = 11;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const off = (amount) => (random() * 2 - 1) * amount;
const round = (v) => Math.round(v * 10) / 10;
const xy = ([x, y]) => `${round(x)} ${round(y)}`;

/** Curves through all the points, back to the first if the line is closed. */
export const curves = (points, closed) => {
  const last = points.length - 1;
  const at = (i) =>
    closed ? points[(i + last + 1) % (last + 1)] : points[Math.max(0, Math.min(last, i))];
  return points
    .slice(0, closed ? undefined : -1)
    .map((p, i) => {
      const [before, next, after] = [at(i - 1), at(i + 1), at(i + 2)];
      const out = p.map((v, axis) => v + (next[axis] - before[axis]) / 6);
      const back = next.map((v, axis) => v - (after[axis] - p[axis]) / 6);
      return `C${xy(out)} ${xy(back)} ${xy(next)}`;
    })
    .join('');
};

/** A round, uneven piece. `turn` is in degrees, clockwise. */
export const blob = (
  x,
  y,
  rx,
  ry,
  { nodes = 10, rough = 0.05, turn = 0, taper = 0 } = {},
) => {
  const angle = (turn * Math.PI) / 180;
  const points = Array.from({ length: nodes }, (_, i) => {
    const t = ((i + off(0.15)) / nodes) * Math.PI * 2;
    const size = 1 + off(rough);
    const px = Math.cos(t) * rx * size;
    const py = Math.sin(t) * ry * size * (1 + taper * Math.cos(t));
    return [
      x + px * Math.cos(angle) - py * Math.sin(angle),
      y + px * Math.sin(angle) + py * Math.cos(angle),
    ];
  });
  return `M${xy(points[0])}${curves(points, true)}Z`;
};

/** A sheet with sharp corners, whose sides are not quite straight. */
export const block = (corners, bow = 2) => {
  const sides = corners.map((from, i) => {
    const to = corners[(i + 1) % corners.length];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const steps = Math.max(2, Math.round(length / 120));
    const points = Array.from({ length: steps + 1 }, (_, step) => {
      const inside = step > 0 && step < steps;
      return from.map(
        (v, axis) =>
          v + ((to[axis] - v) * step) / steps + (inside ? off(bow) : 0),
      );
    });
    return curves(points, false);
  });
  return `M${xy(corners[0])}${sides.join('')}Z`;
};

/** A strip along a line of points, with ends that are cut straight. */
export const strip = (points, width) => {
  const edge = (side) =>
    points.map(([x, y], i) => {
      const [x0, y0] = points[Math.max(0, i - 1)];
      const [x1, y1] = points[Math.min(points.length - 1, i + 1)];
      const length = Math.hypot(x1 - x0, y1 - y0);
      const half = (side * width * (1 + off(0.05))) / 2;
      return [x - ((y1 - y0) / length) * half, y + ((x1 - x0) / length) * half];
    });
  const [near, far] = [edge(1), edge(-1).toReversed()];
  return `M${xy(near[0])}${curves(near)}L${xy(far[0])}${curves(far)}Z`;
};

/** Ground behind the subject. The points are its upper edge, left to right. */
export const hills = (points) =>
  `M${xy(points[0])}${curves(points)}L${points.at(-1)[0]} 800L${points[0][0]} 800Z`;

/** A torn edge: `L` segments to place between two points of a path. */
export const tear = ([x0, y0], [x1, y1], { step = 13, depth = 8 } = {}) => {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const count = Math.round(length / step);
  return Array.from({ length: count - 1 }, (_, i) => {
    const t = (i + 1 + off(0.25)) / count;
    const out = (i % 2 ? 1 : -1) * depth * (0.5 + random() * 0.7);
    return `L${xy([
      x0 + (x1 - x0) * t - ((y1 - y0) / length) * out,
      y0 + (y1 - y0) * t + ((x1 - x0) / length) * out,
    ])}`;
  }).join('');
};
```

## Which function to use

- `blob(cx, cy, rx, ry)` cuts a table, a stone or the inside of a ring. Use
  `rough: 0.03` for a large piece and up to `0.07` for a small one.
- `blob(…, { turn, taper: 0.25 })` cuts a petal or a leaf that is wider at the
  end to which it points. Call it once for each petal. Do not cut one petal and
  rotate it.
- `block([[x, y], …])` cuts a wall, a label, a door or a sheet. Choose corners
  that are 2 to 10 units away from a true rectangle, so that opposite sides are
  not parallel.
- `strip([[x, y], …], 13)` cuts a tie or a line. Give it a point every 40 to 80
  units along a curve, and a middle point 1 or 2 units off a straight line.
- `hills([[x, y], …])` cuts ground, from x = -2600 to x = 960 (or to 2600 if
  the drawing is not mirrored; see "Direction" in SKILL.md). Place points about
  150 to 250 units apart inside the drawing and up to 900 apart outside it.
- For a bent outline such as a frond, write the 30 to 50 points yourself and
  pass them to `curves(points, true)`.

## Holes, slits and clips

`Sheet` fills with the even-odd rule, so a further subpath in the same `d`
string is a hole. Through it you see the levels below, and the shadow of the
sheet falls on them along the upper-left edge of the hole.

- A round hole of radius `r` at `(x, y)` is
  `M{x-r} {y}a{r} {r} 0 1 0 {2r} 0a{r} {r} 0 1 0 -{2r} 0Z`.
- A slit is a narrow piece, 8 to 12 units wide and at least 40 long:
  `sheet + strip([[404, 422], [364, 400]], 9)`.
- A ring is an outer outline and an inner outline in one string:
  `blob(x, y, 110, 80, { rough: 0.03 }) + blob(x, y, 77, 47, { rough: 0.03 })`.
- Small holes in a small label cast distracting shadows. The labels in
  `SexualInjectionRiskNetworks.tsx` therefore use `CastShadow` with the outline
  alone, and a `Sheet` with the holes and without `casts`.

`Clip` and `Clipped` colour the part of a piece that lies inside another shape:
the overlap of two strips, or half of a square. The `id` of a `Clip` is global
to the page. Start it with `cut-` and make sure that no other drawing uses it.

## Checking a path

- Draw each string on its own once. A shape that you cannot name when it stands
  alone needs a stronger outline.
- Look for a flat side that a smooth curve should not have, and for a curve that
  crosses itself where two points are too close together.
- A long straight side with more than three nodes looks wavy instead of cut.
