import { describe, expect, it } from 'vitest';

import {
  createAppIntl,
  FIRST_STRONG_ISOLATE as FSI,
  POP_DIRECTIONAL_ISOLATE as PDI,
  createMessageError,
} from '@codaco/app-i18n/messages';

import { enIntl, esIntl, readMessage } from '../../testing/i18n.ts';
import { quotedNameList, quotedNameListValue } from '../quotedNameList.ts';

/** A message that shows nothing but the list, so the list is all it reads. */ const quotedNameListValueMessage =
  (names: readonly (string | number)[]) =>
    createMessageError(
      { id: 'fixture.quotedNameList', defaultMessage: '{names}' },
      { names: quotedNameListValue(names) },
    );

describe('a list of quoted names', () => {
  it('quotes and joins the names as the language does', () => {
    expect(quotedNameList(enIntl, ['Family', 'Household'])).toBe(
      '"Family" and "Household"',
    );
    expect(quotedNameList(esIntl, ['Ana', 'Juan'])).toBe('«Ana» y «Juan»');
  });

  // Spanish writes "e" for "y" before an /i/ sound. The sound is the name's,
  // not its quotation mark's.
  it('chooses the words that join the list by the names, not their quotation marks', () => {
    expect(quotedNameList(esIntl, ['Ana', 'Isabel'])).toBe('«Ana» e «Isabel»');
    expect(quotedNameList(esIntl, ['Ana', 'Hilda'])).toBe('«Ana» e «Hilda»');
    expect(
      readMessage(quotedNameListValueMessage(['Ana', 'Isabel']), esIntl),
    ).toBe('«Ana» e «Isabel»');
    expect(
      readMessage(quotedNameListValueMessage(['Ana', 'Hilda']), esIntl),
    ).toBe('«Ana» e «Hilda»');
  });

  it('keeps the quotation marks outside a name written in the other direction', () => {
    expect(quotedNameList(enIntl, ['أصدقاء!', 'Ann'])).toBe(
      `"${FSI}أصدقاء!${PDI}" and "Ann"`,
    );
  });

  it('isolates each name on its own in a right-to-left interface', () => {
    const arabic = createAppIntl({ locale: 'ar' });
    const list = quotedNameList(arabic, ['team-b!', 'Wave 2']);

    expect(list).toContain(`${FSI}team-b!${PDI}`);
    expect(list).toContain(`${FSI}Wave 2${PDI}`);
  });

  it('reads the same once encoded, and leaves a number unquoted', () => {
    const encoded = (intl: typeof enIntl) =>
      readMessage(quotedNameListValueMessage(['Family', 3]), intl);

    expect(encoded(enIntl)).toBe('"Family" and 3');
    expect(encoded(esIntl)).toBe('«Family» y 3');
  });
});
