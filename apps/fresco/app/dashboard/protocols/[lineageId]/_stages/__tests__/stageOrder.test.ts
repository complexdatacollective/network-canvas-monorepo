import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, it } from 'vitest';

const directories = ['..', '../../[source]/stages'].map((path) =>
  join(import.meta.dirname, path),
);

// The order of the stages can later contain groups and decisions, so the map
// reads it only through `mapItems`.
it('has one reader of the stages of a protocol', () => {
  const files = directories.flatMap((directory) =>
    readdirSync(directory, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/u.test(file) && !file.includes('__tests__'))
      .map((file) => join(directory, file)),
  );
  expect(files.length).toBeGreaterThan(10);
  expect(
    files.filter((file) => /\.stages\b/u.test(readFileSync(file, 'utf8'))),
  ).toEqual([]);
});
