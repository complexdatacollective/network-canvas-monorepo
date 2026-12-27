import { describe, expect, it } from 'vitest';

import {
  declaredTranslationText,
  type ProtocolLocalization,
  resolveDeclaredTranslation,
  resolveTranslation,
  translationText,
} from '../localizedText.ts';

const ENGLISH_AND_FRENCH: ProtocolLocalization = {
  defaultLocale: 'en',
  locales: ['en', 'fr'],
};

describe('translationText', () => {
  it('reads the text of exactly the language asked for, without fallback', () => {
    expect(translationText({ en: 'Yes', fr: 'Oui' }, 'fr')).toBe('Oui');
    expect(translationText({ en: 'Yes' }, 'fr')).toBe('');
    expect(translationText(undefined, 'en')).toBe('');
  });
});

describe('resolveDeclaredTranslation', () => {
  it('resolves to the default language, with the language it found', () => {
    expect(
      resolveDeclaredTranslation({ en: 'Yes', fr: 'Oui' }, ENGLISH_AND_FRENCH),
    ).toMatchObject({ text: 'Yes', lang: 'en' });
  });

  it('falls back as the interview does from a language with no translation', () => {
    expect(
      resolveDeclaredTranslation({ en: 'Yes' }, ENGLISH_AND_FRENCH, 'fr'),
    ).toMatchObject({ text: 'Yes', lang: 'en' });
  });

  // A draft may hold a translation only in a language the protocol does not
  // declare, which validation has not yet refused.
  it('reads a string with no declared translation as absent', () => {
    expect(
      resolveDeclaredTranslation({ de: 'Ja' }, ENGLISH_AND_FRENCH),
    ).toBeUndefined();
    expect(declaredTranslationText({ de: 'Ja' }, ENGLISH_AND_FRENCH)).toBe('');
  });

  it('reads every string as absent while the languages are unknown', () => {
    expect(
      resolveDeclaredTranslation({ en: 'Yes' }, undefined),
    ).toBeUndefined();
  });
});

describe('resolveTranslation', () => {
  it('resolves a declared translation with its language and direction', () => {
    expect(
      resolveTranslation({ en: 'Yes', fr: 'Oui' }, ENGLISH_AND_FRENCH, 'fr'),
    ).toEqual({ text: 'Oui', lang: 'fr', dir: 'ltr', matchedBy: 'selected' });
  });

  // Where `resolveDeclaredTranslation` reads absent, a preview shows the first
  // translation rather than nothing.
  it('lets the first translation stand in where none is declared', () => {
    expect(resolveTranslation({ de: 'Ja' }, ENGLISH_AND_FRENCH, 'en')).toEqual({
      text: 'Ja',
    });
    expect(resolveTranslation({ de: 'Ja' }, undefined, undefined)).toEqual({
      text: 'Ja',
    });
  });

  it('is empty for a string with no translation', () => {
    expect(resolveTranslation({}, ENGLISH_AND_FRENCH, 'en')).toEqual({
      text: '',
    });
  });
});
