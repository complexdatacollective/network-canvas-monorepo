import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import Field from '@codaco/fresco-ui/form/Field/Field';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { contrastRatio } from '@codaco/fresco-ui/storybook-support/colorContrast';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import type { CodebookSubject } from '../protocol-context.ts';
import type { DataFileColumn } from '../resources/types.ts';
import type { ColumnMappingOwner } from '../sections/data-file-columns/useColumnMapping.ts';
import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import type { InMemoryHost } from '../testing/host/createInMemoryHost.ts';
import {
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../testing/protocolFixture.ts';
import { testVariableId } from '../testing/testId.ts';
import ColumnMappingField from './ColumnMappingField.tsx';

const PERSON_TYPE = { entity: 'node', typeName: 'person' } as const;
const PERSON: CodebookSubject = {
  entity: 'node',
  type: fixtureTypeId('node', 'person'),
};
const NAME = fixtureVariableId(PERSON_TYPE, 'name');
const AGE = fixtureVariableId(PERSON_TYPE, 'age');
const COMPOSER_NAME = fixtureVariableId(PERSON_TYPE, 'composerName');

/** A data file with a `name` column and then an `age` column. */
const COLUMNS: readonly DataFileColumn[] = [
  {
    heading: 'name',
    inferredType: { type: 'text' },
    sampleValues: ['Ada Lovelace', 'Grace Hopper', 'Alan Turing'],
    storableTypes: [],
    optionValues: ['Ada Lovelace', 'Grace Hopper', 'Alan Turing'],
  },
  {
    heading: 'age',
    inferredType: { type: 'number' },
    sampleValues: ['36', '85', '41'],
    storableTypes: ['number', 'scalar'],
    optionValues: [36, 85, 41],
  },
];

/**
 * The same file with a `nickname` column of words and an `email` column of
 * long values, which no number, Boolean, date, categorical or ordinal
 * attribute of the fixture can store.
 */
const WITH_TEXT_COLUMNS: readonly DataFileColumn[] = [
  ...COLUMNS,
  {
    heading: 'nickname',
    inferredType: { type: 'text' },
    sampleValues: ['Ama', 'B'],
    storableTypes: [],
    optionValues: ['Ama', 'B'],
  },
  {
    heading: 'parent_email',
    inferredType: { type: 'text' },
    sampleValues: [
      'amara.okafor@example.org',
      'beto.hernandez@example.org',
      'zed@example.org',
    ],
    storableTypes: [],
    optionValues: [
      'amara.okafor@example.org',
      'beto.hernandez@example.org',
      'zed@example.org',
    ],
  },
];

/** Where the story's form keeps the mapping. */
const MAPPING_FIELD = 'storyColumnMapping';

/** The roster stage's own mapping, of the fixture's roster file. */
const STAGE_MAPPING: ColumnMappingOwner = { kind: 'stage' };
const ROSTER_FILE = 'roster_data';

function Mapping({
  initialValue,
  readOnly = false,
  columns = COLUMNS,
}: Readonly<{
  initialValue: Record<string, unknown>[];
  readOnly?: boolean;
  columns?: readonly DataFileColumn[];
}>) {
  return (
    <Field<typeof ColumnMappingField>
      name={MAPPING_FIELD}
      component={ColumnMappingField}
      label="Data file columns"
      columns={columns}
      subject={PERSON}
      resourceId={ROSTER_FILE}
      owner={STAGE_MAPPING}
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

/**
 * A column of words mapped to a number attribute: its row says that the
 * values cannot be stored, and why. In its list, the attributes that cannot
 * store the column's values cannot be chosen, with the reason beside them,
 * while a text attribute can.
 */
export const AttributesThatCannotStoreTheValues: Story = {
  args: {
    children: (
      <Mapping
        columns={WITH_TEXT_COLUMNS}
        initialValue={[
          { column: 'name', variable: NAME },
          { column: 'nickname', variable: AGE },
        ]}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();

    const row = await rowOf(canvasElement, 'nickname');
    await expect(statusOf(row)).toBe('Cannot be stored');
    const [attribute] = within(row).getAllByRole('combobox');
    if (attribute === undefined) throw new Error('The row has no list.');
    await expect(attribute).toHaveAccessibleDescription(
      'Some values in this column are not numbers.',
    );

    await userEvent.click(attribute);
    const list = within(document.body);
    const flagged = await list.findByRole('option', { name: /^flagged/ });
    await expect(flagged).toHaveAttribute('aria-disabled', 'true');
    await expect(flagged).toHaveAccessibleDescription(
      'Some values in this column are not Boolean values (true or false).',
    );
    // The words are not options of a categorical attribute either.
    const contactType = list.getByRole('option', { name: /^contactType/ });
    await expect(contactType).toHaveAttribute('aria-disabled', 'true');
    const composer = list.getByRole('option', { name: /^composerName/ });
    await expect(composer).not.toHaveAttribute('aria-disabled', 'true');

    // The list is as wide as its control, so the description of the choice
    // that creates an attribute wraps rather than widening the list.
    const popup = list.getByRole('listbox');
    await expect(popup.getBoundingClientRect().width).toBeLessThanOrEqual(
      Math.max(attribute.getBoundingClientRect().width, 320) + 1,
    );
    // It starts at the control's start, also when it is wider than the
    // control.
    const surface = popup.parentElement;
    if (surface === null) throw new Error('No popup around the list.');
    await expect(
      Math.abs(
        surface.getBoundingClientRect().left -
          attribute.getBoundingClientRect().left,
      ),
    ).toBeLessThan(1);

    // An attribute that cannot be chosen is dimmed, but the reason beside it
    // is not: it is the only thing that says why.
    const opacityUpTo = (element: Element) => {
      let opacity = 1;
      for (
        let node: Element | null = element;
        node !== null && node !== surface;
        node = node.parentElement
      ) {
        opacity *= Number(getComputedStyle(node).opacity);
      }
      return opacity;
    };
    const reason = within(flagged).getByText(
      'Some values in this column are not Boolean values (true or false).',
    );
    await expect(opacityUpTo(reason)).toBe(1);
    await expect(
      contrastRatio(
        getComputedStyle(reason).color,
        getComputedStyle(surface).backgroundColor,
      ),
    ).toBeGreaterThanOrEqual(4.5);
    const pill = within(flagged).getByText('flagged');
    await expect(opacityUpTo(pill)).toBeLessThanOrEqual(0.5);
    await userEvent.keyboard('{Escape}');
  },
};

/**
 * An attribute of the person type that nothing in the protocol uses, with a
 * name as long as `composerName`. Its name contains neither "name" nor
 * "label", so the default Label does not look at it. `age` is used only by the roster stage that
 * the stories edit, so each of the two offers a Type control when a column is
 * mapped to it.
 */
const HOMETOWN_CITY = testVariableId('hometownCity');

const PERSON_SECTION = sectionId({
  kind: 'codebookNode',
  typeId: fixtureTypeId('node', 'person'),
});

const withHometownCity = (host: InMemoryHost): void => {
  const { document } = host.store.read(PERSON_SECTION);
  const variables: unknown = document.variables;
  host.store.applyAsCollaborator(PERSON_SECTION, {
    ...document,
    variables: {
      ...(typeof variables === 'object' && variables !== null ? variables : {}),
      [HOMETOWN_CITY]: { name: 'hometownCity', type: 'text' },
    },
  });
};

/**
 * The mapping of a data file whose `age` and `nickname` columns are stored in
 * attributes that nothing else uses, `age` and `hometownCity`, in a section of
 * the given width.
 */
const sectionOfWidth = (width: number) => ({
  seedEdit: withHometownCity,
  children: (
    <div style={{ width }}>
      <Mapping
        columns={WITH_TEXT_COLUMNS}
        initialValue={[
          { column: 'name', variable: NAME },
          { column: 'age', variable: AGE },
          { column: 'nickname', variable: HOMETOWN_CITY },
        ]}
      />
    </div>
  ),
});

/** The attribute control and the Type control of a row. */
const controlsOf = async (canvasElement: HTMLElement, heading: string) => {
  const row = await rowOf(canvasElement, heading);
  const attribute = within(row).getAllByRole('combobox')[0];
  if (attribute === undefined) throw new Error(`${heading} has no attribute.`);
  const type = within(row).getByRole('combobox', { name: /^Type/ });
  return { attribute, type };
};

/**
 * Checks that the table fits its section, with every status inside it, and
 * that the names of the attributes created for `age` and `nickname` are
 * shown whole, each with its Type control.
 */
const expectTableFits = async (canvasElement: HTMLElement) => {
  await awaitPassiveEffects();

  const table = within(canvasElement).getByRole('table');
  const scroller = table.parentElement;
  if (scroller === null) throw new Error('The table has no scroller.');
  await expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.clientWidth);
  const scrollerEnd = scroller.getBoundingClientRect().right;
  for (const each of rowsOf(canvasElement)) {
    const status = within(each).getAllByRole('cell').at(-1);
    await expect(
      status?.getBoundingClientRect().right ?? Infinity,
    ).toBeLessThanOrEqual(scrollerEnd + 1);
  }

  for (const [heading, name] of [
    ['age', 'age'],
    ['nickname', 'hometownCity'],
  ] as const) {
    const { attribute, type } = await controlsOf(canvasElement, heading);
    await expect(type).toBeVisible();
    await expect(attribute).toHaveTextContent(name);
    // The control's value cuts a name that does not fit short with an
    // ellipsis; the whole name fits when it is no wider than its box.
    const value = attribute.firstElementChild;
    if (value === null) throw new Error('The attribute has no value.');
    await expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth);
  }
};

/** Whether a row's Type control is beside its attribute control. */
const typeIsBeside = async (canvasElement: HTMLElement, heading: string) => {
  const { attribute, type } = await controlsOf(canvasElement, heading);
  const attributeBox = attribute.getBoundingClientRect();
  const typeBox = type.getBoundingClientRect();
  return (
    typeBox.left >= attributeBox.right && typeBox.top < attributeBox.bottom
  );
};

/**
 * The width of the stage editor's section at 1024 pixels: the table fits
 * without scrolling sideways, and the Type control of a new attribute moves
 * under its attribute control, so that the attribute's name is shown whole.
 */
export const FitsANarrowSection: Story = {
  args: sectionOfWidth(614),
  play: async ({ canvasElement }) => {
    await expectTableFits(canvasElement);
    await expect(await typeIsBeside(canvasElement, 'nickname')).toBe(false);
  },
};

/**
 * The width of the stage editor's section at 1440 pixels: the Type control
 * of a new attribute is beside its attribute control when the attribute's
 * whole name fits there (`age`), and under it when it does not
 * (`hometownCity`).
 */
export const FitsAWideSection: Story = {
  args: sectionOfWidth(790),
  play: async ({ canvasElement }) => {
    await expectTableFits(canvasElement);
    await expect(await typeIsBeside(canvasElement, 'age')).toBe(true);
    await expect(await typeIsBeside(canvasElement, 'nickname')).toBe(false);
  },
};
