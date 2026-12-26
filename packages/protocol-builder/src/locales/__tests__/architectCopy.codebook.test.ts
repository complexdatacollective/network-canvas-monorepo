// Reads only the committed catalog artifacts and this package's source as
// TEXT, so it stays runnable while sibling workspace packages are mid-edit —
// the rule `catalogs.test.ts` and `exportsMap.test.ts` already follow.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { sourceFiles, sourcePath } from '../../__tests__/packageSource.ts';

/**
 * The codebook entity editor says what the released Architect's `TypeEditor`
 * said.
 *
 * The oracle is Architect 8.2.5's own catalogs, read out of history at
 * `74a07e626` and recorded per id in the fixture beside this file with the
 * Architect id each string came from. The entity editor was enumerated from
 * Architect's stage-editor section registry and so was never compared against
 * `TypeEditor` at all: its topic headings and its shape mapping are quoted
 * from that component, and this is what keeps them quoted.
 *
 * The fixture is the whole assertion: it holds the exact `en` and `es` a
 * catalog has to carry, so changing any one of the strings — in either
 * language — fails this test and has to be argued.
 */

const localesDir = dirname(dirname(fileURLToPath(import.meta.url)));
const testDir = dirname(fileURLToPath(import.meta.url));

// `esFrom`, when present, records a deliberate departure of the Spanish from
// Architect 8.2.5: the `es` value was moved to the shared Spanish glossary and
// verified by back-translation, and `esFrom` names the change that did it. The
// English is never amended this way, so `en` still pins Architect's words.
type FixtureEntry = {
  en: string;
  es: string;
  from: string;
  esFrom?: string;
};

const fixture = JSON.parse(
  readFileSync(join(testDir, 'architectCopy.codebook.fixture.json'), 'utf8'),
) as Record<string, FixtureEntry>;

const removed = JSON.parse(
  readFileSync(join(testDir, 'architectCopy.codebook.removed.json'), 'utf8'),
) as string[];

/**
 * Released strings that a message of another name says now: Architect names a
 * Boolean value with one pair of messages everywhere (`booleanValue`).
 */
const REPLACED = new Set([
  'protocolBuilder.codebookEntity.shapeAnswerFalse',
  'protocolBuilder.codebookEntity.shapeAnswerTrue',
]);

const en = JSON.parse(
  readFileSync(join(localesDir, 'en.json'), 'utf8'),
) as Record<string, { defaultMessage: string }>;

const es = JSON.parse(
  readFileSync(join(localesDir, 'es.json'), 'utf8'),
) as Record<string, string>;

describe('codebook entity copy against released Architect', () => {
  it('has a fixture to check', () => {
    // Guards the read and the path: an empty fixture would make every
    // assertion below vacuous.
    expect(Object.keys(fixture).length).toBeGreaterThan(5);
    expect(removed.length).toBeGreaterThan(1);
  });

  it('records where every fixture string came from', () => {
    const undocumented = Object.entries(fixture).flatMap(([id, entry]) =>
      entry.from.trim() === '' ? [id] : [],
    );

    expect(undocumented).toEqual([]);
  });

  it('carries Architect’s English for every id', () => {
    const offenders = Object.entries(fixture).flatMap(([id, entry]) => {
      if (REPLACED.has(id)) return [];
      const committed = en[id]?.defaultMessage;
      if (committed === undefined) return [`${id} — absent from en.json`];
      return committed === entry.en
        ? []
        : [`${id}\n  is: ${committed}\n  want: ${entry.en}`];
    });

    expect(offenders).toEqual([]);
  });

  it('carries Architect’s Spanish for every id', () => {
    const offenders = Object.entries(fixture).flatMap(([id, entry]) => {
      const committed = es[id];
      if (committed === undefined) return [`${id} — absent from es.json`];
      return committed === entry.es
        ? []
        : [`${id}\n  is: ${committed}\n  want: ${entry.es}`];
    });

    expect(offenders).toEqual([]);
  });

  it('no longer declares the strings Architect never rendered', () => {
    // Both catalogs AND the source: a descriptor left behind in a
    // `defineMessages` block is copy this package still says, whether or not
    // the extraction has caught up with it.
    const declarations = sourceFiles().flatMap((file) => {
      const contents = readFileSync(file, 'utf8');
      return removed.flatMap((id) =>
        contents.includes(`'${id}'`) || contents.includes(`"${id}"`)
          ? [`${sourcePath(file)} still declares ${id}`]
          : [],
      );
    });

    const catalogued = removed.flatMap((id) => [
      ...(id in en ? [`en.json still carries ${id}`] : []),
      ...(id in es ? [`es.json still carries ${id}`] : []),
    ]);

    expect([...declarations, ...catalogued]).toEqual([]);
  });
});
