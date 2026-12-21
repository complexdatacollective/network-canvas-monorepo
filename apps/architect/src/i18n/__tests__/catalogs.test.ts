import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  blockingIssues,
  checkCatalogFreshness,
  checkCatalogLoaders,
  checkFullLocale,
  checkOverrideLocale,
  collectSourceFiles,
  extractMessages,
  readTranslationSources,
  type ExtractedCatalog,
} from '@codaco/app-i18n/catalog-guards';
import { ecosystemLocales } from '@codaco/app-i18n/locales';

import ar from '../../locales/ar.json';
import { architectCatalogLoaders } from '../../locales/catalogs';
import fr from '../../locales/fr.json';
import ptBR from '../../locales/pt-BR.json';
import { architectProductionLocales } from '../locales';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '../..');
const en = JSON.parse(
  readFileSync(join(srcDir, 'locales/en.json'), 'utf8'),
) as ExtractedCatalog;
const es = JSON.parse(
  readFileSync(join(srcDir, 'locales/es.json'), 'utf8'),
) as Record<string, string>;
const zhHans = JSON.parse(
  readFileSync(join(srcDir, 'locales/zh-Hans.json'), 'utf8'),
) as Record<string, string>;
const zhHant = JSON.parse(
  readFileSync(join(srcDir, 'locales/zh-Hant.json'), 'utf8'),
) as Record<string, string>;
const de: Record<string, string> = JSON.parse(
  readFileSync(join(srcDir, 'locales/de.json'), 'utf8'),
);
const nl = JSON.parse(
  readFileSync(join(srcDir, 'locales/nl.json'), 'utf8'),
) as Record<string, string>;
const italian = JSON.parse(
  readFileSync(join(srcDir, 'locales/it.json'), 'utf8'),
) as Record<string, string>;
const enGb = JSON.parse(
  readFileSync(join(srcDir, 'locales/en-GB.json'), 'utf8'),
) as Record<string, string>;
const localesDir = join(srcDir, 'locales');
const esSources = readTranslationSources(localesDir, 'es');
const zhHansSources = readTranslationSources(localesDir, 'zh-Hans');
const zhHantSources = readTranslationSources(localesDir, 'zh-Hant');
const deSources = readTranslationSources(localesDir, 'de');
const nlSources = readTranslationSources(localesDir, 'nl');
const ptBRSources = readTranslationSources(localesDir, 'pt-BR');
const italianSources = readTranslationSources(localesDir, 'it');
const frSources = readTranslationSources(localesDir, 'fr');
const arSources = readTranslationSources(localesDir, 'ar');
const enGbSources = readTranslationSources(localesDir, 'en-GB');

