// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { blockingIssues } from '@codaco/app-i18n/catalog-guards';
import { locales } from '~/lib/i18n/locales';
import {
  checkTranslations,
  gitBlobId,
  labelSourcesPath,
  messageSourcesPath,
  readTranslatedFrom,
  writeTranslatedFrom,
} from '~/lib/i18n/translations';

const appRoot = join(__dirname, '..', '..');

describe('documentation translations', () => {
  // The guard. Every pull request must leave the translations free of
  // problems. The release pull request (REQUIRE_COMPLETE_TRANSLATIONS=true)
  // must also leave no translation work pending: every translation matches
  // today's English, and every published language is complete. A failure
  // lists each file and what to do about it; see translation/README.md.
  it('have no problems, and no pending work when complete translations are required', () => {
    expect(
      blockingIssues(checkTranslations({ root: appRoot, published: locales })),
    ).toEqual([]);
  });
});

describe('gitBlobId', () => {
  it('matches git hash-object', () => {
    const dir = mkdtempSync(join(tmpdir(), 'blob-'));
    const file = join(dir, 'page.en.mdx');
    const content = '---\ntitle: Ünïcode\n---\n\nBody\n';
    writeFileSync(file, content);
    const expected = execFileSync('git', ['hash-object', file], {
      encoding: 'utf-8',
    }).trim();
    rmSync(dir, { recursive: true });
    expect(gitBlobId(content)).toBe(expected);
  });

  it('gives a CRLF checkout the id of the LF content git stores', () => {
    expect(gitBlobId('a\r\nb\r\n')).toBe(gitBlobId('a\nb\n'));
  });
});

describe('translatedFrom frontmatter', () => {
  const page = '---\ntitle: Título\nnavOrder: 2\n---\n\nCuerpo\n';

  it('adds the field without touching the rest of the page', () => {
    const stamped = writeTranslatedFrom(page, 'abc123');
    expect(stamped).toBe(
      '---\ntitle: Título\nnavOrder: 2\ntranslatedFrom: abc123\n---\n\nCuerpo\n',
    );
    expect(readTranslatedFrom(stamped)).toBe('abc123');
  });

  it('replaces an existing value', () => {
    const restamped = writeTranslatedFrom(
      writeTranslatedFrom(page, 'old'),
      'new',
    );
    expect(readTranslatedFrom(restamped)).toBe('new');
    expect(restamped.match(/translatedFrom/g)).toHaveLength(1);
  });

  it('reads nothing from a page without the field', () => {
    expect(readTranslatedFrom(page)).toBeUndefined();
    expect(readTranslatedFrom('No frontmatter, translatedFrom: x')).toBe(
      undefined,
    );
  });
});

