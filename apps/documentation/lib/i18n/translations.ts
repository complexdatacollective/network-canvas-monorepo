import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

import type { LocaleCheck } from '@codaco/app-i18n/catalog-guards';
import { type MetadataFile, MetadataFileSchema } from '~/app/types';
import { headingIds } from '~/lib/headingIds';

import { defaultLocale } from './locales';

/**
 * Translation bookkeeping for the documentation.
 *
 * A translated page sits beside its English page (`intro.es.mdx` beside
 * `intro.en.mdx`) and records, in a `translatedFrom` frontmatter field, the
 * git blob id of the English file it was translated from. Changing the English
 * page changes its blob id, so every translation of it is reported stale until
 * it is updated and re-stamped. The blob id is what `git hash-object` prints,
 * so `git diff <recorded id> <english file>` shows exactly what changed in the
 * English since the translation was made.
 *
 * Interface messages (`messages/<locale>.json`) are recorded the same way, in
 * `translation/sources/<locale>.json`: the English each message was translated
 * from. That record lives outside `messages/` because next-intl loads every
 * JSON file it finds there. Navigation labels (`localeLabels` in a folder's
 * `metadata.json`) are recorded in `translation/sources/<locale>.labels.json`,
 * keyed by the metadata file.
 *
 * A locale is checked for staleness as soon as any of its files exist. It is
 * checked for completeness (every page, message and navigation label present)
 * once it is published, by being listed in `locales`.
 *
 * Pull requests change only the English, so most of what the check finds is
 * translation work still to be done (`pending`), which fails only the release
 * check (see `LocaleCheck` in `@codaco/app-i18n/catalog-guards`). Only a
 * defect that no English edit can cause is a `problem`, which fails every
 * pull request.
 */

const TRANSLATED_FROM_FIELD = 'translatedFrom';

