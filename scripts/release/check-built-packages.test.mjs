import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { onTestFinished, test } from 'vitest';

import { formStoreTypeProblems } from './check-built-packages.mjs';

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
