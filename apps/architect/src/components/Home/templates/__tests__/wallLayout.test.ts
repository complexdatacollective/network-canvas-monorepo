import { describe, expect, it } from 'vitest';

import {
  cardBeside,
  cardMode,
  lowerCorner,
  placeCards,
  wallShape,
  wallTracks,
  wideCards,
} from '../wallLayout';

describe('wallShape', () => {
  it.each([
    [1, 1, 1],
    [2, 2, 1],
    [4, 2, 2],
    [5, 3, 2],
    [9, 3, 3],
    [10, 3, 4],
  ])('puts %i cards in %i columns and %i rows', (count, columns, rows) => {
    expect(wallShape(count)).toEqual({ columns, rows });
  });
});

describe('wallTracks', () => {
  it('has as many tracks with an open card as without, so that the change can be animated', () => {
    const tracks = (open: number | null) =>
      wallTracks(3, open, '--slim-w').match(/minmax\(/g);
    expect(tracks(null)).toHaveLength(3);
    expect(tracks(1)).toHaveLength(3);
  });
});

describe('cardMode', () => {
  it('makes the other cards slim along the open card’s row and column', () => {
    const row = (cards: number[]) =>
      cards.map((card) => cardMode(card, 4, 3)).join(' ');
    expect(row([0, 1, 2])).toBe('corner band corner');
    expect(row([3, 4, 5])).toBe('tall open tall');
    expect(row([6, 7, 8])).toBe('corner band corner');
    expect(cardMode(4, null, 3)).toBeUndefined();
  });
});

describe('lowerCorner', () => {
  it('finds the corners of a full wall, and leaves a gap without one', () => {
    const corners = (count: number) =>
      Array.from({ length: count }, (_, card) =>
        lowerCorner(card, wallShape(count)),
      );
    expect(corners(9).slice(6)).toEqual(['start', undefined, 'end']);
    expect(corners(5).slice(3)).toEqual(['start', undefined]);
  });
});

/** The cards as they are drawn, one string for each row. */
const drawn = (count: number, columns: number, wide: number[]) => {
  const rows: number[][] = [];
  for (const [card, { row, column, span }] of placeCards({
    count,
    columns,
    wide,
  }).entries()) {
    const cells = (rows[row] ??= []);
    for (let cell = column; cell < column + span; cell += 1) cells[cell] = card;
  }
  return rows.map((cells) => cells.join(' '));
};

describe('placeCards', () => {
  it('draws a later card in the place that an open card leaves free', () => {
    expect(drawn(5, 2, wideCards(5, 1))).toEqual(['0 2', '1 1', '3 4']);
    expect(drawn(5, 2, wideCards(5, 0))).toEqual(['0 0', '1 2', '3 4']);
  });

  it('gives the last card a row when it is left alone, unless it is open', () => {
    expect(drawn(5, 2, wideCards(5, null))).toEqual(['0 1', '2 3', '4 4']);
    expect(drawn(4, 2, wideCards(4, 0))).toEqual(['0 0', '1 2', '3 3']);
    expect(drawn(4, 2, wideCards(4, 3))).toEqual(['0 1', '2', '3 3']);
  });

  it('keeps the order in three columns and in one', () => {
    expect(drawn(8, 3, [])).toEqual(['0 1 2', '3 4 5', '6 7']);
    expect(drawn(3, 1, wideCards(3, 1))).toEqual(['0', '1', '2']);
  });
});

type Layout = { count: number; columns: number; open?: number | null };

const beside = (
  { count, columns, open = null }: Layout,
  index: number,
  key: string,
  rightToLeft = false,
) =>
  cardBeside({
    index,
    key,
    places: placeCards({
      count,
      columns,
      wide: columns === 2 ? wideCards(count, open) : [],
    }),
    columns,
    rightToLeft,
  });

const ARROWS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];

describe('cardBeside', () => {
  const wall = { count: 8, columns: 3 };

  it('follows the layout on the screen', () => {
    expect(ARROWS.map((key) => beside(wall, 4, key))).toEqual([1, 5, 7, 3]);
    expect(ARROWS.map((key) => beside(wall, 4, key, true))).toEqual([
      1, 3, 7, 5,
    ]);
  });

  it('stops at the edges', () => {
    expect(beside(wall, 2, 'ArrowRight')).toBeUndefined();
    expect(beside(wall, 3, 'ArrowLeft')).toBeUndefined();
    expect(beside(wall, 1, 'ArrowUp')).toBeUndefined();
    expect(beside(wall, 5, 'ArrowDown')).toBeUndefined();
    expect(beside(wall, 7, 'ArrowRight')).toBeUndefined();
  });

  it('finds the card that moved up beside the one before an open card', () => {
    // 0 2 / 1 1 / 3 4 / 5 6 / 7 8
    const layout = { count: 9, columns: 2, open: 1 };
    expect(beside(layout, 0, 'ArrowRight')).toBe(2);
    expect(beside(layout, 2, 'ArrowLeft')).toBe(0);
    expect(beside(layout, 0, 'ArrowLeft', true)).toBe(2);
    expect(beside(layout, 2, 'ArrowDown')).toBe(1);
    expect(beside(layout, 4, 'ArrowUp')).toBe(1);
  });

  it('leads from a card with a row of its own to the cards around it', () => {
    const layout = { count: 9, columns: 2, open: 1 };
    expect(ARROWS.map((key) => beside(layout, 1, key))).toEqual([0, 3, 3, 2]);
    expect(ARROWS.map((key) => beside(layout, 1, key, true))).toEqual([
      0, 2, 3, 3,
    ]);
  });

  it('passes a place that is empty', () => {
    // 0 1 / 2 - / 3 3
    expect(beside({ count: 4, columns: 2, open: 3 }, 1, 'ArrowDown')).toBe(3);
  });

  it('moves only up and down in one column', () => {
    expect(
      ARROWS.map((key) => beside({ count: 3, columns: 1, open: 1 }, 1, key)),
    ).toEqual([0, undefined, 2, undefined]);
  });

  it.each([1, 2, 3])(
    'reaches every card from every other in %i columns, whether one is open or not',
    (columns) => {
      for (let count = 1; count <= 12; count += 1) {
        for (const opens of [false, true]) {
          for (let start = 0; start < count; start += 1) {
            const reached = new Set([start]);
            // A set also visits what is added while it is being visited.
            for (const card of reached) {
              // While a card is open, each key opens the card that it leads to.
              const layout = { count, columns, open: opens ? card : null };
              for (const key of ARROWS) {
                const next = beside(layout, card, key);
                if (next !== undefined) reached.add(next);
              }
            }
            expect(reached.size, `${count} cards from ${start}`).toBe(count);
          }
        }
      }
    },
  );
});
