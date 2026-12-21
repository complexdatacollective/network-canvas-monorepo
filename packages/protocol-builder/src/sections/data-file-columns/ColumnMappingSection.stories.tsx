import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import { nameGeneratorRosterStageEditor } from '../../editors/name-generator-roster/NameGeneratorRosterStageEditor.ts';
import StageEditor from '../../StageEditor.tsx';
import {
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';
import { testId } from '../../testing/testId.ts';

const PERSON = { entity: 'node', typeName: 'person' } as const;
const NAME = fixtureVariableId(PERSON, 'name');
const COMPOSER_NAME = fixtureVariableId(PERSON, 'composerName');

/**
 * The fixture's roster stage, which lists the people in `roster.json`: a
 * file with a `name` column and then an `age` column.
 */
const { fields: ROSTER_FIELDS } = loadFixtureStage('name-generator-roster-1');

/**
 * The fixture stage's prompts, with ids of their own: the fixture's stage is
 * still in the protocol, and every id in a protocol must be unique, so a save
 * of a copy that kept the ids would be refused.
 */
const ROSTER_PROMPTS = Array.isArray(ROSTER_FIELDS.prompts)
  ? ROSTER_FIELDS.prompts.map((prompt: unknown, index) =>
      typeof prompt === 'object' && prompt !== null
        ? { ...prompt, id: testId(`story/roster/prompt-${index}`) }
        : prompt,
    )
  : ROSTER_FIELDS.prompts;

/** The fixture's roster stage with only the settings that a story needs. */
const rosterStage = (fields: Record<string, unknown>) => ({
  type: 'NameGeneratorRoster' as const,
  fields: {
    label: ROSTER_FIELDS.label,
    subject: ROSTER_FIELDS.subject,
    prompts: ROSTER_PROMPTS,
    dataSource: 'roster_data',
    ...fields,
  },
});

/** The rows of the column mapping table, without its header row. */
const mappingRows = (canvasElement: HTMLElement) => {
  const section = within(canvasElement).getByRole('region', {
    name: 'Data file columns',
  });
  return within(section)
    .queryAllByRole('row')
    .filter((row) => within(row).queryAllByRole('cell').length > 0);
};

/** The row of the column mapping table for the column with this heading. */
const mappingRow = async (canvasElement: HTMLElement, heading: string) => {
  let found: HTMLElement | undefined;
  await waitFor(() => {
    found = mappingRows(canvasElement).find(
      (row) =>
        within(row).getAllByRole('cell')[0]?.firstElementChild?.textContent ===
        heading,
    );
    if (found === undefined) throw new Error(`There is no ${heading} row.`);
  });
  if (found === undefined) throw new Error(`There is no ${heading} row.`);
  return found;
};

/** What the last cell of a mapping row says about its column. */
const statusOf = (row: HTMLElement) =>
  within(row).getAllByRole('cell').at(-1)?.textContent;

/** Chooses an option in the attribute list of a row of the table. */
const chooseInRow = async (
  canvasElement: HTMLElement,
  heading: string,
  option: RegExp | string,
) => {
  await userEvent.click(
    within(await mappingRow(canvasElement, heading)).getByRole('combobox', {
      name: /Attribute of/,
    }),
  );
  // The list opens in a popup outside the editor.
  await userEvent.click(
    await within(canvasElement.ownerDocument.body).findByRole('option', {
      name: option,
    }),
  );
};

const meta = {
  title: 'Protocol Builder/Sections/Data file columns',
  component: StageEditorStoryHost,
  args: {
    stageId: testId('story/roster'),
    stage: rosterStage({}),
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={nameGeneratorRosterStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The table that maps each column of a roster’s data file to an attribute of the stage’s node type. It lists the columns in the order of the file. A column whose heading is the name of an attribute is mapped to it at once; the researcher can map a column to another attribute, create an attribute for it, or leave it out.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A stage with a data file and no mapping: each column is mapped to the
 * attribute of the same name as soon as the file has been read.
 */
export const MappedAutomatically: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await waitFor(async () =>
      expect(statusOf(await mappingRow(canvasElement, 'age'))).toBe(
        'Matched by name',
      ),
    );
    await expect(
      mappingRows(canvasElement).map(
        (row) =>
          within(row).getAllByRole('cell')[0]?.firstElementChild?.textContent,
      ),
    ).toEqual(['name', 'age']);
    await expect(statusOf(await mappingRow(canvasElement, 'name'))).toBe(
      'Matched by name',
    );
    await expect(
      canvas.getByText(/2 of 2 columns are mapped\./),
    ).toBeInTheDocument();

    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));
    await waitFor(async () => {
      await expect(
        canvas.getByRole('status', { name: 'Save status' }),
      ).toHaveTextContent('Saved “Name Generator Roster”.');
    });
    await expect(
      canvas.getByRole('region', { name: 'What the host was asked to commit' }),
    ).toHaveTextContent(`"variable": "${NAME}"`);
  },
};

