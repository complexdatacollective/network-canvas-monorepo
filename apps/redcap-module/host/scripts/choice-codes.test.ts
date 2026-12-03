/*
 * Choice codes (host/src/redcap/perTypeInstruments.ts, nextChoiceCode).
 *
 *   node --test host/scripts/choice-codes.test.ts
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

import { nextChoiceCode } from '../src/redcap/perTypeInstruments.ts';

/** nextChoiceCode in a child process: a search that never ends is stopped. */
function nextCodeWithTimeout(
  value: string,
  used: readonly string[],
  checkbox: boolean,
): string {
  const module = new URL('../src/redcap/perTypeInstruments.ts', import.meta.url)
    .href;
  const script = `
    import { nextChoiceCode } from ${JSON.stringify(module)};
    console.log(nextChoiceCode(${JSON.stringify(value)}, ${JSON.stringify(used)}, ${checkbox}));
  `;
  const run = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', script],
    { encoding: 'utf8', timeout: 10_000 },
  );
  assert.equal(run.signal, null, 'nextChoiceCode did not return');
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.trim();
}

test('a code beyond the safe integers does not stop the next code from being found', () => {
  for (const big of ['9007199254740992', '9007199254740991', '1e3', '00']) {
    const code = nextCodeWithTimeout('A value', [big], true);
    assert.notEqual(code, big);
    assert.match(code, /^[0-9]+$/);
  }
});

test('the next code follows the largest code in use', () => {
  assert.equal(nextChoiceCode('A value', ['1', '2', 'x'], true), '3');
  assert.equal(nextChoiceCode('A value', [], true), '1');
  assert.equal(nextChoiceCode('a', ['1'], true), 'a');
});

test('after the largest safe integer, the search starts again at 1', () => {
  assert.equal(
    nextChoiceCode('A value', [String(Number.MAX_SAFE_INTEGER - 1), '1'], true),
    String(Number.MAX_SAFE_INTEGER),
  );
  assert.equal(
    nextChoiceCode(
      'A value',
      [
        String(Number.MAX_SAFE_INTEGER - 1),
        String(Number.MAX_SAFE_INTEGER),
        '1',
      ],
      true,
    ),
    '2',
  );
});
