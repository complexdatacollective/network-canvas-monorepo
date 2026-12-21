import type { LocalizationDeclaration } from '@codaco/protocol-validation';

const ENGLISH: LocalizationDeclaration = {
  defaultLocale: 'en',
  locales: ['en'],
};

/**
 * What a host passes the export of an English-only protocol of the current
 * schema besides its codebook: its languages.
 */
export const currentProtocolLanguages = {
  localization: ENGLISH,
};
