import { expect, waitFor } from 'storybook/test';

/** A drawn arrowhead, and the two nodes of the pair it points between. */
export type ArrowheadPair = Readonly<{
  arrowhead: Element;
  source: Element;
  target: Element;
}>;

/**
 * Where the tip and base of a pair's arrowhead are drawn, and the edges of the
 * two nodes facing it. The tip is the polygon's vertex whose x differs from
 * the other two, and it is placed on screen with the mirroring that a
 * right-to-left interview applies.
 */
export const arrowGeometry = ({ arrowhead, source, target }: ArrowheadPair) => {
  const polygon = arrowhead.querySelector('polygon');
  if (!polygon) throw new Error('The arrowhead has no polygon.');
  const xs = (polygon.getAttribute('points') ?? '')
    .trim()
    .split(/\s+/)
    .map((point) => Number(point.split(',')[0]));
  const tipX = xs.find((x) => xs.filter((other) => other === x).length === 1);
  if (tipX === undefined) throw new Error('The arrowhead has no single tip.');
  const box = arrowhead.getBoundingClientRect();
  const mirrored = getComputedStyle(arrowhead).scale === '-1 1';
  const fraction = mirrored ? 1 - tipX / 16 : tipX / 16;
  const baseFraction = 1 - fraction;
  const rtl = getComputedStyle(arrowhead).direction === 'rtl';
  const sourceBox = source.getBoundingClientRect();
  const targetBox = target.getBoundingClientRect();
  return {
    tip: box.left + fraction * box.width,
    base: box.left + baseFraction * box.width,
    // The edges of the two nodes that face the connection between them.
    sourceEdge: rtl ? sourceBox.left : sourceBox.right,
    targetEdge: rtl ? targetBox.right : targetBox.left,
  };
};

/**
 * The arrowhead's tip touches the edge of the node it points at, and its base
 * faces the node the connection comes from. `pair` is read again on each
 * attempt, so a pair still animating in is found once it has settled.
 */
export const expectArrowPointsAtTarget = (pair: () => ArrowheadPair) =>
  waitFor(
    async () => {
      const { tip, base, sourceEdge, targetEdge } = arrowGeometry(pair());
      await expect(Math.abs(tip - targetEdge)).toBeLessThanOrEqual(1.5);
      await expect(Math.abs(tip - sourceEdge)).toBeGreaterThan(
        Math.abs(base - sourceEdge),
      );
    },
    { timeout: 5_000 },
  );

/**
 * The line ends at the base of the arrowhead, within the 2px by which it runs
 * under the head, so it does not show through the head or reach the node. In
 * either direction the line's end is the edge of its box nearest the target.
 */
export const expectLineStopsAtArrowBase = (pair: () => ArrowheadPair) =>
  waitFor(
    async () => {
      const { arrowhead, target } = pair();
      const line = arrowhead.parentElement;
      if (!line) throw new Error('The arrowhead has no line.');
      const { base } = arrowGeometry(pair());
      const lineBox = line.getBoundingClientRect();
      const rtl = getComputedStyle(arrowhead).direction === 'rtl';
      const lineEnd = rtl ? lineBox.left : lineBox.right;
      await expect(Math.abs(lineEnd - base)).toBeLessThanOrEqual(2.5);
      const targetBox = target.getBoundingClientRect();
      const targetEdge = rtl ? targetBox.right : targetBox.left;
      await expect(Math.abs(lineEnd - targetEdge)).toBeGreaterThan(20);
    },
    { timeout: 5_000 },
  );
