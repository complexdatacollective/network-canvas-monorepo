/*
 * REDCap field names stay with their fields: deleting a variable or type
 * never renames the fields of another one (StableNames.fields).
 *
 *   node --test host/scripts/field-names.test.ts
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

import {
  fixNames,
  type Names,
  recordFieldNames,
} from '../../editor/src/redcap/names.ts';
import { moduleDictionary } from '../src/redcap/dictionaryMerge.ts';
import { slug } from '../src/redcap/perTypeInstruments.ts';
import { storageDesign } from '../src/redcap/selectedDesign.ts';
import type { MappableProtocol } from '../src/redcap/storageDesign.ts';

const HOST = 'interview';
const text = (name: string) => ({ name, type: 'text' });

/** Two node types whose names share the first 24 characters of their slug. */
function protocol(withFirst: boolean): MappableProtocol {
  return {
    codebook: {
      node: {
        ...(withFirst
          ? {
              first: {
                name: 'Participant household member one',
                variables: { v1: text('name'), v2: text('age') },
              },
            }
          : {}),
        second: {
          name: 'Participant household member two',
          variables: { v3: text('name'), v4: text('age') },
        },
      },
    },
  };
}

/** What the protocol editor does on each save: names, the dictionary, field names. */
function save(p: MappableProtocol, names: Names) {
  fixNames(p.codebook, names, new Set(), false);
  const generated = moduleDictionary(storageDesign, p, HOST, names);
  recordFieldNames(names, generated.fieldNames);
  return generated;
}

const secondTypeFields = (
  rows: readonly { field_name: string; form_name: string }[],
) =>
  rows
    .filter((r) => r.form_name === 'nc_node_participant_household_member_two')
    .map((r) => r.field_name);

test('deleting the first of two clashing node types keeps the second type’s fields', () => {
  const names: Names = { variables: {}, types: {} };
  const before = secondTypeFields(save(protocol(true), names).rows);
  assert.ok(
    before.some((f) => f.endsWith('_2')),
    `the second type lost the clash: ${before.join(', ')}`,
  );
  const after = secondTypeFields(save(protocol(false), names).rows);
  assert.deepEqual(after, before);
});

test('a project saved before field names were stored keeps its fields', () => {
  // Names as an earlier version stored them: no field names.
  const names: Names = { variables: {}, types: {} };
  fixNames(protocol(true).codebook, names, new Set(), false);
  const existing = secondTypeFields(
    moduleDictionary(storageDesign, protocol(true), HOST, names).rows,
  );
  // Opening the protocol editor stores the names that the saved protocol gives now.
  recordFieldNames(
    names,
    moduleDictionary(storageDesign, protocol(true), HOST, names).fieldNames,
  );
  assert.deepEqual(
    secondTypeFields(save(protocol(true), names).rows),
    existing,
  );
  assert.deepEqual(
    secondTypeFields(save(protocol(false), names).rows),
    existing,
  );
});

test('a deleted type’s field names are not given to a new type', () => {
  const names: Names = { variables: {}, types: {} };
  const first = save(protocol(true), names)
    .rows.filter(
      (r) => r.form_name === 'nc_node_participant_household_member_one',
    )
    .map((r) => r.field_name);
  // The first type is deleted, then a new type takes its name.
  const p = protocol(false);
  const recreated: MappableProtocol = {
    codebook: {
      node: {
        ...p.codebook.node,
        third: {
          name: 'Participant household member one',
          variables: { v5: text('name'), v6: text('age') },
        },
      },
    },
  };
  const all = save(recreated, names).rows.map((r) => r.field_name);
  for (const f of first) assert.equal(all.includes(f), false, f);
});

test('a new type whose fields’ prefix clashes with a project field gets another prefix', () => {
  // Run in a child process: a name allocator that cannot find a free name
  // would never return.
  const names = new URL('../../editor/src/redcap/names.ts', import.meta.url)
    .href;
  const script = `
    import { fixNames } from ${JSON.stringify(names)};
    const names = { variables: {}, types: {} };
    fixNames(
      { node: { t: { name: 'Participant household member', variables: {} } } },
      names,
      new Set(['participant_household_me_uid']),
      false,
    );
    console.log(JSON.stringify(names.types));
  `;
  const run = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', script],
    { encoding: 'utf8', timeout: 10_000 },
  );
  assert.equal(run.signal, null, 'fixNames did not return');
  assert.equal(run.status, 0, run.stderr);
  const part = (JSON.parse(run.stdout) as Record<string, string>).t!;
  assert.notEqual(`${slug(part, 24)}_uid`, 'participant_household_me_uid');
});

test('a new field is never given the name of one of the project’s own fields', () => {
  const p: MappableProtocol = {
    codebook: {
      node: { person: { name: 'Person', variables: { v: text('uid') } } },
    },
  };
  const projectFields = new Set(['person_uid_2']);
  const names: Names = { variables: {}, types: {} };
  fixNames(p.codebook, names, projectFields, false);
  const generated = moduleDictionary(
    storageDesign,
    p,
    HOST,
    names,
    projectFields,
  );
  const clashes = generated.rows
    .map((r) => r.field_name)
    .filter((f) => projectFields.has(f));
  assert.deepEqual(clashes, []);
});