describe('checkTranslations', () => {
  let root: string;
  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  const english = '---\ntitle: Intro\n---\n\nHello\n';
  const check = (published: string[] = ['en']) =>
    checkTranslations({ root, published });
  // Only translation work: a pull request that changes the English passes.
  const onlyPending = (pending: unknown[]) => ({ problems: [], pending });
  const stampedSpanish = () =>
    write(
      'docs/start/intro.es.mdx',
      writeTranslatedFrom(
        '---\ntitle: Intro\n---\n\nHola\n',
        gitBlobId(english),
      ),
    );

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'docs-i18n-'));
    write('docs/start/intro.en.mdx', english);
    write(
      'docs/start/metadata.json',
      JSON.stringify({
        type: 'section',
        localeLabels: { en: 'Start' },
        localeIndexFiles: { en: 'intro.en.mdx' },
      }),
    );
    write('messages/en.json', JSON.stringify({ Nav: { home: 'Home' } }));
  });
  afterEach(() => rmSync(root, { recursive: true }));

  it('accepts an English-only site', () => {
    expect(check()).toEqual(onlyPending([]));
  });

  it('accepts a translation stamped from the current English', () => {
    stampedSpanish();
    expect(check()).toEqual(onlyPending([]));
  });

  it('reports a translation as pending once its English changes', () => {
    stampedSpanish();
    write('docs/start/intro.en.mdx', english.replace('Hello', 'Hi there'));
    expect(check()).toEqual(
      onlyPending([
        expect.stringMatching(
          /^\[es\] docs\/start\/intro\.es\.mdx is stale: .*git diff [0-9a-f]{40} docs\/start\/intro\.en\.mdx/,
        ),
      ]),
    );
  });

  it('reports a translation that records no English as pending', () => {
    write('docs/start/intro.es.mdx', '---\ntitle: Intro\n---\n\nHola\n');
    expect(check()).toEqual(
      onlyPending([
        expect.stringContaining('[es] docs/start/intro.es.mdx does not record'),
      ]),
    );
  });

  describe('a translation whose headings do not keep the English ids', () => {
    const page = '---\ntitle: Intro\n---\n\n## Getting started\n';
    const headingIssue = expect.stringMatching(
      /^\[es\] docs\/start\/intro\.es\.mdx has headings that do not match.*English: getting-started\. Translation: primeros-pasos$/,
    );

    it('is a problem when the translation is current', () => {
      write('docs/start/intro.en.mdx', page);
      write(
        'docs/start/intro.es.mdx',
        writeTranslatedFrom(
          '---\ntitle: Intro\n---\n\n## Primeros pasos\n',
          gitBlobId(page),
        ),
      );
      expect(check()).toEqual({ problems: [headingIssue], pending: [] });
      write(
        'docs/start/intro.es.mdx',
        writeTranslatedFrom(
          '---\ntitle: Intro\n---\n\n## Primeros pasos {#getting-started}\n',
          gitBlobId(page),
        ),
      );
      expect(check()).toEqual(onlyPending([]));
    });

    it('is pending when the English headings changed since the translation', () => {
      stampedSpanish();
      write('docs/start/intro.en.mdx', page);
      expect(check()).toEqual(
        onlyPending([
          expect.stringContaining('is stale'),
          expect.stringMatching(
            /has headings that do not match.*English: getting-started\. Translation: $/,
          ),
        ]),
      );
    });
  });

  it('reports a translation with no English page as pending', () => {
    write(
      'docs/start/gone.es.mdx',
      writeTranslatedFrom('---\ntitle: X\n---\n', 'abc'),
    );
    expect(check()).toEqual(
      onlyPending([
        '[es] docs/start/gone.es.mdx has no English page beside it',
      ]),
    );
  });

  it('allows an unpublished language to be incomplete', () => {
    write('messages/es.json', JSON.stringify({}));
    expect(check()).toEqual(onlyPending([]));
  });

  it('reports each page, label and message that a published language lacks as pending', () => {
    write('messages/es.json', JSON.stringify({}));
    expect(check(['en', 'es'])).toEqual(
      onlyPending([
        '[es] docs/start/intro.en.mdx has no es translation',
        '[es] docs/start/metadata.json has no es entry in localeLabels',
        '[es] docs/start/metadata.json has no es entry in localeIndexFiles',
        '[es] messages/es.json has no message Nav.home',
      ]),
    );
  });

  it('reports a published language with no message catalog as a problem', () => {
    stampedSpanish();
    write(
      'docs/start/metadata.json',
      JSON.stringify({
        type: 'section',
        localeIndexFiles: { en: 'intro.en.mdx', es: 'intro.es.mdx' },
      }),
    );
    expect(check(['en', 'es'])).toEqual({
      problems: ['[es] messages/es.json is missing'],
      pending: [],
    });
  });

  it('reports a message whose English changed since it was translated as pending', () => {
    write('messages/es.json', JSON.stringify({ Nav: { home: 'Inicio' } }));
    write(
      messageSourcesPath(root, 'es').slice(root.length + 1),
      JSON.stringify({ Nav: { home: 'Home page' } }),
    );
    expect(check()).toEqual(
      onlyPending([
        '[es] messages/es.json Nav.home is stale: translated from "Home page", the English now says "Home"',
      ]),
    );
  });

  it('checks a language whose only translations are navigation labels', () => {
    write(
      'docs/start/metadata.json',
      JSON.stringify({
        type: 'section',
        localeLabels: { en: 'Start', es: 'Inicio' },
      }),
    );
    expect(check()).toEqual(
      onlyPending([
        expect.stringContaining(
          '[es] docs/start/metadata.json localeLabels.es does not record',
        ),
      ]),
    );
  });

  describe('navigation', () => {
    const metadata = (labels: object, indexFiles: object) =>
      write(
        'docs/start/metadata.json',
        JSON.stringify({
          type: 'section',
          localeLabels: labels,
          localeIndexFiles: indexFiles,
        }),
      );
    const recordLabel = (label: string) =>
      write(
        labelSourcesPath(root, 'es').slice(root.length + 1),
        JSON.stringify({ 'docs/start/metadata.json': label }),
      );
    beforeEach(stampedSpanish);

    it('accepts a recorded label and an index naming the translation', () => {
      metadata(
        { en: 'Start', es: 'Inicio' },
        { en: 'intro.en.mdx', es: 'intro.es.mdx' },
      );
      recordLabel('Start');
      expect(check()).toEqual(onlyPending([]));
    });

    it('reports a label whose English changed or was never recorded as pending', () => {
      metadata({ en: 'Getting started', es: 'Inicio' }, { en: 'intro.en.mdx' });
      expect(check()).toEqual(
        onlyPending([
          '[es] docs/start/metadata.json localeLabels.es does not record which English it was translated from (translation/sources/es.labels.json)',
        ]),
      );
      recordLabel('Start');
      expect(check()).toEqual(
        onlyPending([
          '[es] docs/start/metadata.json localeLabels.es is stale: translated from "Start", the English now says "Getting started"',
        ]),
      );
    });

    it('reports an index entry that names another language or no file as a problem', () => {
      metadata({ en: 'Start' }, { en: 'intro.en.mdx', es: 'intro.en.mdx' });
      expect(check()).toEqual({
        problems: [
          expect.stringContaining('localeIndexFiles.es is "intro.en.mdx"'),
        ],
        pending: [],
      });
      metadata({ en: 'Start' }, { en: 'intro.en.mdx', es: 'other.es.mdx' });
      expect(check()).toEqual({
        problems: [
          expect.stringContaining('localeIndexFiles.es is "other.es.mdx"'),
        ],
        pending: [],
      });
    });

    it('reports an index entry left behind by a new English index page as pending', () => {
      write('docs/start/overview.en.mdx', english);
      metadata({ en: 'Start' }, { en: 'overview.en.mdx', es: 'intro.es.mdx' });
      expect(check()).toEqual(
        onlyPending([
          expect.stringContaining('localeIndexFiles.es is "intro.es.mdx"'),
        ]),
      );
    });
  });

  it('reports messages with no recorded English and ones English dropped as pending', () => {
    write(
      'messages/es.json',
      JSON.stringify({ Nav: { home: 'Inicio', old: 'Viejo' } }),
    );
    expect(check()).toEqual(
      onlyPending([
        '[es] translation/sources/es.json does not record which English Nav.home was translated from',
        '[es] messages/es.json has message Nav.old, which English no longer has',
      ]),
    );
  });

  // The release pull request sets REQUIRE_COMPLETE_TRANSLATIONS=true, which
  // `blockingIssues` reads when it is not told; these tests tell it.
  describe('with blockingIssues', () => {
    const englishOnlyChange = () => {
      stampedSpanish();
      write('docs/start/intro.en.mdx', english.replace('Hello', 'Hi there'));
    };

    it('passes an English-only change on an ordinary pull request', () => {
      englishOnlyChange();
      expect(blockingIssues(check(), false)).toEqual([]);
    });

    it('fails the release pull request on the translation work that the change left', () => {
      englishOnlyChange();
      expect(blockingIssues(check(), true)).toEqual([
        expect.stringMatching(
          /^translation needed: \[es\] docs\/start\/intro\.es\.mdx is stale/,
        ),
      ]);
    });

    it('fails every pull request on a problem', () => {
      write(
        'docs/start/metadata.json',
        JSON.stringify({
          type: 'section',
          localeIndexFiles: { en: 'intro.en.mdx', es: 'intro.en.mdx' },
        }),
      );
      expect(blockingIssues(check(), false)).toEqual([
        expect.stringContaining('localeIndexFiles.es is "intro.en.mdx"'),
      ]);
    });
  });
});
