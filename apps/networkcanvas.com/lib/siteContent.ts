import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import csv from 'csvtojson';
import { z } from 'zod';

import { defaultLocale, type Locale } from '~/lib/i18n/locales';
import {
  csvColumn,
  localizedCell,
  localizedCsvFields,
  type LocalizedCsvFile,
  translatedLocales,
  withoutFrontmatter,
} from '~/lib/i18n/localizedContent';
import { isUpdateDate } from '~/lib/updateDates';

export type NewsItem = { id: string; title: string; href: string };

export type Publication = {
  id: string;
  title: string;
  source: string;
  authors: string;
  href: string;
  year: string;
};

export type Grant = {
  id: string;
  title: string;
  pis: string;
  description: string;
  logo: string;
  logoAlt: string;
  href: string;
};

export type TeamMember = {
  id: string;
  name: string;
  institution: string;
  photo: string;
};

export const updateProminences = [
  'launch',
  'featured',
  'normal',
  'mini',
] as const;
export type UpdateProminence = (typeof updateProminences)[number];

export type Update = {
  id: string;
  date: string;
  prominence: UpdateProminence;
  title: string;
  summary?: string;
  details?: string;
  link?: string;
};

export type SiteContent = {
  publications: Publication[];
  grants: Grant[];
  coreTeam: TeamMember[];
};

const id = z.string().trim().min(1);
const requiredText = z.string().trim().min(1);
const httpsUrl = z
  .string()
  .url()
  .refine((value) => value.startsWith('https://'), 'must use HTTPS');
const internalPath = z
  .string()
  .regex(/^\/(?![\\/])[^\\\s]*$/, 'must be a root-relative path');
const publicImage = z
  .string()
  .regex(/^\/images\/.+/, 'must start with /images/');
const publicationYear = z
  .string()
  .trim()
  .regex(/^\d{4}$/, 'must be a four-digit year');

const optionalText = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

// Each localized field's English column is required. A translated column may be
// empty until the translation pass, and the site then shows the English.
function localizedColumns(file: LocalizedCsvFile) {
  const columns: Record<string, typeof requiredText | typeof optionalText> = {};
  for (const field of localizedCsvFields[file]) {
    columns[csvColumn(field, defaultLocale)] = requiredText;
    for (const locale of translatedLocales) {
      columns[csvColumn(field, locale)] = optionalText;
    }
  }
  return columns;
}

const publicationRowSchema = z
  .object({
    id,
    ...localizedColumns('publications.csv'),
    authors: requiredText,
    href: httpsUrl,
    year: publicationYear,
  })
  .strict();

const grantRowSchema = z
  .object({
    id,
    ...localizedColumns('grants.csv'),
    logo: publicImage,
    href: httpsUrl,
  })
  .strict();

const teamMemberRowSchema = z
  .object({
    id,
    ...localizedColumns('core-team.csv'),
    name: requiredText,
    photo: publicImage,
  })
  .strict();

const updateRowSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be a URL slug'),
    date: z
      .string()
      .refine(isUpdateDate, 'must be a date: YYYY, YYYY-MM or YYYY-MM-DD'),
    prominence: z.enum(updateProminences),
    link: optionalText.pipe(internalPath.optional()),
  })
  .strict()
  .superRefine((row, context) => {
    if (row.prominence === 'launch' && !row.link) {
      context.addIssue({
        code: 'custom',
        path: ['link'],
        message: 'is required for a launch update',
      });
    }
    if (row.prominence !== 'launch' && row.link) {
      context.addIssue({
        code: 'custom',
        path: ['link'],
        message: `must be empty for a ${row.prominence} update`,
      });
    }
  });

const csvRowsSchema = z.array(z.record(z.string(), z.string()));

function issueField(issue: z.core.$ZodIssue): string {
  const pathField = issue.path[0];
  if (typeof pathField === 'string') return pathField;
  if (issue.code === 'unrecognized_keys') return issue.keys[0] ?? 'row';
  return 'row';
}

async function parseCsv<Row extends { id: string }>(
  directory: string,
  filename: string,
  schema: z.ZodType<Row>,
): Promise<Row[]> {
  let source: string;
  try {
    source = await readFile(join(directory, filename), 'utf8');
  } catch {
    throw new Error(`${filename}: dataset must contain at least one row`);
  }

  let parsed: unknown;
  try {
    parsed = await csv().fromString(source);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'invalid CSV';
    throw new Error(`${filename}: ${message}`, { cause: error });
  }

  const records = csvRowsSchema.safeParse(parsed);
  if (!records.success) {
    throw new Error(`${filename}: invalid CSV records`);
  }
  if (records.data.length === 0) {
    throw new Error(`${filename}: dataset must contain at least one row`);
  }

  const rows = records.data.map((record, index) => {
    const result = schema.safeParse(record);
    if (result.success) return result.data;

    const issue = result.error.issues[0];
    if (!issue) throw new Error(`${filename}: row ${index + 2}: invalid row`);
    throw new Error(
      `${filename}: row ${index + 2}: ${issueField(issue)}: ${issue.message}`,
    );
  });

  const seenIds = new Set<string>();
  rows.forEach((row, index) => {
    if (seenIds.has(row.id)) {
      throw new Error(`${filename}: row ${index + 2}: id: duplicate id`);
    }
    seenIds.add(row.id);
  });

  return rows;
}

