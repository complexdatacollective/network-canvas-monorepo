import { describe, expect, it } from 'vitest';

import { messagePattern } from './pending-translations.ts';

/** What the pattern of a message matches as its values, or null for no match. */
const valuesIn = (message: string, shown: string) =>
  new RegExp(`^(?:${messagePattern(message)})$`, 'su').exec(shown)?.slice(1) ??
  null;

describe('the pattern of a message', () => {
  it('matches fixed wording, and only the whole of it', () => {
    expect(valuesIn('Stage type (new)', 'Stage type (new)')).toEqual([]);
    expect(valuesIn('Stage type', 'Stage types')).toBeNull();
    expect(valuesIn('Stage type', 'type')).toBeNull();
  });

  it('matches each form of a count, with a number in any digits', () => {
    const message =
      '{n, plural, =0 {No issues} one {# issue} other {# issues}}';
    for (const shown of ['No issues', '1 issue', '1,200 issues', '١٢ issues']) {
      expect(valuesIn(message, shown), shown).toEqual([]);
    }
    expect(valuesIn(message, 'some issues')).toBeNull();
  });

  it('gives the values of a message in groups, for the audit to check', () => {
    expect(valuesIn('Delete {name}', 'Delete Family study')).toEqual([
      'Family study',
    ]);
    expect(
      valuesIn(
        '{n, plural, one {# issue} other {# issues}} in {name}',
        '3 issues in A',
      ),
    ).toEqual(['A']);
  });

  it('matches the wording inside a tag', () => {
    expect(valuesIn('Read the <link>guide</link>', 'Read the guide')).toEqual(
      [],
    );
  });
});