/**
 * A node type with no attribute named after a column. The researcher creates
 * one, and its type starts at the type that the column's values suggest:
 * every value in the `age` column is a number.
 */
export const CreatingAnAttribute: Story = {
  args: {
    stage: rosterStage({
      subject: {
        entity: 'node',
        types: [fixtureTypeId('node', 'family member')],
      },
    }),
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();

    await expect(statusOf(await mappingRow(canvasElement, 'age'))).toBe(
      'Not included',
    );
    await chooseInRow(canvasElement, 'age', /Create a new attribute named age/);

    await waitFor(async () =>
      expect(statusOf(await mappingRow(canvasElement, 'age'))).toBe(
        'New attribute',
      ),
    );
    await expect(
      within(await mappingRow(canvasElement, 'age')).getByRole('combobox', {
        name: /Type/,
      }),
    ).toHaveTextContent('Number');
  },
};

/** The researcher leaves a column out of the nodes that the stage creates. */
export const LeavingAColumnOut: Story = {
  args: {
    stage: rosterStage({ columnMapping: ROSTER_FIELDS.columnMapping }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await chooseInRow(canvasElement, 'age', 'Leave this column unmapped');

    await waitFor(async () =>
      expect(statusOf(await mappingRow(canvasElement, 'age'))).toBe(
        'Not included',
      ),
    );
    await expect(
      canvas.getByText(/1 of 2 columns is mapped\./),
    ).toBeInTheDocument();
  },
};

/**
 * A mapping made for another data file: the `nickname` column is not in this
 * file. Its row is marked, and the stage cannot be saved until the row is
 * removed.
 */
export const ColumnMissingFromTheFile: Story = {
  args: {
    stage: rosterStage({
      columnMapping: [
        ...(Array.isArray(ROSTER_FIELDS.columnMapping)
          ? ROSTER_FIELDS.columnMapping
          : []),
        { column: 'nickname', variable: COMPOSER_NAME },
      ],
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(statusOf(await mappingRow(canvasElement, 'nickname'))).toBe(
      'Not in the data file',
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));
    await expect(
      await canvas.findByText(
        'Some of the columns that are mapped are not in the data file. Remove their rows, or choose a data file that has these columns.',
      ),
    ).toBeInTheDocument();

    await userEvent.click(
      within(await mappingRow(canvasElement, 'nickname')).getByRole('button', {
        name: 'Remove',
      }),
    );
    await waitFor(() =>
      expect(
        mappingRows(canvasElement).map(
          (row) =>
            within(row).getAllByRole('cell')[0]?.firstElementChild?.textContent,
        ),
      ).toEqual(['name', 'age']),
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));
    await waitFor(async () => {
      await expect(
        canvas.getByRole('status', { name: 'Save status' }),
      ).toHaveTextContent('Saved “Name Generator Roster”.');
    });
  },
};
