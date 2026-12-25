import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const src = path.resolve(import.meta.dirname, '../..');

/** `a/{b,c}/d` as each path that it stands for. */
const expanded = (file: string): string[] => {
  const [, before, choices, after] = /^(.*)\{([^}]+)\}(.*)$/.exec(file) ?? [];
  return choices === undefined
    ? [file]
    : choices.split(',').map((choice) => `${before}${choice}${after}`);
};

/** The rows of the register: the areas, and the files and folders named. */
const rows = readFileSync(path.join(src, 'locales/ID_MAP.md'), 'utf8')
  .split('\n')
  .filter((line) => line.startsWith('| `') && !line.startsWith('| `<'))
  .map((line) => {
    const [, areas = '', files = ''] = line.split('|');
    const quoted = (cell: string) =>
      [...cell.matchAll(/`([^`]+)`/g)].flatMap(([, text]) =>
        text === undefined ? [] : [text],
      );
    return {
      areas: quoted(areas),
      files: quoted(files)
        .filter((text) => /\/$|\.tsx?$/.test(text))
        .flatMap(expanded),
    };
  });

const declaredAreas = new Set(
  globSync('**/*.{ts,tsx}', { cwd: src })
    .filter((file) => !/__tests__|\.stories\.tsx$|^testing\//.test(file))
    .flatMap((file) =>
      [
        ...readFileSync(path.join(src, file), 'utf8').matchAll(
          /\bid:\s*['"]protocolBuilder\.([a-zA-Z]+)\./g,
        ),
      ].map(([, area]) => area),
    ),
);

describe('the register of message ids', () => {
  it('has one row for each area', () => {
    const areas = rows.flatMap((row) => row.areas);
    expect(new Set(areas)).toEqual(declaredAreas);
    expect(areas).toHaveLength(declaredAreas.size);
  });

  it.each(rows)('names files that exist for $areas', ({ files }) => {
    expect(files).not.toEqual([]);
    expect(files.filter((file) => !existsSync(path.join(src, file)))).toEqual(
      [],
    );
  });
});
