import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';

import {
  quotedAttributeList,
  quotedAttributeMessage,
} from '../quotedAttribute.ts';

const spanish = createAppIntl({
  locale: 'es',
  messages: { [quotedAttributeMessage.id]: '«{attribute}»' },
});

describe('a list of attributes in quotation marks', () => {
  it('quotes and joins the names as the language does', () => {
    expect(
      quotedAttributeList(createAppIntl({ locale: 'en' }), ['age', 'gender']),
    ).toBe('“age” and “gender”');
    expect(quotedAttributeList(spanish, ['edad', 'nombre'])).toBe(
      '«edad» y «nombre»',
    );
  });

  // Spanish writes "e" for "y" before an /i/ sound: the name's sound, not
  // its quotation mark's.
  it('chooses the words that join the list by the names, not their quotation marks', () => {
    expect(quotedAttributeList(spanish, ['edad', 'ingresos'])).toBe(
      '«edad» e «ingresos»',
    );
    expect(quotedAttributeList(spanish, ['edad', 'hijos'])).toBe(
      '«edad» e «hijos»',
    );
  });
});
