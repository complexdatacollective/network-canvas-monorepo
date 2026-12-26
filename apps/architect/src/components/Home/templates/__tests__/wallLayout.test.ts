import { describe, expect, it } from 'vitest';

import {
  cardBeside,
  cardMode,
  lowerCorner,
  wallShape,
  wallTracks,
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

describe('cardBeside', () => {
  const beside = (index: number, key: string, rightToLeft = false) =>
    cardBeside({ index, key, columns: 3, count: 8, rightToLeft });

  it('follows the layout on the screen', () => {
    expect(beside(4, 'ArrowRight')).toBe(5);
    expect(beside(4, 'ArrowLeft')).toBe(3);
    expect(beside(4, 'ArrowUp')).toBe(1);
    expect(beside(4, 'ArrowDown')).toBe(7);
    expect(beside(4, 'ArrowRight', true)).toBe(3);
    expect(beside(4, 'ArrowLeft', true)).toBe(5);
  });

  it('stops at the edges', () => {
    expect(beside(2, 'ArrowRight')).toBeUndefined();
    expect(beside(3, 'ArrowLeft')).toBeUndefined();
    expect(beside(1, 'ArrowUp')).toBeUndefined();
    expect(beside(5, 'ArrowDown')).toBeUndefined();
    expect(beside(7, 'ArrowRight')).toBeUndefined();
  });
});
