import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { blockingIssues } from '@codaco/app-i18n/catalog-guards';
import { defaultLocale, locales } from '~/lib/i18n/locales';
import { gitBlobId, writeTranslatedFrom } from '~/lib/i18n/localizedContent';
import { checkSiteLocale } from '~/lib/i18n/translations';

const websiteRoot = join(import.meta.dirname, '..', '..');

// Ordinary pull requests change only the English, so translation work left
// pending fails only the release check, which sets
// REQUIRE_COMPLETE_TRANSLATIONS=true. See "Translations" in RELEASING.md.
describe('translations of the website', () => {
  it.each(locales.filter((locale) => locale !== defaultLocale))(
    'matches the English in %s',
    async (locale) => {
      expect(
        blockingIssues(await checkSiteLocale(websiteRoot, locale)),
      ).toEqual([]);
    },
  );
});

describe('checkSiteLocale', () => {
  let root: string;

  const write = async (path: string, content: string) => {
    await writeFile(join(root, path), content);
  };
  const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

  const englishUpdate = '# Fresco 3.0\n\nA new release.\n';
  const spanishUpdate = '# Fresco 3.0\n\nUna nueva versión.\n';
  const publicationsHeader =
    'id,title_en,title_es,source_en,source_es,authors,href,year\n';

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'networkcanvas-translations-'));
    await mkdir(join(root, 'messages'));
    await mkdir(join(root, 'content', 'updates'), { recursive: true });
    await mkdir(join(root, 'content', 'translated-from'));

    // A site whose Spanish translation is complete and stamped.
    await write(
      'messages/en.json',
      json({ Hero: { headline: 'Hello {name}', cta: 'Get <b>started</b>' } }),
    );
    await write(
      'messages/es.json',
      json({ Hero: { headline: 'Hola {name}', cta: 'Empieza <b>ya</b>' } }),
    );
    await write(
      'messages/es.source.json',
      json({
        'Hero.headline': 'Hello {name}',
        'Hero.cta': 'Get <b>started</b>',
      }),
    );
    await write(
      'content/updates.csv',
      'id,date,prominence,link\nfresco,2026-01-05,normal,\n',
    );
    await write('content/updates/fresco.en-US.md', englishUpdate);
    await write(
      'content/updates/fresco.es.md',
      writeTranslatedFrom(spanishUpdate, gitBlobId(englishUpdate)),
    );
    await write(
      'content/publications.csv',
      `${publicationsHeader}p1,A paper,Un artículo,A journal,Una revista,Author,https://example.com,2024\n`,
    );
    await write('content/grants.csv', 'id\n');
    await write('content/core-team.csv', 'id\n');
    await write(
      'content/translated-from/es.json',
      json({
        'publications.csv': { p1: { title: 'A paper', source: 'A journal' } },
      }),
    );
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('finds nothing in a complete, stamped translation', async () => {
    await expect(checkSiteLocale(root, 'es')).resolves.toEqual({
      problems: [],
      pending: [],
    });
  });

  it('leaves English-only edits pending until the release check', async () => {
    // A new message, a reworded message, a reworded update, a new update, a
    // reworded CSV cell and a new CSV row, all in English only.
    await write(
      'messages/en.json',
      json({
        Hero: { headline: 'Hi {name}', cta: 'Get <b>started</b>', new: 'New' },
      }),
    );
    await write(
      'content/updates/fresco.en-US.md',
      '# Fresco 3.0\n\nOut now.\n',
    );
    await write(
      'content/updates.csv',
      'id,date,prominence,link\nfresco,2026-01-05,normal,\nstudio,2026-02-01,mini,\n',
    );
    await write('content/updates/studio.en-US.md', '# Studio\n');
    await write(
      'content/publications.csv',
      `${publicationsHeader}p1,A paper,Un artículo,A new journal,Una revista,Author,https://example.com,2024\np2,Another paper,,A journal,,Author,https://example.com,2025\n`,
    );

    const check = await checkSiteLocale(root, 'es');

    expect(check.problems).toEqual([]);
    expect(check.pending).toEqual([
      'messages/es.json: untranslated id: Hero.new',
      expect.stringContaining(
        'messages/es.json: translated from older English: Hero.headline',
      ),
      expect.stringContaining(
        'content/updates/fresco.es.md: translated from older English',
      ),
      'content/updates/studio.es.md: missing translation',
      expect.stringContaining(
        'content/publications.csv: p1: source_es: translated from older English',
      ),
      'content/publications.csv: p2: title_es: missing translation',
      'content/publications.csv: p2: source_es: missing translation',
    ]);
    expect(blockingIssues(check, false)).toEqual([]);
    expect(blockingIssues(check, true)).toEqual(
      check.pending.map((issue) => `translation needed: ${issue}`),
    );
  });

  it('leaves translations of removed English pending', async () => {
    await write(
      'messages/en.json',
      json({ Hero: { headline: 'Hello {name}' } }),
    );
    await write(
      'content/updates.csv',
      'id,date,prominence,link\nstudio,2026-02-01,mini,\n',
    );
    await write('content/updates/studio.en-US.md', '# Studio\n');
    await write(
      'content/updates/studio.es.md',
      writeTranslatedFrom('# Studio\n', gitBlobId('# Studio\n')),
    );
    await write('content/publications.csv', publicationsHeader);

    const check = await checkSiteLocale(root, 'es');

    expect(check.problems).toEqual([]);
    expect(check.pending).toEqual([
      'messages/es.json: unknown id: Hero.cta',
      'content/updates/fresco.es.md: translates an update that updates.csv no longer has',
      'content/translated-from/es.json: publications.csv: p1: records English for a row that no longer exists',
    ]);
  });

  it('leaves unrecorded translations pending', async () => {
    await write('messages/es.source.json', json({}));
    await write('content/updates/fresco.es.md', spanishUpdate);
    await write('content/translated-from/es.json', json({}));

    const check = await checkSiteLocale(root, 'es');

    expect(check.problems).toEqual([]);
    expect(check.pending).toHaveLength(5);
  });

  it('reports defects in a translation on every pull request', async () => {
    await write(
      'messages/es.json',
      json({ Hero: { headline: 'Hola {nombre}', cta: '' } }),
    );
    await write(
      'content/updates/fresco.es.md',
      writeTranslatedFrom('Sin título\n', gitBlobId(englishUpdate)),
    );
    await write(
      'content/publications.csv',
      `${publicationsHeader}p1,A paper,,A journal,Una revista,Author,https://example.com,2024\n`,
    );

    const check = await checkSiteLocale(root, 'es');

    expect(check.pending).toEqual([]);
    expect(check.problems).toEqual([
      'messages/es.json: token mismatch: Hero.headline',
      'messages/es.json: blank translation: Hero.cta',
      'content/updates/fresco.es.md: title: must start with a "# " heading',
      'content/publications.csv: p1: title_es: is empty, but content/translated-from/es.json records the English it was translated from',
    ]);
    expect(blockingIssues(check, false)).toEqual(check.problems);
  });

  it('checks British English overrides as translations of the English', async () => {
    await write(
      'messages/en-GB.json',
      json({ Hero: { headline: 'Hello there {name}' } }),
    );
    await write(
      'messages/en-GB.source.json',
      json({ 'Hero.headline': 'Hello {name}' }),
    );
    await expect(checkSiteLocale(root, 'en-GB')).resolves.toEqual({
      problems: [],
      pending: [],
    });

    await write('messages/en.json', json({ Hero: { headline: 'Hi {name}' } }));
    const check = await checkSiteLocale(root, 'en-GB');

    expect(check.problems).toEqual([]);
    expect(check.pending).toEqual([
      expect.stringContaining(
        'messages/en-GB.json: translated from older English: Hero.headline',
      ),
    ]);
  });
});
