import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const reviewDirectory = join(import.meta.dirname, '..');

const importedPackages = () =>
  globSync('**/*.ts', { cwd: reviewDirectory })
    .filter((file) => !file.includes('__tests__'))
    .flatMap((file) =>
      [
        ...readFileSync(join(reviewDirectory, file), 'utf8').matchAll(
          /(?:\bfrom|\bimport|\bimport\()\s*'(?<specifier>[^'.][^']*)'/gu,
        ),
      ].map((match) => match.groups?.specifier),
    );

describe('the review modules', () => {
  it('import no SDK of a model provider, since a browser loads them too', () => {
    expect(new Set(importedPackages())).toEqual(
      new Set([
        '@codaco/interview/supplied-wording',
        '@codaco/protocol-validation',
        '@codaco/shared-consts',
        'es-toolkit',
        'zod',
      ]),
    );
  });
});
