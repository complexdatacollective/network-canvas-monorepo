import { describe, expect, it } from 'vitest';

import { layOut, type MapMetrics } from '../layout.ts';
import { mapItems } from '../mapItems.ts';
import {
  openingView,
  viewAfterChange,
  viewThatShows,
  wholeScale,
} from '../view.ts';
import { exampleProtocols } from './protocols.ts';

const metrics: MapMetrics = {
  direction: 'ltr',
  size: ({ kind }) =>
    kind === 'decision'
      ? { width: 320, height: 72 }
      : { width: 374, height: 96 },
  pathInset: ({ kind }) => (kind === 'decision' ? 160 : 154),
  labelWidth: () => 80,
  labelHeight: 28,
  headingHeight: 48,
  headingWidth: () => 200,
};
const drawingOf = (stages: Parameters<typeof mapItems>[0]['stages']) =>
  layOut(mapItems({ stages, codebook }), metrics);

const defined = <T>(value: T | undefined): T => {
  if (value === undefined) throw new Error('The example has too few stages');
  return value;
};

const [, { stages, codebook }] = defined(
  exampleProtocols.find(([name]) => name === 'sample'),
);
const size = { width: 1100, height: 800 };
const margin = { top: 24, right: 16, bottom: 84, left: 16 };

describe('the first view of the map', () => {
  it('shows all of a small protocol, and never enlarges it', () => {
    const drawing = drawingOf(stages.slice(0, 1));
    const { x, y, scale } = openingView(drawing, size);
    expect(scale).toBe(1);
    expect(x).toBeGreaterThanOrEqual(0);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y + drawing.height).toBeLessThanOrEqual(size.height);
  });

  it.each([
    ['a computer', size],
    ['a phone', { width: 390, height: 700 }],
  ])('is readable and begins with the first item on %s', (_name, screen) => {
    const drawing = drawingOf(stages);
    expect(wholeScale(drawing, screen)).toBeLessThan(0.3);
    const { x, y, scale } = openingView(drawing, screen);
    expect(13 * scale).toBeGreaterThanOrEqual(12);
    const first = defined(drawing.nodes[0]);
    expect(y + first.y * scale).toBeGreaterThanOrEqual(0);
    expect(y + first.y * scale).toBeLessThan(150);
    for (const node of drawing.nodes.slice(0, 3)) {
      expect(x + node.x * scale).toBeGreaterThanOrEqual(0);
      expect(x + (node.x + node.width) * scale).toBeLessThanOrEqual(
        screen.width,
      );
    }
  });

  it('can begin around another item', () => {
    const drawing = drawingOf(stages);
    const node = defined(drawing.nodes[20]);
    const { y, scale } = openingView(drawing, size, node.id);
    const centre = y + (node.y + node.height / 2) * scale;
    expect(centre).toBeCloseTo(size.height / 2, 0);
  });
});

describe('a view that shows an item', () => {
  const view = { x: 0, y: 0, scale: 1 };

  it('does not change when the item is already in view', () => {
    const box = { x: 100, y: 100, width: 374, height: 96 };
    expect(viewThatShows(view, box, size, margin)).toEqual(view);
  });

  it('moves as little as possible', () => {
    const box = { x: 100, y: 1000, width: 374, height: 96 };
    expect(viewThatShows(view, box, size, margin)).toEqual({
      x: 0,
      y: size.height - margin.bottom - 1096,
      scale: 1,
    });
  });
});

describe('the view after a change to the protocol', () => {
  const placeOf = (
    id: string,
    drawing: ReturnType<typeof drawingOf>,
    view: { x: number; y: number; scale: number },
  ) => {
    const node = defined(
      drawing.nodes.find((candidate) => candidate.id === id),
    );
    return {
      x: view.x + node.path * view.scale,
      y: view.y + node.y * view.scale,
    };
  };

  it('keeps the items in their places when a stage is added before them', () => {
    const before = drawingOf(stages.slice(1));
    const after = drawingOf(stages);
    const view = { x: 40, y: -2400, scale: 0.9 };
    const next = viewAfterChange(view, before, after, size);
    const seen = before.nodes.filter(({ y }) => {
      const top = view.y + y * view.scale;
      return top > 0 && top < size.height;
    });
    expect(seen.length).toBeGreaterThan(2);
    for (const { id } of seen) {
      const was = placeOf(id, before, view);
      const is = placeOf(id, after, next);
      expect(is.x).toBeCloseTo(was.x);
      expect(is.y).toBeCloseTo(was.y);
    }
  });

  it('does not follow an item that goes to another place', () => {
    const plain = stages
      .slice(0, 12)
      .map(({ skipLogic: _skipLogic, ...stage }) => stage);
    const before = drawingOf(plain);
    const others = plain.slice(1);
    const after = drawingOf([
      ...others.slice(0, 2),
      defined(plain[0]),
      ...others.slice(2),
    ]);
    const view = { x: 0, y: 0, scale: 1 };
    const last = defined(plain[4]).id;
    expect(
      placeOf(last, after, viewAfterChange(view, before, after, size)).y,
    ).toBeCloseTo(placeOf(last, before, view).y);
  });
});
