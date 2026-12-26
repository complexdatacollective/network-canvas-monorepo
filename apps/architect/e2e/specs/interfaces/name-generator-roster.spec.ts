import type { Locator } from '@playwright/test';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import { expect, gotoProtocol, test } from '../../fixtures/architect-test.js';
import { emptyProtocol } from '../../fixtures/seed.js';
import { stageSnapshotJson } from '../../helpers/normalize-stage.js';
import { readProtocolJson } from '../../helpers/read-store.js';
import { selectNetworkAsset } from '../../pageobjects/editor-sections/data-source.js';
import { selectOrCreateNodeType } from '../../pageobjects/editor-sections/entity-types.js';
import { addPrompt } from '../../pageobjects/editor-sections/prompts.js';
import {
  attributeRows,
  attributeTrigger,
  offeredAttributeRows,
  openAttributeWindow,
  unavailableAttributeRows,
} from '../../pageobjects/editor-sections/variables.js';
import { StageEditor } from '../../pageobjects/stage-editor.js';

// A minimal schema-8 protocol carrying one `network`-type assetManifest
// entry, shaped exactly like `packages/protocols/e2e/all-interfaces/protocol.json`'s
// `roster_data` entry (`{ name, type: 'network', source }`). Seeding this
// straight into IndexedDB (via `seed`'s `assets` option) lets the spec pick a
// real resource out of the editor's own resource browser without driving a
// file import.
function rosterProtocol(): CurrentProtocol {
  return {
    ...emptyProtocol(),
    assetManifest: {
      roster_data: { name: 'Roster', type: 'network', source: 'roster.json' },
    },
  };
}

// Three columns: two that the stage maps to new attributes, and one that it
// leaves unmapped, so the nodes it creates do not include it.
const ROSTER_DATA = JSON.stringify({
  nodes: [
    { attributes: { name: 'Amara', age: 29, nickname: 'Am' } },
    { attributes: { name: 'Beto', age: 34, nickname: 'B' } },
    { attributes: { name: 'Chidi', age: 41, nickname: 'Chi' } },
  ],
});

/**
 * Chooses an attribute from a picker that must list exactly `listed`, of which
 * exactly `unavailable` cannot be chosen.
 */
async function chooseListedAttribute(
  field: Locator,
  listed: readonly RegExp[],
  name: string,
  unavailable: readonly string[] = [],
): Promise<void> {
  const window = await openAttributeWindow(field);
  await expect(attributeRows(window)).toHaveText(listed);
  await expect(unavailableAttributeRows(window)).toHaveCount(
    unavailable.length,
  );
  for (const each of unavailable) {
    await expect(unavailableAttributeRows(window, each)).toBeVisible();
  }
  await offeredAttributeRows(window, name).click();
  await expect(attributeTrigger(field).locator('data[value]')).toHaveAttribute(
    'value',
    name,
  );
}