describe('Architect catalog contract', () => {
  it('keeps the extraction fresh, namespaced, and documented', async () => {
    const extracted = await extractMessages(collectSourceFiles(srcDir));
    expect(checkCatalogFreshness(en, extracted)).toEqual([]);
    // A smoke check that extraction actually walked the tree, not a bound on
    // the catalog: 848 ids at the time this was set, down from the 1,140 of
    // the app before it handed its stage editors to @codaco/protocol-builder.
    // A floor a real extraction clears with room, and an empty or half-walked
    // one cannot.
    expect(Object.keys(extracted).length).toBeGreaterThan(800);
    for (const [id, entry] of Object.entries(extracted)) {
      expect(id).toMatch(/^architect\./);
      expect(entry.defaultMessage.trim()).not.toBe('');
      expect(entry.description?.trim()).toBeTruthy();
    }
  }, 120_000);
  it('ships every full locale complete, and the sparse British English overrides reviewed, with identical ICU arguments and rich tags', () => {
    expect(blockingIssues(checkFullLocale(en, es, esSources))).toEqual([]);
    expect(blockingIssues(checkFullLocale(en, zhHans, zhHansSources))).toEqual(
      [],
    );
    expect(blockingIssues(checkFullLocale(en, zhHant, zhHantSources))).toEqual(
      [],
    );
    expect(blockingIssues(checkFullLocale(en, de, deSources))).toEqual([]);
    expect(blockingIssues(checkFullLocale(en, nl, nlSources))).toEqual([]);
    expect(blockingIssues(checkFullLocale(en, ptBR, ptBRSources))).toEqual([]);
    expect(
      blockingIssues(checkFullLocale(en, italian, italianSources)),
    ).toEqual([]);
    expect(blockingIssues(checkFullLocale(en, fr, frSources))).toEqual([]);
    expect(blockingIssues(checkFullLocale(en, ar, arSources))).toEqual([]);
    expect(blockingIssues(checkOverrideLocale(en, enGb, enGbSources))).toEqual(
      [],
    );
  });
  it('keeps the selectable production set inside the shared ecosystem', () => {
    expect(architectProductionLocales.map((x) => x.locale)).toEqual([
      'en',
      'en-GB',
      'es',
      'zh-Hans',
      'zh-Hant',
      'de',
      'nl',
      'pt-BR',
      'it',
      'fr',
      'ar',
    ]);
    const supported = new Set(ecosystemLocales.map((x) => x.locale));
    expect(
      architectProductionLocales.filter((x) => !supported.has(x.locale)),
    ).toEqual([]);
  });
  it('loads each locale from its own committed catalog', async () => {
    expect(
      await checkCatalogLoaders(localesDir, architectCatalogLoaders),
    ).toEqual([]);
  });
  it('detects a removed Spanish message and an altered ICU argument', () => {
    // Derived rather than named, for the reason given in the next test.
    const removed = Object.keys(es).find((key) => en[key] !== undefined);
    expect(removed).toBeDefined();
    const incomplete = { ...es };
    delete incomplete[removed!];
    expect(
      checkFullLocale(en, incomplete, esSources).pending.some((x) =>
        x.includes(removed!),
      ),
    ).toBe(true);
    // A translation stamped from today's English whose argument was renamed:
    // a defect in the catalog, so it fails every pull request.
    const withArgument = Object.keys(es).find(
      (key) =>
        en[key]?.defaultMessage.includes('{') &&
        esSources[key] === en[key]?.defaultMessage,
    );
    if (!withArgument)
      throw new Error('The fixture needs one current message with an argument');
    const corrupt = { ...es, [withArgument]: 'Etapa {incorrect}' };
    expect(checkFullLocale(en, corrupt, esSources).problems).toContain(
      `token mismatch: ${withArgument}`,
    );
  });
  it('detects a Spanish message whose English has since been reworded', () => {
    // The failure the other two cannot see. Spanish that was translated from
    // one English sentence and left alone while the English changed to say
    // something else is complete, token-faithful and nonblank — and wrong on
    // screen. Rewording the recorded source stands in for the English edit.
    // Derived rather than named: a hardcoded id makes this test fail the next
    // time that message is renamed, which is a fact about the fixture and not
    // about the guard. It broke exactly that way once already.
    const id = Object.keys(esSources).find((key) => en[key] !== undefined);
    if (!id) throw new Error('The fixture needs one translated, recorded id');
    expect(en[id]?.defaultMessage).toBeTruthy();
    const issues = checkFullLocale(en, es, {
      ...esSources,
      [id]: 'Your protocol was not downloaded: {assetList}.',
    }).pending.filter((issue) => issue.includes(id));
    expect(issues).toHaveLength(1);
    // The reader is told which English sentence the Spanish was made from and
    // which one it now has to say, because the two together are what decides
    // whether re-stamping or re-translating is the right fix.
    expect(issues[0]).toContain('"Your protocol was not downloaded');
    expect(issues[0]).toContain(en[id]?.defaultMessage ?? '');
  });
  it('detects a Spanish message with no record of the English behind it', () => {
    // Derived rather than named, for the reason given above: a hardcoded id
    // makes this test fail the next time that message is renamed or removed.
    const id = Object.keys(esSources).find((key) => en[key] !== undefined);
    if (!id) throw new Error('The fixture needs one translated, recorded id');
    const { [id]: _unrecorded, ...missing } = esSources;
    expect(
      checkFullLocale(en, es, missing).pending.filter((issue) =>
        issue.includes(id),
      ),
    ).toEqual([`no recorded English source: ${id}`]);
  });
});
