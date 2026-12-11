import { describe, expect, it } from 'vitest';

import {
  attributeOfType,
  attributeOfTypes,
} from '../variables/attribute-type-phrase.ts';

describe('attribute types named in a sentence that a researcher reads', () => {
  it('uses the words that Architect labels the types with, not their ids', () => {
    expect(attributeOfType('datetime')).toBe('a date attribute');
    expect(attributeOfType('boolean')).toBe('a Boolean attribute');
    expect(attributeOfType('ordinal')).toBe('an ordinal attribute');
    expect(attributeOfType('text')).toBe('a text attribute');
  });

  it('lists several types with one article and "or"', () => {
    expect(attributeOfTypes(['number', 'datetime', 'scalar'])).toBe(
      'a number, date or scalar attribute',
    );
    expect(attributeOfTypes(['ordinal', 'boolean'])).toBe(
      'an ordinal or Boolean attribute',
    );
    expect(attributeOfTypes(['boolean'])).toBe('a Boolean attribute');
  });
});
