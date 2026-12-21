import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  checkFullLocale,
  checkOverrideLocale,
  readTranslationSources,
  type ExtractedCatalog,
  type LocaleCheck,
} from '@codaco/app-i18n/catalog-guards';
import { defaultLocale, type Locale } from '~/lib/i18n/locales';
import {
  csvColumn,
  flattenMessages,
  gitBlobId,
  isEnglishLocale,
  localizedCsvFields,
  readCsvRecords,
  readCsvSources,
  readTranslatedFrom,
} from '~/lib/i18n/localizedContent';
import { parseUpdateText, readUpdateRows } from '~/lib/siteContent';

/**
 * The translation guard for the website: what keeps one locale's messages,
 * updates and CSV content from matching today's English.
 *
 * Ordinary pull requests change only the English, so everything an English
 * edit can leave behind is `pending` and fails only the release check
 * (`REQUIRE_COMPLETE_TRANSLATIONS=true`): a missing translation, a stale one,
 * one that records no English, and one of English that no longer exists.
 * Defects in a translation file are `problems` and fail every pull request.
 */

type Issues = { problems: string[]; pending: string[] };

/** One-line quoting, so that a long message stays greppable in test output. */
const quote = (text: string): string =>
  JSON.stringify(text.replaceAll('\n', ' '));

function readMessageFile(path: string): Record<string, string> {
  if (!existsSync(path)) return {};
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${path} is not a message catalog`);
  }
  return flattenMessages({ ...parsed });
}

function checkMessages(root: string, locale: Locale, issues: Issues) {
  const messagesDirectory = join(root, 'messages');
  const english = readMessageFile(join(messagesDirectory, 'en.json'));
  const source: ExtractedCatalog = Object.fromEntries(
    Object.entries(english).map(([id, defaultMessage]) => [
      id,
      { defaultMessage, description: '' },
    ]),
  );
  const translations = readMessageFile(
    join(messagesDirectory, `${locale}.json`),
  );
  const sources = readTranslationSources(messagesDirectory, locale);
  const check = isEnglishLocale(locale)
    ? checkOverrideLocale(source, translations, sources)
    : checkFullLocale(source, translations, sources);

  const file = `messages/${locale}.json`;
  issues.problems.push(...check.problems.map((issue) => `${file}: ${issue}`));
  issues.pending.push(...check.pending.map((issue) => `${file}: ${issue}`));
}

const UPDATE_FILE = /^(?<id>.+)\.(?<locale>[^.]+)\.md$/;

async function checkUpdates(root: string, locale: Locale, issues: Issues) {
  const contentDirectory = join(root, 'content');
  const rows = await readUpdateRows(contentDirectory);

  for (const row of rows) {
    const englishFile = `content/updates/${row.id}.${defaultLocale}.md`;
    const file = `content/updates/${row.id}.${locale}.md`;
    if (!existsSync(join(root, file))) {
      // British English needs a file only where its spelling differs.
      if (!isEnglishLocale(locale)) {
        issues.pending.push(`${file}: missing translation`);
      }
      continue;
    }

    const source = readFileSync(join(root, file), 'utf8');
    const recorded = readTranslatedFrom(source);
    const current = gitBlobId(readFileSync(join(root, englishFile), 'utf8'));
    if (recorded === undefined) {
      issues.pending.push(
        `${file}: does not record which English it was translated from (translatedFrom)`,
      );
      continue;
    }
    if (recorded !== current) {
      issues.pending.push(
        `${file}: translated from older English; see what changed with \`git diff ${recorded} apps/networkcanvas.com/${englishFile}\``,
      );
      continue;
    }

    // Only a translation of today's English must fit the update's
    // prominence: a stale one is replaced by the English until it is
    // retranslated.
    try {
      parseUpdateText(file, source, row.prominence);
    } catch (error) {
      issues.problems.push(
        error instanceof Error ? error.message : `${file}: invalid`,
      );
    }
  }

  const ids = new Set(rows.map(({ id }) => id));
  for (const name of readdirSync(join(contentDirectory, 'updates'))) {
    const groups = UPDATE_FILE.exec(name)?.groups;
    if (groups?.locale === locale && groups.id && !ids.has(groups.id)) {
      issues.pending.push(
        `content/updates/${name}: translates an update that updates.csv no longer has`,
      );
    }
  }
}

async function checkCsvContent(root: string, locale: Locale, issues: Issues) {
  const contentDirectory = join(root, 'content');
  const sources = readCsvSources(contentDirectory, locale);
  const sourcesFile = `content/translated-from/${locale}.json`;

  for (const [file, fields] of Object.entries(localizedCsvFields)) {
    const rows = await readCsvRecords(join(contentDirectory, file));
    const recordedRows = sources[file] ?? {};

    for (const row of rows) {
      const rowId = row.id ?? '';
      for (const field of fields) {
        const column = csvColumn(field, locale);
        const where = `content/${file}: ${rowId}: ${column}`;
        const english = row[csvColumn(field, defaultLocale)]?.trim() ?? '';
        const translation = row[column]?.trim() ?? '';
        const recorded = recordedRows[rowId]?.[field];

        if (!translation) {
          if (recorded === undefined) {
            issues.pending.push(`${where}: missing translation`);
          } else {
            issues.problems.push(
              `${where}: is empty, but ${sourcesFile} records the English it was translated from`,
            );
          }
        } else if (recorded === undefined) {
          issues.pending.push(
            `${where}: does not record which English it was translated from (${sourcesFile})`,
          );
        } else if (recorded !== english) {
          issues.pending.push(
            `${where}: translated from older English — was ${quote(recorded)}, now ${quote(english)}, translation says ${quote(translation)}`,
          );
        }
      }
    }

    const rowIds = new Set(rows.map((row) => row.id));
    for (const rowId of Object.keys(recordedRows)) {
      if (!rowIds.has(rowId)) {
        issues.pending.push(
          `${sourcesFile}: ${file}: ${rowId}: records English for a row that no longer exists`,
        );
      }
    }
  }

  for (const file of Object.keys(sources)) {
    if (!Object.hasOwn(localizedCsvFields, file)) {
      issues.problems.push(
        `${sourcesFile}: records English for ${file}, which is not a localized content file`,
      );
    }
  }
}

/** Everything that keeps one site locale from matching today's English. */
export async function checkSiteLocale(
  root: string,
  locale: Locale,
): Promise<LocaleCheck> {
  const issues: Issues = { problems: [], pending: [] };
  checkMessages(root, locale, issues);
  await checkUpdates(root, locale, issues);
  if (!isEnglishLocale(locale)) await checkCsvContent(root, locale, issues);
  return issues;
}
