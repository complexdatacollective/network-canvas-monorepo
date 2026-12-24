import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { onTestFinished, test } from 'vitest';

import {
  formStoreTypeProblems,
  serverEntryProblems,
} from './check-built-packages.mjs';

function directory() {
  const path = mkdtempSync(join(tmpdir(), 'built-packages-test-'));
  onTestFinished(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

function builtFormStore(apiType) {
  const root = directory();
  writeFileSync(
    join(root, 'formStore.d.ts'),
    `export type FormStore = { fields: string[] };\nexport type FormStoreApi = ${apiType};\n`,
  );
  return join(root, 'formStore.js');
}

test('a published form store type that became never is refused', () => {
  assert.deepEqual(
    formStoreTypeProblems(
      builtFormStore('{ getState: () => FormStore; subscribe: () => void }'),
    ),
    [],
  );
  assert.match(
    formStoreTypeProblems(builtFormStore('never'))[0],
    /isNever|TS2322/,
  );
  assert.match(
    formStoreTypeProblems(builtFormStore('{ getState: () => unknown }'))[0],
    /TS2322/,
  );
});

test('a package that was not built is a problem, not a pass', () => {
  assert.match(
    formStoreTypeProblems(join(directory(), 'formStore.js'))[0],
    /build the packages first/,
  );
});

function builtPackage(name, source) {
  const root = directory();
  mkdirSync(join(root, 'dist'));
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({
      name,
      type: 'module',
      exports: { '.': './src/index.ts' },
      publishConfig: { exports: { '.': { import: './dist/index.js' } } },
    }),
  );
  writeFileSync(join(root, 'dist', 'index.js'), source);
  return root;
}

test('a published entry that needs a browser to load is refused by name', () => {
  const shared = builtPackage('@x/shared', 'export const value = 1;\n');
  const server = builtPackage(
    '@x/server',
    "import { value } from '@x/shared';\nexport const read = () => document.title + value;\n",
  );
  const browser = builtPackage(
    '@x/browser',
    "export const element = document.createElement('i');\n",
  );
  const all = [shared, server, browser];
  assert.deepEqual(serverEntryProblems([shared, server], all), []);
  assert.deepEqual(serverEntryProblems(all, all), [
    '@x/browser does not load in Node: ReferenceError: document is not defined',
  ]);
});
