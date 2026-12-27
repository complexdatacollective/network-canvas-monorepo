import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, it } from 'vitest';

const directory = join(import.meta.dirname, '..');

/** They work out the items of the map, and the places for a stage. */
const READERS = new Set(['mapItems.ts', 'places.ts']);

// The order of the stages can later contain groups and decisions, so what the
// map draws reads it only through `mapItems`.
it('has one reader of the stages of a protocol', () => {
  const files = readdirSync(directory).filter(
    (file) =>
      /\.tsx?$/u.test(file) &&
      !file.includes('.stories.') &&
      !READERS.has(file),
  );
  expect(files.length).toBeGreaterThan(10);
  expect(
    files.filter((file) =>
      /\.stages\b/u.test(readFileSync(join(directory, file), 'utf8')),
    ),
  ).toEqual([]);
});
