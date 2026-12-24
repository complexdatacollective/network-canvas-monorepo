#!/usr/bin/env node
// Moves the translations of messages that moved from one package to another.
//
//   node scripts/i18n/move-messages.mjs --from apps/architect \
//     --to packages/protocol-builder --map <file>
//
// The map file is a JSON object, `{ [oldId]: newId }`. Run this after the
// source has moved and before `i18n:extract` runs in either package: the old
// English is read from the committed `en.json` of the first package, which the
// extraction then drops, and the new English from the source of the second.
//
// A translation moves only when the English that it was made from, the old
// English and the new English are the same string. No translation is written,
// changed or stamped here. One that does not move is deleted and named in the
// report, and the catalog guards then report it as missing.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import {
  collectSourceFiles,
  extractMessages,
  readTranslationSources,
  translationSourcePath,
} from '../../packages/app-i18n/src/catalog-guards.ts';

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

const has = (record, id) => Object.hasOwn(record, id);

const without = (record, ids) =>
  Object.fromEntries(Object.entries(record).filter(([id]) => !ids.has(id)));

// In the order in which the extraction and the stamping write their ids.
const inOrder = (record) =>
  Object.fromEntries(
    Object.keys(record)
      .toSorted()
      .map((id) => [id, record[id]]),
  );

const catalogTags = (localesDir) =>
  readdirSync(localesDir)
    .flatMap((name) => /^([^.]+)\.json$/.exec(name)?.[1] ?? [])
    .filter((tag) => tag !== 'en')
    .toSorted();

const readCatalog = (localesDir, tag) => {
  const file = path.join(localesDir, `${tag}.json`);
  return existsSync(file) ? readJson(file) : {};
};

// The catalog of a variety of English contains only the messages that it words
// differently, so a message without an entry there is not a missing one.
const isEnglishOverride = (tag) => tag.startsWith('en-');

const readMap = (file) => {
  const map = readJson(file);
  if (
    typeof map !== 'object' ||
    map === null ||
    Array.isArray(map) ||
    !Object.values(map).every((id) => typeof id === 'string')
  ) {
    throw new Error(`${file} is not a map of old message id to new message id`);
  }
  return Object.entries(map);
};

const mapProblems = (entries, { fromEnglish, toEnglish, declared }) => {
  const problems = [];
  const claimed = new Set();
  for (const [oldId, newId] of entries) {
    if (!has(fromEnglish, oldId)) {
      problems.push(
        `${oldId} is not in the English catalog that it moves from`,
      );
      continue;
    }
    if (!has(declared, newId)) {
      problems.push(`${newId} is not declared in the package that it moves to`);
    }
    if (
      has(toEnglish, newId) &&
      toEnglish[newId].defaultMessage !== fromEnglish[oldId].defaultMessage
    ) {
      problems.push(`${newId} is already in use for different English`);
    }
    if (claimed.has(newId)) {
      problems.push(`${newId} is the new id of more than one message`);
    }
    claimed.add(newId);
  }
  return problems;
};

const reasonNotToMove = ({ translated, source, oldEnglish, newEnglish }) => {
  if (!translated) return 'there is no translation';
  if (source !== oldEnglish) return 'it was translated from older English';
  if (oldEnglish !== newEnglish) return 'the English changed in the move';
  return undefined;
};

const { values: options } = parseArgs({
  options: {
    from: { type: 'string' },
    to: { type: 'string' },
    map: { type: 'string' },
  },
});
if (!options.from || !options.to || !options.map) {
  throw new Error(
    'Usage: move-messages.mjs --from <package> --to <package> --map <file>',
  );
}

const fromLocales = path.join(options.from, 'src/locales');
const toLocales = path.join(options.to, 'src/locales');
const entries = readMap(options.map);
const oldIds = new Set(entries.map(([oldId]) => oldId));

const fromEnglish = readJson(path.join(fromLocales, 'en.json'));
const toEnglish = readJson(path.join(toLocales, 'en.json'));
const declared = await extractMessages(
  collectSourceFiles(path.join(options.to, 'src')),
);

const problems = mapProblems(entries, { fromEnglish, toEnglish, declared });
const tags = catalogTags(fromLocales);

// Everything is worked out before the first file is written, so that a problem
// in any entry leaves both packages as they were.
const plans = tags.map((tag) => {
  const fromCatalog = readCatalog(fromLocales, tag);
  const fromSources = readTranslationSources(fromLocales, tag);
  const toCatalog = readCatalog(toLocales, tag);
  const toSources = readTranslationSources(toLocales, tag);
  const moved = {};
  const records = {};
  const notMoved = [];

  for (const [oldId, newId] of entries) {
    const translated = has(fromCatalog, oldId);
    if (!translated && isEnglishOverride(tag)) continue;
    const reason = reasonNotToMove({
      translated,
      source: fromSources[oldId],
      oldEnglish: fromEnglish[oldId]?.defaultMessage,
      newEnglish: declared[newId]?.defaultMessage,
    });
    if (reason !== undefined) {
      notMoved.push(`${oldId} -> ${newId}: ${reason}`);
      continue;
    }
    if (has(toCatalog, newId)) {
      problems.push(`${newId} already has a translation in ${tag}`);
      continue;
    }
    moved[newId] = fromCatalog[oldId];
    records[newId] = fromSources[oldId];
  }

  return {
    tag,
    notMoved,
    movedCount: Object.keys(moved).length,
    files: [
      [path.join(fromLocales, `${tag}.json`), without(fromCatalog, oldIds)],
      [translationSourcePath(fromLocales, tag), without(fromSources, oldIds)],
      [
        path.join(toLocales, `${tag}.json`),
        inOrder({ ...toCatalog, ...moved }),
      ],
      [
        translationSourcePath(toLocales, tag),
        inOrder({ ...toSources, ...records }),
      ],
    ],
  };
});

if (problems.length > 0) {
  console.error(
    ['Nothing was moved:', ...problems.map((problem) => `  ${problem}`)].join(
      '\n',
    ),
  );
  process.exit(1);
}

for (const { tag, files, movedCount, notMoved } of plans) {
  for (const [file, value] of files) {
    writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
  }
  console.log(`${tag}: ${movedCount} moved, ${notMoved.length} not moved`);
  for (const line of notMoved) console.log(`  ${line}`);
}
