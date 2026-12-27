import { describe, expect, it } from 'vitest';

import type { Direction } from '@codaco/fresco-ui/canvas/spatialNavigation';

import { layOut, type MapMetrics } from '../layout.ts';
import { type MapItem, mapItems } from '../mapItems.ts';
import { mapPaths, stopInDirection } from '../mapPaths.ts';
import { insertSpots } from '../spots.ts';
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

type Spots = ReturnType<typeof insertSpots>;

const keysOf = (items: readonly MapItem[], given = metrics, spots?: Spots) => {
  const drawing = layOut(items, given);
  const buttons = spots ?? [];
  const points = new Map([
    ...drawing.nodes
      .filter(({ item }) => item.kind !== 'group')
      .map(
        ({ id, path, y, height }) =>
          [id, { x: path, y: y + height / 2 }] as const,
      ),
    ...buttons.map(({ edgeId, x, y }) => [`add:${edgeId}`, { x, y }] as const),
  ]);
  const paths = mapPaths(drawing, buttons);
  const press = (key: string, direction: Direction) =>
    stopInDirection(key, direction, points, paths);
  const walk = (key: string, direction: Direction): string[] => {
    const next = press(key, direction);
    return next === undefined ? [key] : [key, ...walk(next, direction)];
  };
  return { points, press, walk };
};

const stage = (id: string, to?: string): MapItem => ({
  kind: 'stage',
  id,
  type: to === undefined ? 'FinishSession' : 'Information',
  label: id,
  picture: { colors: {}, background: 'circles' },
  hasFilter: false,
  links: to === undefined ? [] : [{ to }],
});

const modules: readonly MapItem[] = [
  stage('intro', 'next'),
  {
    kind: 'decision',
    id: 'use',
    label: 'Substance use',
    links: [
      { to: 'drugs', name: 'Uses drugs' },
      { to: 'alcohol', name: 'Drinks alcohol' },
      { to: 'closing' },
    ],
  },
  {
    kind: 'group',
    id: 'drugs',
    label: 'Drugs',
    links: [{ to: 'closing' }],
    items: [
      stage('substances', 'next'),
      {
        kind: 'group',
        id: 'details',
        label: 'Details',
        links: [{ to: 'next' }],
        items: [stage('used-with', 'next')],
      },
      stage('frequency', 'next'),
    ],
  },
  {
    kind: 'group',
    id: 'alcohol',
    label: 'Alcohol',
    links: [{ to: 'next' }],
    items: [stage('drinking', 'next')],
  },
  stage('closing', 'next'),
  stage('thanks'),
];

describe('the arrow keys on a map with groups', () => {
  const { press, walk } = keysOf(modules);

  it('stay on the default path', () => {
    const path = ['intro', 'use', 'closing', 'thanks'];
    expect(walk('intro', 'down')).toEqual(path);
    expect(walk('thanks', 'up')).toEqual(path.toReversed());
  });

  it('enter a group at its first item', () => {
    expect(press('use', 'left')).toBe('substances');
    expect(press('use', 'right')).toBe('drinking');
  });

  it('go through every item of a group and on to what follows it', () => {
    expect(walk('substances', 'down')).toEqual([
      'substances',
      'used-with',
      'frequency',
      'closing',
      'thanks',
    ]);
    expect(walk('frequency', 'up')).toEqual([
      'frequency',
      'used-with',
      'substances',
      'use',
      'intro',
    ]);
  });

  it('are mirrored where the map is', () => {
    const mirrored = keysOf(modules, { ...metrics, direction: 'rtl' });
    expect(mirrored.press('use', 'right')).toBe('substances');
    expect(mirrored.press('use', 'left')).toBe('drinking');
  });
});

describe.each(exampleProtocols)(
  'the arrow keys on the map of %s',
  (_name, protocol) => {
    const items = mapItems(protocol);
    const { points, press } = keysOf(
      items,
      metrics,
      insertSpots(layOut(items, metrics), protocol),
    );

    it('reach every item and every button that adds a stage', () => {
      const [first] = points.keys();
      const reached = new Set(first === undefined ? [] : [first]);
      for (const key of reached) {
        for (const direction of ['up', 'down', 'left', 'right'] as const) {
          const to = press(key, direction);
          if (to !== undefined) reached.add(to);
        }
      }
      expect([...points.keys()].filter((key) => !reached.has(key))).toEqual([]);
    });
  },
);