// The id git gives a file's content: `git hash-object <file>`. Line endings
// are normalized to LF first, as git does when it stores a text file, so a
// Windows checkout (core.autocrlf) computes the same id as CI.
export function gitBlobId(content: Buffer | string): string {
  const text =
    typeof content === 'string' ? content : content.toString('utf-8');
  const body = Buffer.from(text.replace(/\r\n/g, '\n'));
  return createHash('sha1')
    .update(`blob ${body.length}\0`)
    .update(body)
    .digest('hex');
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const TRANSLATED_FROM_LINE = new RegExp(
  `^${TRANSLATED_FROM_FIELD}:[ \\t]*['"]?([^'"\\s]*)['"]?[ \\t]*$`,
  'm',
);

// The English blob id a translated page records, or undefined if it has none.
export function readTranslatedFrom(content: string): string | undefined {
  const frontmatter = FRONTMATTER.exec(content)?.[1];
  if (frontmatter === undefined) return undefined;
  const value = TRANSLATED_FROM_LINE.exec(frontmatter)?.[1];
  return value === '' ? undefined : value;
}

// The page with its `translatedFrom` field set, added to the end of its
// frontmatter if it had none. Nothing else in the file changes.
export function writeTranslatedFrom(content: string, blobId: string): string {
  const match = FRONTMATTER.exec(content);
  const line = `${TRANSLATED_FROM_FIELD}: ${blobId}`;
  if (!match) return `---\n${line}\n---\n\n${content}`;

  const frontmatter = match[1] ?? '';
  const updated = TRANSLATED_FROM_LINE.test(frontmatter)
    ? frontmatter.replace(TRANSLATED_FROM_LINE, line)
    : `${frontmatter}\n${line}`;
  const start = match[0].indexOf(frontmatter);
  return (
    content.slice(0, start) +
    updated +
    content.slice(start + frontmatter.length)
  );
}

type PageFile = { path: string; locale: string };

/** A documentation page: its English file and each translation of it. */
export type DocPage = {
  /** Path relative to the docs folder, without locale or extension. */
  key: string;
  english?: string;
  translations: PageFile[];
};

// `name.<locale>.md` or `name.<locale>.mdx`.
const PAGE_FILE =
  /^(?<name>[^.]+)\.(?<locale>[A-Za-z]{2,3}(?:-[A-Za-z0-9]+)*)\.mdx?$/;

function listPages(docsDir: string): DocPage[] {
  const pages = new Map<string, DocPage>();

  for (const entry of readdirSync(docsDir, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const groups = PAGE_FILE.exec(entry.name)?.groups;
    if (!groups?.name || !groups.locale) continue;

    const path = join(entry.parentPath, entry.name);
    const key = join(relative(docsDir, entry.parentPath), groups.name);
    const page = pages.get(key) ?? { key, translations: [] };

    if (groups.locale === defaultLocale) page.english = path;
    else page.translations.push({ path, locale: groups.locale });

    pages.set(key, page);
  }

  return [...pages.values()].toSorted((a, b) => a.key.localeCompare(b.key));
}

type MessageTree = { [key: string]: string | MessageTree };

function flatten(tree: MessageTree, prefix = ''): Map<string, string> {
  const flat = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const id = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') flat.set(id, value);
    else for (const [k, v] of flatten(value, id)) flat.set(k, v);
  }
  return flat;
}

function readJson(path: string): MessageTree {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- message catalogs are nested string records; a malformed file fails the checks below
  return JSON.parse(readFileSync(path, 'utf-8')) as MessageTree;
}

export type TranslationPaths = {
  /** The app folder: `apps/documentation`. */
  root: string;
  /** Locales the site offers to readers (`locales`). */
  published: readonly string[];
};

type MetadataEntry = { file: string; metadata: MetadataFile };

// Every folder's `metadata.json` under the docs folder.
function listMetadata(docsDir: string): MetadataEntry[] {
  return readdirSync(docsDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name === 'metadata.json')
    .map((entry) => {
      const file = join(entry.parentPath, entry.name);
      return {
        file,
        metadata: MetadataFileSchema.parse(
          JSON.parse(readFileSync(file, 'utf-8')),
        ),
      };
    });
}

/**
 * Every locale that has at least one translated page, message catalog or
 * navigation entry, plus the published ones.
 */
function translationLocales({ root, published }: TranslationPaths): string[] {
  const found = new Set(published.filter((l) => l !== defaultLocale));
  for (const page of listPages(join(root, 'docs')))
    for (const t of page.translations) found.add(t.locale);
  for (const { metadata } of listMetadata(join(root, 'docs')))
    for (const locale of [
      ...Object.keys(metadata.localeLabels ?? {}),
      ...Object.keys(metadata.localeIndexFiles ?? {}),
    ])
      if (locale !== defaultLocale) found.add(locale);
  const messagesDir = join(root, 'messages');
  for (const name of readdirSync(messagesDir)) {
    const locale = /^(.+)\.json$/.exec(name)?.[1];
    if (locale && locale !== defaultLocale) found.add(locale);
  }
  return [...found].toSorted();
}

export const messageSourcesPath = (root: string, locale: string) =>
  join(root, 'translation', 'sources', `${locale}.json`);

export const labelSourcesPath = (root: string, locale: string) =>
  join(root, 'translation', 'sources', `${locale}.labels.json`);

// A metadata file's key in the label record: its path from the app folder,
// with forward slashes on every platform.
export const labelSourceKey = (root: string, file: string) =>
  relative(root, file).split(sep).join('/');

/** The recorded English of each translated navigation label, by metadata file. */
export function readLabelSources(
  root: string,
  locale: string,
): Record<string, string> {
  const path = labelSourcesPath(root, locale);
  if (!existsSync(path)) return {};
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a flat record of strings written by translations:stamp
  return JSON.parse(readFileSync(path, 'utf-8')) as Record<string, string>;
}

type IndexFileIssue = { pending: boolean; issue: string };

// What is wrong with a section's `localeIndexFiles` entry for `locale`, or
// undefined if it names the translation of the English index page beside it.
// An entry that names an existing page of its own locale, but not the one
// beside the English index, follows an English index that has since changed,
// so it waits for the translation pass. An entry that names a file of another
// language, or a file that does not exist, is wrong whatever the English says.
function indexFileIssue(
  dir: string,
  english: string,
  translated: string,
  locale: string,
): IndexFileIssue | undefined {
  const source = PAGE_FILE.exec(english)?.groups;
  const target = PAGE_FILE.exec(translated)?.groups;
  const namesAPageOfItsLocale =
    target?.locale === locale && existsSync(join(dir, translated));
  if (namesAPageOfItsLocale && target.name === source?.name) return undefined;
  return {
    pending: namesAPageOfItsLocale,
    issue: `localeIndexFiles.${locale} is "${translated}"; it must name the ${locale} translation of ${english} in this folder`,
  };
}

/**
 * Everything that keeps the translations from matching the English. Each
 * issue reads `[<locale>] <file> <what is wrong>`.
 *
 * `pending` is the translation work that an English-only change leaves: a
 * page, navigation label, section index page or message that a published
 * language does not have yet, a translation that is stale or that records no
 * English, and a translation of English that no longer exists. `problems` are
 * defects in the translations themselves: a current page whose headings do not
 * keep the English ids, a `localeIndexFiles` entry that names a file of
 * another language or a file that does not exist, and a published language
 * with no message catalog, which the site cannot be built without.
 */
export function checkTranslations(paths: TranslationPaths): LocaleCheck {
  const { root, published } = paths;
  const docsDir = join(root, 'docs');
  const problems: string[] = [];
  const pending: string[] = [];
  const pages = listPages(docsDir);
  const rel = (path: string) => relative(root, path);

  for (const locale of translationLocales(paths)) {
    const isPublished = published.includes(locale);
    const format = (file: string, issue: string) =>
      `[${locale}] ${rel(file)} ${issue}`;
    const problem = (file: string, issue: string) =>
      problems.push(format(file, issue));
    const todo = (file: string, issue: string) =>
      pending.push(format(file, issue));

    // Pages.
    for (const page of pages) {
      const translation = page.translations.find((t) => t.locale === locale);

      if (!page.english) {
        if (translation)
          todo(translation.path, 'has no English page beside it');
        continue;
      }

      if (!translation) {
        if (isPublished) todo(page.english, `has no ${locale} translation`);
        continue;
      }

      const translatedContent = readFileSync(translation.path, 'utf-8');
      const recorded = readTranslatedFrom(translatedContent);
      const current = gitBlobId(readFileSync(page.english));
      if (!recorded) {
        todo(
          translation.path,
          `does not record which English it was translated from (${TRANSLATED_FROM_FIELD})`,
        );
      } else if (recorded !== current) {
        todo(
          translation.path,
          `is stale: the English changed since it was translated. See what changed with \`git diff ${recorded} ${rel(page.english)}\``,
        );
      }

      // The same set of ids, in any order: a glossary may be alphabetized
      // in the translation's language. A translation of older English may
      // differ only because the English headings changed since.
      const englishIds = headingIds(readFileSync(page.english, 'utf-8'));
      const translatedIds = headingIds(translatedContent);
      if (
        englishIds.toSorted().join('\n') !== translatedIds.toSorted().join('\n')
      )
        (recorded === current ? problem : todo)(
          translation.path,
          `has headings that do not match the English page's. Give each heading the English heading's id, as in "## Título {#title}". English: ${englishIds.join(', ')}. Translation: ${translatedIds.join(', ')}`,
        );
    }

    // Navigation labels and section index pages.
    const labelSources = readLabelSources(root, locale);
    for (const { file, metadata } of listMetadata(docsDir)) {
      const englishLabel = metadata.localeLabels?.[defaultLocale];
      const label = metadata.localeLabels?.[locale];
      if (englishLabel !== undefined && label) {
        const source = labelSources[labelSourceKey(root, file)];
        if (source === undefined)
          todo(
            file,
            `localeLabels.${locale} does not record which English it was translated from (${rel(labelSourcesPath(root, locale))})`,
          );
        else if (source !== englishLabel)
          todo(
            file,
            `localeLabels.${locale} is stale: translated from "${source}", the English now says "${englishLabel}"`,
          );
      } else if (englishLabel !== undefined && isPublished) {
        todo(file, `has no ${locale} entry in localeLabels`);
      }

      const englishIndex = metadata.localeIndexFiles?.[defaultLocale];
      const index = metadata.localeIndexFiles?.[locale];
      if (englishIndex !== undefined && index) {
        const found = indexFileIssue(
          dirname(file),
          englishIndex,
          index,
          locale,
        );
        if (found) (found.pending ? todo : problem)(file, found.issue);
      } else if (englishIndex !== undefined && isPublished) {
        todo(file, `has no ${locale} entry in localeIndexFiles`);
      }
    }

    // Interface messages.
    const english = flatten(readJson(join(root, 'messages', 'en.json')));
    const messagesFile = join(root, 'messages', `${locale}.json`);
    const sourcesFile = messageSourcesPath(root, locale);

    if (!existsSync(messagesFile)) {
      if (isPublished) problem(messagesFile, 'is missing');
      continue;
    }

    const translated = flatten(readJson(messagesFile));
    const sources = existsSync(sourcesFile)
      ? flatten(readJson(sourcesFile))
      : new Map<string, string>();

    for (const [id, text] of english) {
      if (!translated.has(id)) {
        if (isPublished) todo(messagesFile, `has no message ${id}`);
        continue;
      }
      const source = sources.get(id);
      if (source === undefined)
        todo(
          sourcesFile,
          `does not record which English ${id} was translated from`,
        );
      else if (source !== text)
        todo(
          messagesFile,
          `${id} is stale: translated from "${source}", the English now says "${text}"`,
        );
    }
    for (const id of translated.keys())
      if (!english.has(id))
        todo(messagesFile, `has message ${id}, which English no longer has`);
  }

  return { problems, pending };
}
