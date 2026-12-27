import { describe, expect, it } from 'vitest';

import {
  cardBeside,
  covers,
  homeCell,
  lowerCorners,
  openBlock,
  placeCards,
  wallShape,
  wideCards,
  keepInView,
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

/** The cells that the card at `index` lies over while it is open. */
const cellsUnder = (count: number, index: number, rows = 2) => {
  const wall = wallShape(count);
  const block = openBlock(index, wall, rows);
  return Array.from({ length: wall.columns * wall.rows }, (_, cell) => cell)
    .filter((cell) => covers(block, homeCell(cell, wall.columns)))
    .join(' ');
};

describe('openBlock', () => {
  it.each([
    [0, '0 1 3 4'],
    [1, '1 2 4 5'],
    [2, '1 2 4 5'],
    [3, '3 4 6 7'],
    [4, '4 5 7 8'],
    [5, '4 5 7 8'],
    [6, '3 4 6 7'],
    [7, '4 5 7 8'],
    [8, '4 5 7 8'],
  ])('lays card %i of nine over the cells %s', (index, cells) => {
    expect(cellsUnder(9, index)).toBe(cells);
  });

  it.each([
    [1, ['0']],
    [2, ['0 1', '0 1']],
    [3, ['0 1 2 3', '0 1 2 3', '0 1 2 3']],
    [5, ['0 1 3 4', '1 2 4 5', '1 2 4 5', '0 1 3 4', '1 2 4 5']],
  ])('stays on a wall of %i cards', (count, blocks) => {
    expect(blocks).toHaveLength(count);
    expect(blocks.map((_, index) => cellsUnder(count, index))).toEqual(blocks);
  });

  it('grows towards the middle of four rows', () => {
    expect([0, 3, 6, 9].map((index) => cellsUnder(10, index))).toEqual([
      '0 1 3 4',
      '3 4 6 7',
      '3 4 6 7',
      '6 7 9 10',
    ]);
  });

  it('takes the whole height of two columns when it is given all the rows', () => {
    expect(cellsUnder(9, 0, 3)).toBe('0 1 3 4 6 7');
    expect(cellsUnder(9, 5, 3)).toBe('1 2 4 5 7 8');
  });

  it('always lies over the card’s own cell', () => {
    for (let count = 1; count <= 12; count += 1) {
      for (let index = 0; index < count; index += 1) {
        expect(cellsUnder(count, index).split(' ')).toContain(String(index));
      }
    }
  });
});

describe('lowerCorners', () => {
  const corners = (count: number, index: number) =>
    lowerCorners(homeCell(index, wallShape(count).columns), wallShape(count));

  it('finds the corners of a full wall, and leaves a gap without one', () => {
    expect([5, 6, 7, 8].map((index) => corners(9, index))).toEqual([
      { start: false, end: false },
      { start: true, end: false },
      { start: false, end: false },
      { start: false, end: true },
    ]);
    expect(corners(5, 4)).toEqual({ start: false, end: false });
  });

  it('finds the corners that an open card reaches', () => {
    const wall = wallShape(9);
    const open = (index: number) =>
      lowerCorners(openBlock(index, wall, 2), wall);
    expect(open(0)).toEqual({ start: false, end: false });
    expect(open(3)).toEqual({ start: true, end: false });
    expect(open(4)).toEqual({ start: false, end: true });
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

describe('keepInView', () => {
  /** Where the card is drawn, after the wall has been scrolled. */
  const drawnInView = (
    card: { top: number; height: number },
    view: { top: number; height: number },
  ) => {
    const { cutTop, cutBottom, scrollTop } = keepInView(card, view);
    return {
      top: card.top + cutTop - scrollTop,
      height: card.height - cutTop - cutBottom,
      scrollTop,
    };
  };

  it.each([0, 20, 51])(
    'fills the view with a card that is too high, scrolled by %i',
    (top) => {
      expect(
        drawnInView({ top: 0, height: 416 }, { top, height: 365 }),
      ).toEqual({
        top: 0,
        height: 365,
        scrollTop: top,
      });
    },
  );

  it.each([
    { name: 'above', top: 144, from: 200, to: 144, at: 0 },
    { name: 'below', top: 144, from: 0, to: 44, at: 100 },
    { name: 'in', top: 144, from: 100, to: 100, at: 44 },
  ])('shows all of a card that is $name the view', ({ top, from, to, at }) => {
    expect(
      drawnInView({ top, height: 272 }, { top: from, height: 372 }),
    ).toEqual({
      top: at,
      height: 272,
      scrollTop: to,
    });
  });
});