export async function loadSiteContent(
  locale: Locale,
  contentDirectory = join(process.cwd(), 'content'),
): Promise<SiteContent> {
  const [publicationRows, grantRows, teamRows] = await Promise.all([
    parseCsv(contentDirectory, 'publications.csv', publicationRowSchema),
    parseCsv(contentDirectory, 'grants.csv', grantRowSchema),
    parseCsv(contentDirectory, 'core-team.csv', teamMemberRowSchema),
  ]);

  return {
    publications: publicationRows.map((row) => ({
      id: row.id,
      title: localizedCell(row, 'title', locale),
      source: localizedCell(row, 'source', locale),
      authors: row.authors,
      href: row.href,
      year: row.year,
    })),
    grants: grantRows.map((row) => ({
      id: row.id,
      title: localizedCell(row, 'title', locale),
      pis: localizedCell(row, 'pis', locale),
      description: localizedCell(row, 'description', locale),
      logo: row.logo,
      logoAlt: localizedCell(row, 'logo_alt', locale),
      href: row.href,
    })),
    coreTeam: teamRows.map((row) => ({
      id: row.id,
      name: row.name,
      institution: localizedCell(row, 'institution', locale),
      photo: row.photo,
    })),
  };
}

const DETAILS_MARKER = '<!-- more -->';

const updateTextRules = {
  launch: { summary: true, details: false },
  featured: { summary: true, details: true },
  normal: { summary: true, details: false },
  mini: { summary: false, details: false },
} as const satisfies Record<
  UpdateProminence,
  { summary: boolean; details: boolean }
>;

async function readUpdateFile(
  contentDirectory: string,
  filename: string,
): Promise<string | undefined> {
  try {
    return await readFile(join(contentDirectory, filename), 'utf8');
  } catch (error) {
    const missing =
      error instanceof Error && 'code' in error && error.code === 'ENOENT';
    if (missing) return undefined;
    throw error;
  }
}

/** The title, summary and details of an update file, checked against its prominence. */
export function parseUpdateText(
  filename: string,
  source: string,
  prominence: UpdateProminence,
) {
  const text = withoutFrontmatter(source.replace(/\r\n/g, '\n'));
  const heading = /^# (.+)\n?/.exec(text);
  const title = heading?.[1]?.trim();
  if (!heading || !title) {
    throw new Error(`${filename}: title: must start with a "# " heading`);
  }

  const body = text.slice(heading[0].length);
  const [summaryPart = '', detailsPart, ...rest] = body.split(DETAILS_MARKER);
  if (rest.length > 0) {
    throw new Error(`${filename}: details: must have one ${DETAILS_MARKER}`);
  }
  const summary = summaryPart.trim() || undefined;
  const details = detailsPart?.trim() || undefined;
  const rules = updateTextRules[prominence];

  if (rules.summary && !summary) {
    throw new Error(
      `${filename}: summary: is required for a ${prominence} update`,
    );
  }
  if (!rules.summary && summary) {
    throw new Error(
      `${filename}: summary: must be empty for a ${prominence} update`,
    );
  }
  if (detailsPart !== undefined && !rules.details) {
    throw new Error(
      `${filename}: details: must be empty for a ${prominence} update`,
    );
  }

  return { title, summary, details };
}

type UpdateRow = z.output<typeof updateRowSchema>;

export function readUpdateRows(contentDirectory: string): Promise<UpdateRow[]> {
  return parseCsv(contentDirectory, 'updates.csv', updateRowSchema);
}

// An update is shown in English until it is translated. British English
// differs from American English only where an update has an en-GB file. A
// translation that no longer fits the update's prominence (the English was
// restructured after it was made) is also replaced by the English until the
// translation pass; the translation guard reports it.
async function readUpdateText(
  contentDirectory: string,
  row: UpdateRow,
  locale: Locale,
) {
  const englishFile = `updates/${row.id}.${defaultLocale}.md`;
  const englishSource = await readUpdateFile(contentDirectory, englishFile);
  if (englishSource === undefined) {
    throw new Error(`${englishFile}: missing`);
  }
  const english = parseUpdateText(englishFile, englishSource, row.prominence);
  if (locale === defaultLocale) return english;

  const filename = `updates/${row.id}.${locale}.md`;
  const source = await readUpdateFile(contentDirectory, filename);
  if (source === undefined) return english;
  try {
    return parseUpdateText(filename, source, row.prominence);
  } catch {
    return english;
  }
}

export async function loadUpdates(
  locale: Locale,
  contentDirectory = join(process.cwd(), 'content'),
): Promise<Update[]> {
  const rows = await readUpdateRows(contentDirectory);

  const updates = await Promise.all(
    rows.map(async (row) => {
      const { title, summary, details } = await readUpdateText(
        contentDirectory,
        row,
        locale,
      );
      return {
        id: row.id,
        date: row.date,
        prominence: row.prominence,
        title,
        ...(summary ? { summary } : {}),
        ...(details ? { details } : {}),
        ...(row.link ? { link: row.link } : {}),
      };
    }),
  );

  return updates.toSorted((a, b) => b.date.localeCompare(a.date));
}

const LATEST_NEWS_COUNT = 5;

export function latestNewsItems(updates: readonly Update[]): NewsItem[] {
  return updates.slice(0, LATEST_NEWS_COUNT).map((update) => ({
    id: update.id,
    title: update.title,
    href: `/updates#${update.id}`,
  }));
}
