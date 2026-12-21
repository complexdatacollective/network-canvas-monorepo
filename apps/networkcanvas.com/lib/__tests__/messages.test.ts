import { describe, expect, it } from 'vitest';

import { supportedLocales } from '~/lib/i18n/locales';
import { loadLocaleMessages } from '~/lib/i18n/messages';
import en from '~/messages/en.json';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function messageLeaves(value: unknown, prefix = ''): Array<[string, string]> {
  if (!isRecord(value)) {
    throw new Error(`Invalid message object at ${prefix}`);
  }

  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof child === 'string') return [[path, child]];
    if (isRecord(child)) return messageLeaves(child, path);
    throw new Error(`Invalid message value at ${path}`);
  });
}

describe('message catalogs', () => {
  it.each(
    supportedLocales.map(({ locale }) => [locale, loadLocaleMessages(locale)]),
  )('contains no blank %s messages', (_locale, messages) => {
    expect(
      messageLeaves(messages).every(([, text]) => text.trim().length > 0),
    ).toBe(true);
  });

  // An override whose English message was removed stays in en-GB.json until
  // the translation pass, which the translation guard (translations.test.ts)
  // reports as pending. Readers never see it, because the catalog is built on
  // the English keys.
  it('gives British English exactly the English messages', () => {
    expect(
      messageLeaves(loadLocaleMessages('en-GB'))
        .map(([key]) => key)
        .toSorted(),
    ).toEqual(
      messageLeaves(en)
        .map(([key]) => key)
        .toSorted(),
    );
  });

  it('inherits shared English messages and applies regional overrides', () => {
    const americanEnglish = new Map(messageLeaves(loadLocaleMessages('en-US')));
    const britishEnglish = new Map(messageLeaves(loadLocaleMessages('en-GB')));

    expect(britishEnglish.get('Hero.headline')).toBe(
      americanEnglish.get('Hero.headline'),
    );
    expect(americanEnglish.get('GetStarted.apps.fresco.description')).toContain(
      'centralized',
    );
    expect(britishEnglish.get('GetStarted.apps.fresco.description')).toContain(
      'centralised',
    );
    expect(
      americanEnglish.get('SummerUpdate.resources.documentation.heading'),
    ).toContain('organized');
    expect(
      britishEnglish.get('SummerUpdate.resources.documentation.heading'),
    ).toContain('organised');
    expect(
      americanEnglish.get('SummerUpdate.resources.documentation.description'),
    ).toContain('analyzing');
    expect(
      britishEnglish.get('SummerUpdate.resources.documentation.description'),
    ).toContain('analysing');
  });
});
