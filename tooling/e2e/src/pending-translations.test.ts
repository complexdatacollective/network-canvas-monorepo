import { describe, expect, it } from 'vitest';

import { textsOf } from './pending-translations.ts';

describe('the texts that a message can be drawn as', () => {
  it('gives fixed wording as it is', () => {
    expect(textsOf('Stage type')).toEqual(['Stage type']);
  });

  it('gives each form of a count', () => {
    expect(
      textsOf('{n, plural, =0 {No issues} one {# issue} other {# issues}}'),
    ).toEqual(['No issues', '# issue', '# issues']);
  });

  it.each([
    'Delete {name}',
    'Read the <link>guide</link>',
    '{n, plural, one {# issue} other {# issues}} in {name}',
    '{n, plural, one {# issue in {name}} other {# issues}}',
  ])('gives nothing for %s', (message) => {
    expect(textsOf(message)).toEqual([]);
  });
});