test('creates a valid NameGeneratorRoster stage from scratch', async ({
  architectPage,
  seed,
}) => {
  await seed(rosterProtocol(), {
    assets: [
      { assetId: 'roster_data', name: 'roster.json', data: ROSTER_DATA },
    ],
  });
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('NameGeneratorRoster');
  await editor.setStageName('Select From Roster');

  // Same shared subject picker as NameGenerator ("Select a node type"). The data file
  // comes right after the type it creates, because everything after it names
  // one of that file's columns.
  await selectOrCreateNodeType(architectPage, 'person');

  // The "Roster configuration" section (`@codaco/protocol-builder`'s
  // `editors/name-generator-roster/sections/ExternalDataSourceSection.tsx`)
  // owns the `dataSource` field. The column mapping, card, order and search
  // sections are all gated on its value, so this runs before anything that
  // reads it.
  await selectNetworkAsset(editor.field('dataSource'), 'Roster');

  // The "Data file columns" field of the same section maps each column of the
  // file to an attribute of the stage's node type. The new type has no
  // attributes, so nothing is matched by name: two columns get new attributes
  // named after their headings, each with a type chosen as it is created, and
  // the third is left unmapped.
  const columns = architectPage.getByRole('region', {
    name: 'Roster configuration',
  });
  for (const [heading, type] of [
    ['name', 'Text'],
    ['age', 'Number'],
  ] as const) {
    await columns
      .getByRole('combobox', { name: `Attribute ${heading}` })
      .click();
    await architectPage
      .getByRole('option', {
        name: `Create a new attribute named “${heading}”`,
      })
      .click();
    // The type is chosen in place of the list.
    await columns
      .getByRole('menuitem', { name: new RegExp(`^${type}`) })
      .click();
    await expect(
      columns.getByRole('combobox', { name: `Attribute ${heading}` }),
    ).toHaveText(heading);
  }
  await expect(
    columns.getByRole('combobox', { name: 'Attribute nickname' }),
  ).toHaveText('Not mapped');

  // The same shared `prompts` list as the other two name generators —
  // accessible name "Prompt text", see name-generator.spec.ts.
  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText('Prompt text', 'Choose someone from the roster');
  });

  // The cards, sorting and search offer only the mapped attributes.
  const card = editor.field('cardOptions.additionalProperties');
  await card.getByRole('button', { name: 'Add new display property' }).click();
  await chooseListedAttribute(
    card.locator('[data-field-name$=".variable"]'),
    [/^age/, /^name/],
    'age',
  );
  await card.getByRole('textbox', { name: 'Label' }).fill('Age');

  // The sort rule lists the contextual attributes, of which a data file has only
  // the order of its rows ("Existing order"), then the mapped attributes; the
  // sortable properties offer the mapped attributes.
  const sorting = architectPage.getByRole('region', { name: 'Sort behavior' });
  await sorting.getByRole('switch', { name: 'Sort behavior' }).click();
  const sortRule = editor.field('sortOptions.sortOrder');
  await sortRule.getByRole('button', { name: 'Add new sort rule' }).click();
  await chooseListedAttribute(
    sortRule.locator('[data-field-name$=".property"]'),
    [/^Node type/, /^Existing order/, /^Node number/, /^age/, /^name/],
    'name',
    ['Node type', 'Node number'],
  );
  await sortRule
    .getByRole('combobox', { name: 'Direction' })
    .selectOption({ label: 'Ascending' });
  const sortable = editor.field('sortOptions.sortableProperties');
  await sortable
    .getByRole('button', { name: 'Add new sortable property' })
    .click();
  await chooseListedAttribute(
    sortable.locator('[data-field-name$=".variable"]'),
    [/^age/, /^name/],
    'age',
  );
  await sortable.getByRole('textbox', { name: 'Label' }).fill('Age');

  const search = architectPage.getByRole('region', { name: 'Search behavior' });
  await search.getByRole('switch', { name: 'Search behavior' }).click();
  const searchable = search.getByRole('group', {
    name: 'Searchable attributes',
  });
  await expect(searchable.getByRole('checkbox')).toHaveCount(2);
  await searchable.getByRole('checkbox', { name: 'name' }).check();

  await editor.expectNoIssues();
  await editor.save();

  const protocol = await readProtocolJson(architectPage, (saved) =>
    saved.stages.some((stage) => stage.type === 'NameGeneratorRoster'),
  );
  const stage = protocol.stages[0];
  if (stage?.type !== 'NameGeneratorRoster') {
    throw new Error(`expected NameGeneratorRoster stage, got ${stage?.type}`);
  }
  expect(stage.dataSource).toBe('roster_data');
  const [typeId] = stage.subject.types;
  const variables = protocol.codebook.node?.[typeId ?? '']?.variables ?? {};
  const idOf = (name: string) =>
    Object.entries(variables).find(
      ([, variable]) => variable.name === name,
    )?.[0];
  expect(
    Object.values(variables).map(({ name, type }) => ({ name, type })),
  ).toEqual([
    { name: 'name', type: 'text' },
    { name: 'age', type: 'number' },
  ]);
  // The unmapped column has no entry, and the card, the sort and the search
  // name mapped attributes by id.
  expect(stage.columnMapping).toEqual([
    { column: 'name', variable: idOf('name') },
    { column: 'age', variable: idOf('age') },
  ]);
  expect(
    stage.cardOptions?.additionalProperties?.map(({ variable }) => variable),
  ).toEqual([idOf('age')]);
  expect(
    stage.sortOptions?.sortOrder?.map(({ id: _id, ...rule }) => rule),
  ).toEqual([{ property: idOf('name'), direction: 'asc' }]);
  expect(
    stage.sortOptions?.sortableProperties?.map(({ variable }) => variable),
  ).toEqual([idOf('age')]);
  expect(stage.searchOptions?.matchProperties).toEqual([idOf('name')]);
  expect(await stageSnapshotJson(stage)).toMatchSnapshot(
    'name-generator-roster-stage.json',
  );
});

// A roster stage must have a column mapping, and a mapping with no columns
// mapped is valid. The save keeps the empty mapping rather than dropping it,
// which would leave the stage invalid.
test('saves a NameGeneratorRoster stage that leaves every column unmapped', async ({
  architectPage,
  seed,
}) => {
  await seed(rosterProtocol(), {
    assets: [
      { assetId: 'roster_data', name: 'roster.json', data: ROSTER_DATA },
    ],
  });
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('NameGeneratorRoster');
  await editor.setStageName('Select From Roster');
  await selectOrCreateNodeType(architectPage, 'person');
  await selectNetworkAsset(editor.field('dataSource'), 'Roster');

  const columns = architectPage.getByRole('region', {
    name: 'Roster configuration',
  });
  await expect(columns.getByRole('table')).toBeVisible();

  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText('Prompt text', 'Choose someone from the roster');
  });

  await editor.expectNoIssues();
  await editor.save();

  const protocol = await readProtocolJson(architectPage, (saved) =>
    saved.stages.some((stage) => stage.type === 'NameGeneratorRoster'),
  );
  const stage = protocol.stages[0];
  if (stage?.type !== 'NameGeneratorRoster') {
    throw new Error(`expected NameGeneratorRoster stage, got ${stage?.type}`);
  }
  expect(stage.dataSource).toBe('roster_data');
  expect(stage.columnMapping).toEqual([]);
});
