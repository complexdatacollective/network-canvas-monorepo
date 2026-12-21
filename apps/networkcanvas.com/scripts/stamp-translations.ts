// Records that translations match today's English. Run it only after the
// translations have been checked against the English that they now claim to
// match (see "Translations" in RELEASING.md); stamping says nothing about
// whether a translation is right.
//
//   pnpm --filter networkcanvas.com translations:stamp [--locale <tag>] <file>...
//
// A file is a message catalog (`messages/<locale>.json`), a translated update
// (`content/updates/<id>.<locale>.md`) or a localized content file
// (`content/publications.csv`). A content file is stamped for every
// translated locale, or only for the locale named by `--locale`.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import {
  formatStampReport,
  readTranslationSources,
  translationSourcePath,
  type LocaleStamp,
  type StampedTranslation,
} from '@codaco/app-i18n/catalog-guards';

import { defaultLocale, isLocale, type Locale } from '../lib/i18n/locales.ts';
import {
  csvColumn,
  csvSourcesPath,
  flattenMessages,
  gitBlobId,
  isLocalizedCsvFile,
  localizedCsvFields,
  readCsvRecords,
  readCsvSources,
  readTranslatedFrom,
  translatedLocales,
  writeTranslatedFrom,
} from '../lib/i18n/localizedContent.ts';

const root = join(import.meta.dirname, '..');
const messagesDirectory = join(root, 'messages');
const contentDirectory = join(root, 'content');

const sorted = <T>(record: Record<string, T>): Record<string, T> =>
  Object.fromEntries(
    Object.entries(record).toSorted(([a], [b]) => a.localeCompare(b)),
  );

function readMessages(path: string): Record<string, string> {
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${path} is not a message catalog`);
  }
  return flattenMessages({ ...parsed });
}

// The records that a stamp rewrote, and the ones that it dropped because the
// translation or its English no longer exists.
function compare(
  locale: string,
  previous: Readonly<Record<string, string>>,
  next: Readonly<Record<string, string>>,
  translations: Readonly<Record<string, string>>,
): LocaleStamp {
  const recorded: StampedTranslation[] = [];
  for (const [id, current] of Object.entries(next)) {
    if (previous[id] === current) continue;
    recorded.push({
      id,
      previous: previous[id],
      current,
      translation: translations[id] ?? '',
    });
  }
  return {
    locale,
    recorded,
    dropped: Object.keys(previous).filter((id) => next[id] === undefined),
  };
}

function stampMessages(file: string): string {
  const locale = basename(file, '.json');
  if (!isLocale(locale) || locale === defaultLocale) {
    throw new Error(`${file} is not a translated message catalog`);
  }
  const english = readMessages(join(messagesDirectory, 'en.json'));
  const translations = readMessages(file);
  const next: Record<string, string> = {};
  for (const id of Object.keys(translations)) {
    const source = english[id];
    // A translation of English that no longer exists stays unrecorded, so
    // that the guard keeps reporting it until it is removed.
    if (source !== undefined) next[id] = source;
  }
  const previous = readTranslationSources(messagesDirectory, locale);
  writeFileSync(
    translationSourcePath(messagesDirectory, locale),
    `${JSON.stringify(sorted(next), null, 2)}\n`,
  );
  return formatStampReport([compare(locale, previous, next, translations)]);
}

function stampUpdate(file: string): string {
  const match = /^(.+)\.([^.]+)\.md$/.exec(basename(file));
  if (!match?.[1] || match[2] === defaultLocale || !isLocale(match[2] ?? '')) {
    throw new Error(`${file} is not a translated update`);
  }
  const english = join(dirname(file), `${match[1]}.${defaultLocale}.md`);
  const blobId = gitBlobId(readFileSync(english, 'utf8'));
  const source = readFileSync(file, 'utf8');
  const previous = readTranslatedFrom(source);
  writeFileSync(file, writeTranslatedFrom(source, blobId));
  return `${relative(root, file)}: ${previous ?? '(none)'} -> ${blobId} (${relative(root, english)})`;
}

async function stampCsv(
  file: string,
  locales: readonly Locale[],
): Promise<string> {
  const name = basename(file);
  if (!isLocalizedCsvFile(name)) {
    throw new Error(`${file} is not a localized content file`);
  }
  const rows = await readCsvRecords(file);
  const stamps: LocaleStamp[] = [];

  for (const locale of locales) {
    const sources = readCsvSources(contentDirectory, locale);
    const previous: Record<string, string> = {};
    const next: Record<string, string> = {};
    const translations: Record<string, string> = {};
    const fileSources: Record<string, Record<string, string>> = {};

    for (const [rowId, fields] of Object.entries(sources[name] ?? {})) {
      for (const [field, english] of Object.entries(fields)) {
        previous[`${rowId}: ${field}`] = english;
      }
    }

    for (const row of rows) {
      const rowId = row.id ?? '';
      for (const field of localizedCsvFields[name]) {
        const english = row[csvColumn(field, defaultLocale)]?.trim() ?? '';
        const translation = row[csvColumn(field, locale)]?.trim() ?? '';
        if (!english || !translation) continue;
        fileSources[rowId] = { ...fileSources[rowId], [field]: english };
        next[`${rowId}: ${field}`] = english;
        translations[`${rowId}: ${field}`] = translation;
      }
    }

    const path = csvSourcesPath(contentDirectory, locale);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(
      path,
      `${JSON.stringify(sorted({ ...sources, [name]: fileSources }), null, 2)}\n`,
    );
    stamps.push(compare(`${locale} ${name}`, previous, next, translations));
  }

  return formatStampReport(stamps);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { locale: { type: 'string' } },
});

const csvLocales = values.locale
  ? translatedLocales.filter((locale) => locale === values.locale)
  : translatedLocales;
if (values.locale && csvLocales.length === 0) {
  throw new Error(`${values.locale} is not a translated site locale`);
}
if (positionals.length === 0) {
  console.error(
    'Name the message catalogs, translated updates or content files to stamp.',
  );
  process.exit(1);
}

for (const file of positionals.map((path) => resolve(path))) {
  if (dirname(file) === messagesDirectory) console.log(stampMessages(file));
  else if (file.endsWith('.md')) console.log(stampUpdate(file));
  else console.log(await stampCsv(file, csvLocales));
}
