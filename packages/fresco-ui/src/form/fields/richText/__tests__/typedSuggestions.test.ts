import { describe, expect, it } from 'vitest';

import { typedInsertCommand } from '../typedSuggestions';

describe('typedInsertCommand', () => {
  it.each([
    ['/', '/'],
    ['/lo', '/lo'],
    ['/logic bl', '/logic bl'],
    ['/logic ', '/logic '],
    ['a /x', '/x'],
  ])('reads a command at the end of "%s"', (before, command) => {
    expect(typedInsertCommand(before)).toBe(command);
  });

  it.each(['/logic  b', 'a/x', 'http://a', '/a.b'])(
    'reads no command in "%s"',
    (before) => {
      expect(typedInsertCommand(before)).toBeUndefined();
    },
  );

  // A pattern that can split a run of letters into words in more than one way
  // backtracks exponentially here, and the test times out.
  it('gives up at once on a long word that ends in punctuation', () => {
    expect(typedInsertCommand(`/${'a'.repeat(5000)}.`)).toBeUndefined();
  });
});
