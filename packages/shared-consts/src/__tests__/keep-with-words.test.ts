import { describe, expect, it } from 'vitest';

import { keepWithWords } from '../keep-with-words.ts';

type Piece = string | { value: string };

const read = {
  text: (piece: Piece) => (typeof piece === 'string' ? piece : undefined),
  kept: (piece: Piece) => typeof piece !== 'string',
  slice: (_piece: Piece, text: string): Piece => text,
};

/** The runs, each written out with `[` `]` around a run kept together. */
const written = (pieces: readonly Piece[]) =>
  keepWithWords(pieces, read)
    .map(({ together, pieces: run }) => {
      const words = run
        .map((piece) =>
          typeof piece === 'string' ? piece : `<${piece.value}>`,
        )
        .join('');
      return together ? `[${words}]` : words;
    })
    .join('');

describe('keepWithWords', () => {
  it('keeps a value with the word on either side, and nothing more', () => {
    expect(
      written([
        'Thanks for coming back to the study, ',
        { value: 'name' },
        ' and welcome',
      ]),
    ).toBe('Thanks for coming back to the [study, <name> and] welcome');
  });

  it('keeps values one word apart in one run', () => {
    expect(
      written([{ value: 'a' }, ' and ', { value: 'b' }, ' are friends']),
    ).toBe('[<a> and <b> are] friends');
  });

  it('keeps a value with words written right against it', () => {
    expect(written(['Hello (', { value: 'name' }, ')!'])).toBe(
      'Hello [(<name>)!]',
    );
  });

  it('leaves words that are not beside a value as they are', () => {
    expect(written(['Just words here'])).toBe('Just words here');
    expect(written([])).toBe('');
  });

  it('stops at a piece drawn whole that is not a value', () => {
    const pieces: (string | { value: string } | { element: string })[] = [
      'one ',
      { element: 'bold' },
      { value: 'v' },
      ' two three',
    ];
    const runs = keepWithWords(pieces, {
      text: (piece) => (typeof piece === 'string' ? piece : undefined),
      kept: (piece) => typeof piece === 'object' && 'value' in piece,
      slice: (_piece, text) => text,
    });
    expect(runs).toEqual([
      { together: false, pieces: ['one ', { element: 'bold' }] },
      { together: true, pieces: [{ value: 'v' }, ' two'] },
      { together: false, pieces: [' three'] },
    ]);
  });
});
