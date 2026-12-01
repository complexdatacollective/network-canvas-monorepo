import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import Field from '@codaco/fresco-ui/form/Field/Field';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import type { CodebookSubject } from '../protocol-context.ts';
import type { DataFileColumn } from '../resources/types.ts';
import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import {
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../testing/protocolFixture.ts';
import ColumnMappingField from './ColumnMappingField.tsx';

const PERSON_TYPE = { entity: 'node', typeName: 'person' } as const;
const PERSON: CodebookSubject = {
  entity: 'node',
  type: fixtureTypeId('node', 'person'),
};
const NAME = fixtureVariableId(PERSON_TYPE, 'name');
const COMPOSER_NAME = fixtureVariableId(PERSON_TYPE, 'composerName');

/** A data file with a `name` column and then an `age` column. */
const COLUMNS: readonly DataFileColumn[] = [
  {
    heading: 'name',
    inferredType: { type: 'text' },
    sampleValues: ['Ada Lovelace', 'Grace Hopper', 'Alan Turing'],
  },
  {
    heading: 'age',
    inferredType: { type: 'number' },
    sampleValues: ['36', '85', '41'],
  },
];

/** Where the story's form keeps the mapping. */
const MAPPING_FIELD = 'storyColumnMapping';

function Mapping({
  initialValue,
  readOnly = false,
}: Readonly<{
  initialValue: Record<string, unknown>[];
  readOnly?: boolean;
}>) {
  const [created, setCreated] = useState<ReadonlySet<string>>(() => new Set());
  return (
    <Field<typeof ColumnMappingField>
      name={MAPPING_FIELD}
      component={ColumnMappingField}
      label="Data file columns"
      columns={COLUMNS}
      subject={PERSON}
      created={created}
      onCreated={(variableId) =>
        setCreated((held) => new Set([...held, variableId]))
      }
      readOnly={readOnly}
      initialValue={initialValue}
    />
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Column mapping',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Maps each column of a data file, in the order of the file, to an attribute of the node type that the nodes made from the file belong to. A column can be stored in an existing attribute, in a new attribute named after its heading, or in none: a column that is not mapped is not included in the nodes. A row whose column the file no longer has is marked and can be removed.',
      },
    },
  },
  args: {
    stageId: fixtureStageId('name-generator-roster-1'),
    sectionTitle: 'Data file columns',
    children: <Mapping initialValue={[{ column: 'name', variable: NAME }]} />,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The rows of the table, without its header row. */
const rowsOf = (canvasElement: HTMLElement) =>
  within(canvasElement)
    .queryAllByRole('row')
    .filter((row) => within(row).queryAllByRole('cell').length > 0);

/** The row for the column with this heading. */
const rowOf = async (canvasElement: HTMLElement, heading: string) => {
  let found: HTMLElement | undefined;
  await waitFor(() => {
    found = rowsOf(canvasElement).find(
      (row) =>
        within(row).getAllByRole('cell')[0]?.firstElementChild?.textContent ===
        heading,
    );
    if (found === undefined) throw new Error(`There is no ${heading} row.`);
  });
  if (found === undefined) throw new Error(`There is no ${heading} row.`);
  return found;
};

/** What the last cell of a row says about its column. */
const statusOf = (row: HTMLElement) =>
  within(row).getAllByRole('cell').at(-1)?.textContent;

/**
 * One column stored in the attribute whose name matches its heading, and one
 * left out: each row says which, in the order of the file.
 */
export const OneColumnMapped: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();

    await expect(statusOf(await rowOf(canvasElement, 'name'))).toBe(
      'Matched by name',
    );
    await expect(statusOf(await rowOf(canvasElement, 'age'))).toBe(
      'Not included',
    );
    await expect(
      rowsOf(canvasElement).map(
        (row) =>
          within(row).getAllByRole('cell')[0]?.firstElementChild?.textContent,
      ),
    ).toEqual(['name', 'age']);
  },
};

/**
 * A mapped column that the data file no longer has, after the file was
 * replaced: its row is marked, and Remove takes it out of the mapping.
 */
export const AColumnTheFileNoLongerHas: Story = {
  args: {
    children: (
      <Mapping
        initialValue={[
          { column: 'name', variable: NAME },
          { column: 'nickname', variable: COMPOSER_NAME },
        ]}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();

    const missing = await rowOf(canvasElement, 'nickname');
    await expect(statusOf(missing)).toContain('Not in the data file');

    await userEvent.click(
      within(missing).getByRole('button', { name: /Remove/ }),
    );
    await waitFor(() =>
      expect(
        rowsOf(canvasElement).map(
          (row) =>
            within(row).getAllByRole('cell')[0]?.firstElementChild?.textContent,
        ),
      ).toEqual(['name', 'age']),
    );
  },
};

/** Read-only: the mapping is shown, and no attribute list can be opened. */
export const ReadOnly: Story = {
  args: {
    children: (
      <Mapping initialValue={[{ column: 'name', variable: NAME }]} readOnly />
    ),
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();

    const row = await rowOf(canvasElement, 'name');
    const [attribute] = within(row).getAllByRole('combobox');
    await expect(attribute).toBeDisabled();
  },
};
