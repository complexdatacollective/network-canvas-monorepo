import { describe, expect, it } from 'vitest';

import { FIRST_EDGE, layOut, type MapMetrics } from '../layout.ts';
import { mapItems } from '../mapItems.ts';
import type { MapPlace } from '../places.ts';
import { placesFor } from '../places.ts';
import { insertSpots, placeAt, placeSpots } from '../spots.ts';
import { exampleProtocols } from './protocols.ts';

const metrics: MapMetrics = {
  direction: 'ltr',
  size: () => ({ width: 374, height: 96 }),
  pathInset: () => 154,
  labelWidth: () => 80,
  labelHeight: 28,
  headingHeight: 48,
  headingWidth: () => 200,
};

describe.each(exampleProtocols)(
  'the places on the map of %s',
  (_name, protocol) => {
    const drawing = layOut(mapItems(protocol), metrics);

    it('offers a new stage before and after every stage that has a line', () => {
      const spots = insertSpots(drawing, protocol);
      const beforeFinish = protocol.stages.findIndex(
        ({ type }) => type === 'FinishSession',
      );
      expect(spots.map(({ position }) => position)).toEqual(
        Array.from({ length: beforeFinish + 1 }, (_, position) => position),
      );
    });

    it('has a spot for each place, in the order of the interview', () => {
      const [stage] = protocol.stages;
      const places = placesFor(protocol, stage?.id ?? '');
      const spots = placeSpots(drawing, places);
      expect(spots.map(({ place }) => place)).toEqual(places);
      const nonFinish = spots.slice(
        0,
        protocol.stages.findIndex(({ type }) => type === 'FinishSession') + 1,
      );
      const heights = nonFinish.map(({ at }) => at.y);
      expect(heights).toEqual(heights.toSorted((a, b) => a - b));
    });

    it('puts no spot on an item', () => {
      const places = placesFor(protocol, protocol.stages[0]?.id ?? '');
      for (const { at } of placeSpots(drawing, places)) {
        for (const { x, y, width, height } of drawing.nodes) {
          const isOn =
            at.x > x && at.x < x + width && at.y > y && at.y < y + height;
          expect(isOn).toBe(false);
        }
      }
    });
  },
);

it('does not take the first line in a group for the start of the interview', () => {
  const drawing = layOut(
    [
      {
        kind: 'group',
        id: 'group',
        label: 'Module',
        links: [{ to: 'next' }],
        items: [
          {
            kind: 'stage',
            id: 'one',
            type: 'Information',
            label: 'One',
            picture: { colors: {}, background: 'circles' },
            hasFilter: false,
            links: [{ to: 'next' }],
          },
        ],
      },
    ],
    metrics,
  );

  expect(
    insertSpots(drawing, { stages: [] }).map(({ edgeId }) => edgeId),
  ).toEqual([FIRST_EDGE]);
});

describe('the place for a card that is dropped', () => {
  const allowed: MapPlace = { beforeId: 'a', reason: null };
  const refused: MapPlace = { beforeId: 'b', reason: { kind: 'finishOrder' } };
  const now: MapPlace = { beforeId: 'c', reason: { kind: 'unchanged' } };
  const own = { x: -50, y: 300, width: 100, height: 96 };
  const spots = [
    { place: allowed, at: { x: 0, y: 0 } },
    { place: refused, at: { x: 0, y: 200 } },
    { place: now, at: { x: 0, y: 700 } },
  ];

  it('is the nearest one that accepts it', () => {
    expect(placeAt({ x: 10, y: 120 }, spots, own)).toBe(allowed);
  });

  it('is one that refuses it only when the card is on it', () => {
    expect(placeAt({ x: 10, y: 190 }, spots, own)).toBe(refused);
  });

  it('is the one that the card has now while it is still there', () => {
    expect(placeAt({ x: 0, y: 301 }, spots, own)).toBe(now);
    expect(placeAt({ x: 0, y: 299 }, spots, own)).toBe(allowed);
  });

  it('is none when every place is far away', () => {
    expect(placeAt({ x: 600, y: 0 }, spots, own)).toBeNull();
  });
});
