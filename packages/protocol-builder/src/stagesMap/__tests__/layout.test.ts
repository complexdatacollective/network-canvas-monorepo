import { describe, expect, it } from 'vitest';

import {
  FIRST_EDGE,
  layOut,
  linePath,
  type MapDrawing,
  type MapMetrics,
  type MapPoint,
} from '../layout.ts';
import { allItems, type MapItem, mapItems } from '../mapItems.ts';
import { exampleProtocols } from './protocols.ts';

const metrics: MapMetrics = {
  direction: 'ltr',
  size: (item) =>
    item.kind === 'decision'
      ? { width: 320, height: 72 }
      : { width: 374, height: 96 + (item.id.charCodeAt(0) % 3) * 20 },
  pathInset: (item) => (item.kind === 'decision' ? 160 : 154),
  labelWidth: () => 84,
  labelHeight: 28,
  headingHeight: 48,
  headingWidth: () => 300,
};
const rightToLeft: MapMetrics = { ...metrics, direction: 'rtl' };

const stage = (id: string, to?: string): MapItem => ({
  kind: 'stage',
  id,
  type: to === undefined ? 'FinishSession' : 'Information',
  label: id,
  picture: { colors: {}, background: 'circles' },
  hasFilter: false,
  links: to === undefined ? [] : [{ to }],
});

/** The structure that a later schema can store. */
const branching: readonly MapItem[] = [
  stage('welcome', 'next'),
  {
    kind: 'decision',
    id: 'eligibility',
    label: 'Eligibility check',
    links: [{ to: 'ineligible', name: 'Under 18' }, { to: 'next' }],
  },
  {
    kind: 'group',
    id: 'module',
    label: 'Module',
    links: [{ to: 'next' }],
    items: [
      stage('one', 'next'),
      {
        kind: 'decision',
        id: 'inside',
        label: 'Inside',
        links: [{ to: 'end' }, { to: 'next' }],
      },
      stage('two', 'next'),
    ],
  },
  {
    kind: 'decision',
    id: 'use',
    label: 'Substance use',
    links: [
      { to: 'drugs', name: 'Uses drugs' },
      { to: 'alcohol', name: 'Drinks alcohol' },
      { to: 'ending', name: 'Neither' },
      { to: 'next' },
    ],
  },
  stage('both', 'ending'),
  stage('drugs', 'ending'),
  stage('alcohol', 'ending'),
  stage('ending'),
  stage('ineligible'),
];

const decision = (id: string, ...to: string[]): MapItem => ({
  kind: 'decision',
  id,
  guards: id,
  links: [...to, 'next'].map((next) => ({ to: next })),
});

/** The line of a branch would go through the card of another branch, unless
 * one of the two cards moves along the path. */
const crowded: readonly MapItem[] = [
  decision('age', 'adult', 'older'),
  decision('consent', 'older', 'older'),
  stage('child', 'ending'),
  stage('adult', 'next'),
  decision('older', 'ending'),
  stage('retired', 'next'),
  stage('ending'),
];

/** Two streams that join each other after the default path has ended. */
const streams: readonly MapItem[] = [
  {
    kind: 'decision',
    id: 'role',
    label: 'Role',
    links: [
      { to: 'clinician', name: 'Clinician' },
      { to: 'carer', name: 'Carer' },
      { to: 'next' },
    ],
  },
  stage('other'),
  stage('clinician', 'closing'),
  stage('carer', 'support'),
  stage('support', 'closing'),
  stage('closing', 'ending'),
  stage('ending'),
];

const examples = [
  ...exampleProtocols.map(
    ([name, protocol]) => [name, mapItems(protocol)] as const,
  ),
  ['a branching interview', branching] as const,
  ['a crowded interview', crowded] as const,
  ['an interview with two streams', streams] as const,
];

const overlaps = (
  one: MapDrawing['nodes'][number],
  two: MapDrawing['nodes'][number],
) =>
  one.x < two.x + two.width &&
  two.x < one.x + one.width &&
  one.y < two.y + two.height &&
  two.y < one.y + one.height;

const isOnEdge = (
  [x, y]: MapPoint,
  node: MapDrawing['nodes'][number] | undefined,
) =>
  node !== undefined &&
  x >= node.x - 0.01 &&
  x <= node.x + node.width + 0.01 &&
  y >= node.y - 0.01 &&
  y <= node.y + node.height + 0.01;

