// Effect publishes `effect` and every `@effect/*` package under one version
// number, and each `@effect/*` release asks for `effect` at its own version as
// a peer. pnpm-workspace.yaml therefore pins them all to the same exact
// version in the default catalog.
//
// Dependabot cannot keep them together. It tries the `@effect/*` entries
// before `effect`, finds that their new version wants a newer `effect` than
// the catalog has, and leaves them behind; then it moves `effect` alone. This
// module puts the `@effect/*` entries back on `effect`'s version.
//
// It has no dependencies, because the privileged Dependabot apply workflow
// runs it from a checkout that has no node_modules.
//
//   node scripts/ci/effect-catalog.mjs check [file]   exit 1 when out of step
//   node scripts/ci/effect-catalog.mjs write [file]   rewrite the catalog
//   node scripts/ci/effect-catalog.mjs exemptions <before> <after>
//     print the minimumReleaseAgeExclude entries <after> adds to <before>
//   node scripts/ci/effect-catalog.mjs exempt <file> <entries file>
//     add those entries to minimumReleaseAgeExclude

import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ENTRY = /^( {2})('?)((?:@effect\/[a-z0-9-]+)|effect)\2(:\s*)(\S+)(.*)$/;
const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/**
 * Align every `@effect/*` entry of the default catalog with `effect`.
 * Returns the rewritten text, `effect`'s version, and the entries it moved.
 */
export const alignEffectCatalog = (text) => {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => /^catalog:\s*$/.test(line));
  if (start === -1) {
    throw new Error('pnpm-workspace.yaml has no default `catalog:` block.');
  }
  let end = start + 1;
  while (end < lines.length && !/^\S/.test(lines[end])) end++;

  const entries = [];
  for (let index = start + 1; index < end; index++) {
    const match = lines[index].match(ENTRY);
    if (match) {
      entries.push({
        index,
        name: match[3],
        version: match[5],
        build: (version) =>
          `${match[1]}${match[2]}${match[3]}${match[2]}${match[4]}${version}${match[6]}`,
      });
    }
  }

  const effect = entries.find((entry) => entry.name === 'effect');
  if (!effect) {
    throw new Error('The default catalog has no `effect` entry.');
  }
  if (!EXACT_VERSION.test(effect.version)) {
    throw new Error(
      `The catalog's \`effect\` entry must be an exact version, not ${effect.version}.`,
    );
  }

  const moved = [];
  for (const entry of entries) {
    if (entry.name === 'effect' || entry.version === effect.version) continue;
    moved.push({ name: entry.name, from: entry.version });
    lines[entry.index] = entry.build(effect.version);
  }

  return { text: lines.join('\n'), version: effect.version, moved };
};

const AGE_EXCLUDE = /^minimumReleaseAgeExclude:\s*$/;
const AGE_ENTRY = /^ {2}- '?([^']+?)'?\s*$/;

/**
 * The `minimumReleaseAgeExclude` entries of pnpm-workspace.yaml, one
 * `name@version` each. pnpm writes several versions of a package as
 * `name@1.0.0 || 1.0.1`; that becomes two entries here.
 */
export const ageExemptions = (text) => {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => AGE_EXCLUDE.test(line));
  const entries = [];
  if (start === -1) return entries;
  for (let index = start + 1; index < lines.length; index++) {
    const match = lines[index].match(AGE_ENTRY);
    if (!match) break;
    const spec = match[1].match(/^((?:@[^/@]+\/)?[^@]+)@(.+)$/);
    if (!spec) {
      entries.push(match[1]);
      continue;
    }
    for (const version of spec[2].split('||')) {
      entries.push(`${spec[1]}@${version.trim()}`);
    }
  }
  return entries;
};

/** Append the entries that `minimumReleaseAgeExclude` does not have yet. */
export const withAgeExemptions = (text, entries) => {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => AGE_EXCLUDE.test(line));
  if (start === -1) {
    throw new Error('pnpm-workspace.yaml has no `minimumReleaseAgeExclude:`.');
  }
  const existing = new Set(ageExemptions(text));
  let end = start + 1;
  while (end < lines.length && AGE_ENTRY.test(lines[end])) end++;
  const fresh = [...new Set(entries)].filter((entry) => !existing.has(entry));
  lines.splice(end, 0, ...fresh.map((entry) => `  - '${entry}'`));
  return lines.join('\n');
};

const USAGE = `Usage: effect-catalog.mjs check|write [file]
       effect-catalog.mjs exemptions <before> <after>
       effect-catalog.mjs exempt <file> <entries file>`;

const main = () => {
  const [mode, file = 'pnpm-workspace.yaml', other] = process.argv.slice(2);
  if (mode === 'exemptions' && other) {
    const before = new Set(ageExemptions(readFileSync(file, 'utf8')));
    for (const entry of ageExemptions(readFileSync(other, 'utf8'))) {
      if (!before.has(entry)) console.log(entry);
    }
    return;
  }
  if (mode === 'exempt' && other) {
    const entries = readFileSync(other, 'utf8').split('\n').filter(Boolean);
    writeFileSync(file, withAgeExemptions(readFileSync(file, 'utf8'), entries));
    return;
  }
  if (mode !== 'check' && mode !== 'write') {
    console.error(USAGE);
    process.exit(2);
  }
  const { text, version, moved } = alignEffectCatalog(
    readFileSync(file, 'utf8'),
  );
  if (moved.length === 0) {
    console.log(`Every @effect/* catalog entry is on effect ${version}.`);
    return;
  }
  const list = moved.map(({ name, from }) => `${name} (${from})`).join(', ');
  if (mode === 'check') {
    console.error(
      `These catalog entries must be on effect's version, ${version}: ${list}. Run \`node scripts/ci/effect-catalog.mjs write\`, then \`pnpm install\`.`,
    );
    process.exit(1);
  }
  writeFileSync(file, text);
  console.log(`Moved ${list} to ${version}.`);
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
