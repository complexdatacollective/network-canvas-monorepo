import { expect, it } from 'vitest';

import { importFailureText } from '../importFailureText.ts';

const coded = (code: string) =>
  Object.assign(new Error('internal words'), { code });

it.each([
  ['NETWORK_EMPTY', 'empty'],
  ['VARIABLE_NAME', 'names'],
  ['DUPLICATE_COLUMN', 'duplicateColumns'],
  ['COLUMN_MISMATCHED', 'columns'],
  ['UNSUPPORTED_TYPE', 'unsupported'],
  ['REPLACEMENT_TYPE_MISMATCH', 'replacementType'],
])('explains %s', (code, message) => {
  expect(importFailureText(coded(code))).toMatchObject({
    code,
    message: { id: `protocolBuilder.resourceImport.${message}` },
    detail: 'internal words',
  });
});

it.each([coded('toString'), new Error('internal words'), 'thrown words'])(
  'keeps the words of an unknown failure out of the message',
  (error) => {
    const { message } = importFailureText(error);
    expect(message.id).toBe('protocolBuilder.resourceImport.generic');
    expect(message.defaultMessage).not.toContain('words');
  },
);
