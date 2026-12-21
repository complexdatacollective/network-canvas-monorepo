import { parse } from '@formatjs/icu-messageformat-parser';
import { describe, expect, it } from 'vitest';

import {
  createAppIntl,
  createMessageError,
  defineMessage,
  FIRST_STRONG_ISOLATE as FSI,
  formatMessageError,
  messageErrorValues,
  POP_DIRECTIONAL_ISOLATE as PDI,
} from '../messages.ts';

const message = defineMessage({
  id: 'test.error.selected',
  defaultMessage:
    '{count, plural, one {Cannot save # record for {name}.} other {Cannot save # records for {name}.}}',
  description: 'Test submission refusal with a count and unchanged user data.',
});
const spanish =
  '{count, plural, one {No se puede guardar # registro de {name}.} other {No se pueden guardar # registros de {name}.}}';

describe('message errors across string result boundaries', () => {
  it('translates explicit nested labels and list items while preserving raw string values', () => {
    const label = defineMessage({
      id: 'test.error.attribute',
      defaultMessage: 'this attribute',
      description: 'Fallback attribute label for the nested error test.',
    });
    const summary = defineMessage({
      id: 'test.error.summary',
      defaultMessage: 'Fix {subject}: {variables}. Raw: {raw}',
      description:
        'Whole summary with a localized label, list and literal user data.',
    });
    const nested = createMessageError(label);
    const error = createMessageError(summary, {
      subject: { messageError: nested },
      variables: { list: ['<Ana>', { messageError: nested }] },
      raw: nested,
    });
    expect(formatMessageError(error, createAppIntl({ locale: 'en' }))).toBe(
      `Fix this attribute: <Ana> and this attribute. Raw: ${nested}`,
    );
    expect(
      formatMessageError(
        error,
        createAppIntl({
          locale: 'es',
          messages: {
            [label.id]: 'este atributo',
            [summary.id]: 'Corrige {subject}: {variables}. Literal: {raw}',
          },
        }),
      ),
    ).toBe(`Corrige este atributo: <Ana> y este atributo. Literal: ${nested}`);
  });
  it('formats a transported list in the current language', () => {
    const listMessage = defineMessage({
      id: 'test.error.dependencies',
      defaultMessage: 'Missing dependencies: {dependencies}.',
      description:
        'Test whole error sentence with a list of unchanged identifiers.',
    });
    const error = createMessageError(listMessage, {
      dependencies: { list: ['node-a', 'node-b'] },
    });
    expect(formatMessageError(error, createAppIntl({ locale: 'en' }))).toBe(
      'Missing dependencies: node-a and node-b.',
    );
    expect(
      formatMessageError(
        error,
        createAppIntl({
          locale: 'es',
          messages: {
            [listMessage.id]: 'Dependencias ausentes: {dependencies}.',
          },
        }),
      ),
    ).toBe('Dependencias ausentes: node-a y node-b.');
  });
  it('isolates each item of a transported list on its own', () => {
    const listMessage = defineMessage({
      id: 'test.error.types',
      defaultMessage: 'Edge types {types} have no pair.',
      description: 'Test error sentence with a list of names.',
    });
    const quoted = defineMessage({
      id: 'test.error.quoted',
      defaultMessage: '"{name}"',
      description: 'Test name in quotation marks.',
    });
    const error = createMessageError(listMessage, {
      types: {
        list: [
          'أصدقاء!',
          'Ann',
          { messageError: createMessageError(quoted, { name: 'زملاء' }) },
        ],
      },
    });
    // Each name is isolated on its own, and the list as a whole is not
    // isolated again: its own words are English.
    expect(formatMessageError(error, createAppIntl({ locale: 'en' }))).toBe(
      `Edge types ${FSI}أصدقاء!${PDI}, Ann, and "${FSI}زملاء${PDI}" have no pair.`,
    );
  });

  it.each([message.defaultMessage, parse(message.defaultMessage)])(
    'retains source or production AST defaults without capturing a locale',
    (defaultMessage) => {
      const error = createMessageError(
        { ...message, defaultMessage },
        { count: 2, name: '<Ana>' },
      );
      expect(formatMessageError(error, createAppIntl({ locale: 'en' }))).toBe(
        'Cannot save 2 records for <Ana>.',
      );
      expect(
        formatMessageError(
          error,
          createAppIntl({ locale: 'es', messages: { [message.id]: spanish } }),
        ),
      ).toBe('No se pueden guardar 2 registros de <Ana>.');
      const one = createMessageError(
        { ...message, defaultMessage },
        { count: 1, name: 'Ana' },
      );
      expect(
        formatMessageError(
          one,
          createAppIntl({ locale: 'es', messages: { [message.id]: spanish } }),
        ),
      ).toBe('No se puede guardar 1 registro de Ana.');
    },
  );

  it.each([
    'Starting zoom must be between {min, number} and {max, number}.',
    'Recorded on {when, date} at {when, time}.',
  ])(
    'decodes a production AST default whose argument has no style: %s',
    (source) => {
      const error = createMessageError(
        { id: 'test.error.unstyled', defaultMessage: parse(source) },
        { min: 0, max: 22, when: 0 },
      );

      expect(error).toContain('"style":null');
      const decoded = formatMessageError(
        error,
        createAppIntl({ locale: 'en', timeZone: 'UTC' }),
      );
      expect(decoded).toBeDefined();
      expect(decoded).not.toContain('@codaco/app-i18n');
    },
  );

  it.each([
    'Plain diagnostic text',
    '@codaco/app-i18n/error/v1:invalid JSON',
    '@codaco/app-i18n/error/v1:null',
    '@codaco/app-i18n/error/v1:{"message":{"id":"test.bad","defaultMessage":[{"type":99}]},"values":{}}',
    '@codaco/app-i18n/error/v1:{"message":{"id":"test.bad","defaultMessage":"Bad {value}"},"values":{"value":{}}}',
  ])('leaves unrecognized or malformed text to its caller: %s', (error) => {
    expect(
      formatMessageError(error, createAppIntl({ locale: 'en' })),
    ).toBeUndefined();
  });

  it('rejects defaults or values that cannot honor the string transport contract', () => {
    expect(() => createMessageError({ id: 'test.missing' })).toThrow(
      'English defaults',
    );
    expect(() => createMessageError(message, { count: Number.NaN })).toThrow(
      'serializable',
    );
  });

  it('reads back the values an error was created with, and nothing from ordinary text', () => {
    const error = createMessageError(message, { count: 2, name: 'Ada' });

    expect(messageErrorValues(error)).toEqual({ count: 2, name: 'Ada' });
    expect(messageErrorValues('Cannot save.')).toBeUndefined();
  });
});
