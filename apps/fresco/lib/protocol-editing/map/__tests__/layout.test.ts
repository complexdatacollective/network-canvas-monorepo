import { describe, expect, it } from 'vitest';

import {
  FIRST_EDGE,
  layOut,
  linePath,
  type MapDrawing,
  type MapMetrics,
  type MapPoint,
} from '../layout';
import { type MapItem, mapItems } from '../mapItems';
import { exampleProtocols } from './protocols';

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
  links: to === undefined ? [] : [{ to }],
});

/** The structure that a later schema can store. */
const branching: readonly MapItem[] = [
  stage('welcome', 'next'),
  {
    kind: 'decision',
    id: 'eligibility',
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
        links: [{ to: 'end' }, { to: 'next' }],
      },
      stage('two', 'next'),
    ],
  },
  {
    kind: 'decision',
    id: 'use',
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

const examples = [
  ...exampleProtocols.map(
    ([name, protocol]) => [name, mapItems(protocol)] as const,
  ),
  ['a branching interview', branching] as const,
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
});
