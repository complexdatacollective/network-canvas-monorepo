import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import csv from 'csvtojson';

import { locales, type Locale } from './locales.ts';

/**
 * Where the website's English is translated, and where each translation
 * records the English it was made from.
 *
 * - Messages: `messages/<locale>.json`, with the English of each translated
 *   message in `messages/<locale>.source.json` (the shared app-i18n record,
 *   keyed by the message's dotted id).
 * - Updates: `content/updates/<id>.<locale>.md`, with the git blob id of
 *   `<id>.en-US.md` in a `translatedFrom` frontmatter field.
 * - CSV content: locale-suffixed columns (`title_es`), with the English cell
 *   of each translated cell in `content/translated-from/<locale>.json`, keyed
 *   by file, row id and field.
 *
 * Wherever a translation is missing, the site shows the English. British
 * English overrides American English only where it differs.
 *
 * This module is loaded by Node directly (`pnpm translations:stamp`), so its
 * imports carry explicit `.ts` extensions and no `~/` alias.
 */

export function isEnglishLocale(locale: string): boolean {
  return locale.split('-')[0] === 'en';
}

/** Every site locale that is a translation of the English. */
export const translatedLocales: readonly Locale[] = locales.filter(
  (locale) => !isEnglishLocale(locale),
);

/** The fields of each content file that are written in every site language. */
export const localizedCsvFields = {
  'publications.csv': ['title', 'source'],
  'grants.csv': ['title', 'pis', 'description', 'logo_alt'],
  'core-team.csv': ['institution'],
} as const satisfies Record<string, readonly string[]>;

export type LocalizedCsvFile = keyof typeof localizedCsvFields;

export const isLocalizedCsvFile = (name: string): name is LocalizedCsvFile =>
  Object.hasOwn(localizedCsvFields, name);

/** The column of `field` in `locale`: `title_es`, or `title_en` in English. */
export function csvColumn(field: string, locale: Locale): string {
  return `${field}_${isEnglishLocale(locale) ? 'en' : locale}`;
}

/** The cell in the row's language, or the English cell where it is empty. */
export function localizedCell(
  row: Readonly<Record<string, string | undefined>>,
  field: string,
  locale: Locale,
): string {
  return (
    row[csvColumn(field, locale)]?.trim() ||
    row[csvColumn(field, 'en-US')]?.trim() ||
    ''
  );
}

/** The English of each translated cell: file, then row id, then field. */
type CsvTranslationSources = Record<
  string,
  Record<string, Record<string, string>>
>;

export const csvSourcesPath = (contentDirectory: string, locale: string) =>
  join(contentDirectory, 'translated-from', `${locale}.json`);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isCsvSources = (value: unknown): value is CsvTranslationSources =>
  isRecord(value) &&
  Object.values(value).every(
    (rows) =>
      isRecord(rows) &&
      Object.values(rows).every(
        (fields) =>
          isRecord(fields) &&
          Object.values(fields).every((english) => typeof english === 'string'),
      ),
  );

export function readCsvSources(
  contentDirectory: string,
  locale: string,
): CsvTranslationSources {
  const path = csvSourcesPath(contentDirectory, locale);
  if (!existsSync(path)) return {};
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!isCsvSources(parsed)) {
    throw new Error(
      `${path} is not a map of file, row id and field to English`,
    );
  }
  return parsed;
}

const isCsvRecord = (value: unknown): value is Record<string, string> =>
  isRecord(value) &&
  Object.values(value).every((cell) => typeof cell === 'string');

/** A localized content file's rows, as column name to cell. */
export async function readCsvRecords(
  path: string,
): Promise<Record<string, string>[]> {
  const parsed: unknown = await csv().fromString(readFileSync(path, 'utf8'));
  if (!Array.isArray(parsed) || !parsed.every(isCsvRecord)) {
    throw new Error(`${path}: invalid CSV records`);
  }
  return parsed;
}

type MessageTree = { [key: string]: unknown };

/** A message catalog as dotted id to message. */
export function flattenMessages(
  tree: MessageTree,
  prefix = '',
): Record<string, string> {
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    const id = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') flat[id] = value;
    else if (isRecord(value)) Object.assign(flat, flattenMessages(value, id));
    else throw new Error(`Invalid message value at ${id}`);
  }
  return flat;
}

// The id that git gives a file's content (`git hash-object <file>`). Line
// endings are normalized to LF first, as git does when it stores a text file,
// so a Windows checkout computes the same id as CI.
export function gitBlobId(content: string): string {
  const body = Buffer.from(content.replace(/\r\n/g, '\n'));
  return createHash('sha1')
    .update(`blob ${body.length}\0`)
    .update(body)
    .digest('hex');
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const TRANSLATED_FROM = /^translatedFrom:[ \t]*(\S*)[ \t]*$/m;

/** An update file without its frontmatter. */
export function withoutFrontmatter(source: string): string {
  return source.replace(FRONTMATTER, '').replace(/^(?:\r?\n)+/, '');
}

/** The English blob id that a translated update records, if any. */
export function readTranslatedFrom(source: string): string | undefined {
  const frontmatter = FRONTMATTER.exec(source)?.[1];
  if (frontmatter === undefined) return undefined;
  return TRANSLATED_FROM.exec(frontmatter)?.[1] || undefined;
}

export function writeTranslatedFrom(source: string, blobId: string): string {
  return `---\ntranslatedFrom: ${blobId}\n---\n\n${withoutFrontmatter(source)}`;
}