describe('layOut', () => {
  it.each(examples)('draws every item of %s apart', (_, items) => {
    const { nodes, width, height } = layOut(items, metrics);

    for (const [index, node] of nodes.entries()) {
      expect(node.x).toBeGreaterThanOrEqual(0);
      expect(node.y).toBeGreaterThanOrEqual(0);
      expect(node.x + node.width).toBeLessThanOrEqual(width);
      expect(node.y + node.height).toBeLessThanOrEqual(height);
      for (const other of nodes.slice(index + 1)) {
        const isInside =
          node.groups.includes(other.id) || other.groups.includes(node.id);
        if (!isInside) {
          expect(overlaps(node, other), `${node.id} and ${other.id}`).toBe(
            false,
          );
        }
      }
    }
  });

  it.each(examples)('ends every line of %s on an item', (_, items) => {
    const { nodes, edges } = layOut(items, metrics);
    const find = (id: string | undefined) => nodes.find((n) => n.id === id);
    const groups = nodes.filter(({ item }) => item.kind === 'group');

    expect(edges.length).toBeGreaterThanOrEqual(items.length - 1);
    for (const { id, from, to, points } of edges) {
      const [first, last] = [points[0], points.at(-1)];
      if (first === undefined || last === undefined) throw new Error(id);
      if (from !== undefined)
        expect(isOnEdge(first, find(from)), id).toBe(true);
      const end = find(to);
      expect(
        end === undefined
          ? groups.some((group) => isOnEdge(last, group))
          : isOnEdge(last, end),
        id,
      ).toBe(true);
      expect(
        points.every(
          ([x, y], index) =>
            index === 0 ||
            x === points[index - 1]?.[0] ||
            y === points[index - 1]?.[1],
        ),
      ).toBe(true);
    }
  });

  it.each(examples)('draws one line for each link of %s', (_, items) => {
    const { edges } = layOut(items, metrics);

    for (const item of items) {
      expect(edges.filter(({ from }) => from === item.id)).toHaveLength(
        item.links.length,
      );
    }
    expect(edges[0]).toMatchObject({ id: FIRST_EDGE, to: items[0]?.id });
  });

  it.each(examples)('draws no line of %s through an item', (_, items) => {
    const { nodes, edges } = layOut(items, metrics);
    for (const { id, from, to, points } of edges) {
      for (const [index, [x, y]] of points.entries()) {
        const [beforeX, beforeY] = points[index - 1] ?? [x, y];
        const line = {
          x: Math.min(x, beforeX),
          y: Math.min(y, beforeY),
          width: Math.abs(x - beforeX),
          height: Math.abs(y - beforeY),
        };
        const met = nodes.filter(
          (node) =>
            node.item.kind !== 'group' &&
            node.id !== from &&
            node.id !== to &&
            line.x < node.x + node.width &&
            node.x < line.x + line.width &&
            line.y < node.y + node.height &&
            node.y < line.y + line.height,
        );
        expect(
          met.map((node) => node.id),
          id,
        ).toEqual([]);
      }
    }
  });

  it.each(examples)('mirrors %s from right to left', (_, items) => {
    const ltr = layOut(items, metrics);
    const rtl = layOut(items, rightToLeft);
    const mirror = ([x, y]: MapPoint): MapPoint => [ltr.width - x, y];
    const mirrorBox = <T extends { x: number; width: number }>(box: T): T => ({
      ...box,
      x: ltr.width - box.x - box.width,
    });

    expect(rtl).toEqual({
      ...ltr,
      path: ltr.width - ltr.path,
      joins: ltr.joins.map(mirror),
      nodes: ltr.nodes.map((node) => ({
        ...mirrorBox(node),
        path: ltr.width - node.path,
      })),
      edges: ltr.edges.map((edge) => ({
        ...edge,
        points: edge.points.map(mirror),
        spot: edge.spot && mirror(edge.spot),
        label: edge.label && mirrorBox(edge.label),
      })),
    });
  });

  it('puts the contents of a group between the group and the next item', () => {
    const ids = layOut(branching, metrics).nodes.map(({ id }) => id);

    expect(ids).toEqual(allItems(branching).map(({ id }) => id));
  });

  it('opens the outcomes of a decision on alternate sides', () => {
    const { nodes } = layOut(streams, metrics);
    const pathOf = (id: string) =>
      nodes.find((node) => node.id === id)?.path ?? Number.NaN;

    expect(pathOf('clinician')).toBeLessThan(pathOf('role'));
    expect(pathOf('carer')).toBeGreaterThan(pathOf('role'));
    expect(pathOf('closing')).toBe(pathOf('clinician'));
  });

  it('draws nothing for a protocol without stages', () => {
    expect(layOut([], metrics)).toMatchObject({ nodes: [], edges: [] });
  });

  it('draws a skip past the last stage without a line', () => {
    const { nodes, edges } = layOut(
      [
        {
          kind: 'decision',
          id: 'skip:only',
          guards: 'only',
          links: [{ to: 'end' }, { to: 'next' }],
        },
        stage('only', 'next'),
      ],
      metrics,
    );

    expect(nodes).toHaveLength(2);
    expect(edges.map(({ id }) => id)).toEqual([FIRST_EDGE, 'skip:only>1']);
  });
});

describe('linePath', () => {
  it('rounds the corners', () => {
    expect(
      linePath([
        [0, 0],
        [100, 0],
        [100, 50],
      ]),
    ).toBe('M0 0L84 0Q100 0 100 16L100 50');
  });

  it('keeps the rounding of a slanted corner on its lines', () => {
    expect(
      linePath([
        [0, 0],
        [30, 40],
        [60, 0],
      ]),
    ).toBe('M0 0L20.4 27.2Q30 40 39.6 27.2L60 0');
  });
});
