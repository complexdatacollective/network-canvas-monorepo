import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const corePackage = join(process.cwd(), '../protocol-builder-core');

// `exportsMap.test.ts` reports an export whose file is missing.
const coreModules = Object.entries(
  z
    .object({ exports: z.record(z.string(), z.string()) })
    .parse(JSON.parse(readFileSync(join(corePackage, 'package.json'), 'utf8')))
    .exports,
)
  .filter(([, file]) => existsSync(join(corePackage, file)))
  .map(([path]) => path.replace(/^\./u, '@codaco/protocol-builder-core'));

const hostModules = ['inMemoryHandlers', 'protocolStore', 'resourceStore'].map(
  (name) =>
    pathToFileURL(join(process.cwd(), `src/testing/host/${name}.ts`)).href,
);

/**
 * Imports each module in a plain Node process, with no bundler and no DOM, and
 * reports every import that resolved to React and every name of a DOM global
 * that a module defined.
 */
const PROBE = `
  import { registerHooks } from 'node:module';
  const react = new Set();
  registerHooks({
    resolve(specifier, context, next) {
      if (/^react(-dom)?(\\/|$)/.test(specifier)) {
        react.add(specifier + ' from ' + context.parentURL);
      }
      return next(specifier, context);
    },
  });
  for (const name of JSON.parse(process.env.MODULES)) await import(name);
  const dom = ['window', 'document', 'HTMLElement'].filter((name) => name in globalThis);
  process.stdout.write(JSON.stringify({ react: [...react], dom }));
`;

const loadInNode = (modules: readonly string[]) =>
  z.object({ react: z.array(z.string()), dom: z.array(z.string()) }).parse(
    JSON.parse(
      execFileSync(process.execPath, ['--input-type=module', '--eval', PROBE], {
        cwd: process.cwd(),
        encoding: 'utf8',
        env: { PATH: process.env.PATH, MODULES: JSON.stringify(modules) },
      }),
    ),
  );

describe('the modules that a server imports', { timeout: 60_000 }, () => {
  it('load in plain Node without React or a DOM', () => {
    expect(coreModules).toContain(
      '@codaco/protocol-builder-core/planning/operationPlans',
    );
    expect(loadInNode([...coreModules, ...hostModules])).toEqual({
      react: [],
      dom: [],
    });
  });

  it('would be seen to import React', () => {
    const { react } = loadInNode(['@codaco/protocol-builder/host/inProcess']);
    expect(react).not.toEqual([]);
  });
});
