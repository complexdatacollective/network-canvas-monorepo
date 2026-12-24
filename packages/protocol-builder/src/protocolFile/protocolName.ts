import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * The most characters that a protocol's name may have, counted in graphemes.
 * It is a limit on what can be typed, and not a rule of the schema: a protocol
 * with a longer name still opens, and its name can still be made shorter.
 */
export const PROTOCOL_NAME_MAX_LENGTH = 100;

export const protocolNameMessages = defineMessages({
  tooLong: {
    id: 'protocolBuilder.protocolName.tooLong',
    defaultMessage: 'Protocol names are limited to {max, number} characters.',
    description:
      'Validation error shown under the protocol name field, in the new protocol dialog and when renaming a protocol, when the name is longer than the limit. max is the maximum number of characters.',
  },
});
