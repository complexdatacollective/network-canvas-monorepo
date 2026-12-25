import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import Field from '@codaco/fresco-ui/form/Field/Field';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { contrastRatio } from '@codaco/fresco-ui/storybook-support/colorContrast';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testVariableId } from '@codaco/protocol-builder-core/testing/testId';

import type { CodebookSubject } from '../protocol-context.ts';
import type { DataFileColumn } from '../resources/types.ts';
import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import type { InMemoryHost } from '../testing/host/createInMemoryHost.ts';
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
const AGE = fixtureVariableId(PERSON_TYPE, 'age');
const COMPOSER_NAME = fixtureVariableId(PERSON_TYPE, 'composerName');
const CONTACT_TYPE = fixtureVariableId(PERSON_TYPE, 'contactType');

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

/**
 * The file with a column of true and false values for two of the options of
 * the categorical attribute `contactType`: "In person" and "Phone or video
 * call".
 */
const WITH_OPTION_COLUMNS: readonly DataFileColumn[] = [
  COLUMNS[0] as DataFileColumn,
  {
    heading: 'met_in_person',
    inferredType: { type: 'text' },
    sampleValues: ['true', 'false', 'TRUE'],
    storableTypes: ['boolean'],
    optionValues: ['true', 'false', 'TRUE'],
  },
  {
    heading: 'called',
    inferredType: { type: 'text' },
    sampleValues: ['false', 'true'],
    storableTypes: ['boolean'],
    optionValues: ['false', 'true'],
  },
];

/** Where the story's form keeps the mapping. */
const MAPPING_FIELD = 'storyColumnMapping';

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
          'Maps each column of a data file, in the order of the file, to an attribute of the node type that the nodes made from the file belong to. A column can be stored in any attribute that can store all of its values, in a new attribute, or in none. The type of a new attribute is chosen as it is created. A column that is not mapped is not included in the nodes. A row whose column the file no longer has is marked and can be removed.',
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

/**
 * The heading of the row's column: the first of the pieces of text from the
 * file in its cell. Samples of the values, and any problem, are under it.
 */
const headingOf = (row: HTMLElement) =>
  within(row).getAllByRole('cell')[0]?.querySelector('[dir="auto"]')
    ?.textContent;

/** The row for the column with this heading. */
const rowOf = async (canvasElement: HTMLElement, heading: string) => {
  let found: HTMLElement | undefined;
  await waitFor(() => {
    found = rowsOf(canvasElement).find((row) => headingOf(row) === heading);
    if (found === undefined) throw new Error(`There is no ${heading} row.`);
  });
  if (found === undefined) throw new Error(`There is no ${heading} row.`);
  return found;
};

/** What a row's attribute control shows: an attribute, or none. */
const attributeOf = (row: HTMLElement) =>
  within(row).getByRole('combobox').textContent;

/**
 * One column stored in the attribute whose name matches its heading, and one
 * left out: each row says which, in the order of the file.
 */
export const OneColumnMapped: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();

    await expect(attributeOf(await rowOf(canvasElement, 'name'))).toBe('name');
    await expect(attributeOf(await rowOf(canvasElement, 'age'))).toBe(
      'Not mapped',
    );
    await expect(rowsOf(canvasElement).map((row) => headingOf(row))).toEqual([
      'name',
      'age',
    ]);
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
    await expect(missing).toHaveTextContent('Not in the data file');

    await userEvent.click(
      within(missing).getByRole('button', { name: /Remove/ }),
    );
    await waitFor(() =>
      expect(rowsOf(canvasElement).map((row) => headingOf(row))).toEqual([
        'name',
        'age',
      ]),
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
    const attribute = within(row).getByRole('combobox');
    await expect(attribute).toHaveAttribute('aria-disabled', 'true');
  },
};

/**
 * A column of words mapped to a number attribute: its row says that the values
 * cannot be stored, and why. In its attribute list, the number attributes
 * are dimmed, and choosing one shows the reason.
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
    const attribute = within(row).getByRole('combobox');
    await expect(attribute).toHaveAccessibleDescription(
      expect.stringContaining('Some values in this column are not numbers.'),
    );

    const list = within(document.body);
    await userEvent.click(attribute);
    const age = await list.findByRole('option', { name: /^age/ });
    await expect(age).toHaveAttribute('aria-disabled', 'true');
    age.scrollIntoView({ block: 'nearest' });
    await userEvent.click(age);
    await waitFor(() =>
      expect(age).toHaveAccessibleDescription(
        expect.stringContaining('Some values in this column are not numbers.'),
      ),
    );
    // A text attribute can store any value.
    await expect(
      list.getByRole('option', { name: /^composerName/ }),
    ).not.toHaveAttribute('aria-disabled', 'true');
    const surface = age.closest<HTMLElement>('[data-attribute-picker-popup]');
    if (surface === null) throw new Error('No popup around the list.');

    // An attribute that cannot be chosen is dimmed, but the reason under it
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
    const reason = within(age).getByText(
      'Some values in this column are not numbers.',
    );
    await expect(opacityUpTo(reason)).toBe(1);
    await expect(
      contrastRatio(
        getComputedStyle(reason).color,
        getComputedStyle(surface).backgroundColor,
      ),
    ).toBeGreaterThanOrEqual(4.5);
    const pill = within(age).getByText('age', { exact: true });
    await expect(opacityUpTo(pill)).toBeLessThanOrEqual(0.5);
    await userEvent.keyboard('{Escape}');
  },
};

/**
 * Creating an attribute from a row: its type is chosen in place of the list,
 * from the types that can store every value of the column.
 */
export const ChoosingTheTypeOfANewAttribute: Story = {
  args: {
    children: (
      <Mapping
        columns={WITH_TEXT_COLUMNS}
        initialValue={[{ column: 'name', variable: NAME }]}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();

    await userEvent.click(
      within(await rowOf(canvasElement, 'nickname')).getByRole('combobox'),
    );
    await userEvent.click(
      await within(document.body).findByRole('option', {
        name: 'Create a new attribute named “nickname”',
      }),
    );
    const row = within(await rowOf(canvasElement, 'nickname'));
    await row.findByRole('menuitem', { name: /^Text/ });
    await expect(row.getAllByRole('menuitem')).toHaveLength(3);
    await expect(
      row.getByRole('menuitem', { name: /^Categorical/ }),
    ).toBeVisible();
    await expect(row.getByRole('menuitem', { name: /^Ordinal/ })).toBeVisible();
  },
};

/**
 * An attribute of the person type that nothing in the protocol uses, with a
 * name as long as `composerName`. Its name contains neither "name" nor
 * "label", so the starting Label does not look at it. `age` is used only by the roster stage that
 * the stories edit, and neither name is cut short.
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

/**
 * Checks that the table fits its section, and that the names of the attributes
 * mapped to `age` and `nickname` are shown whole.
 */
const expectTableFits = async (canvasElement: HTMLElement) => {
  await awaitPassiveEffects();

  const table = within(canvasElement).getByRole('table');
  const scroller = table.parentElement;
  if (scroller === null) throw new Error('The table has no scroller.');
  await expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.clientWidth);

  for (const [heading, name] of [
    ['age', 'age'],
    ['nickname', 'hometownCity'],
  ] as const) {
    const attribute = within(await rowOf(canvasElement, heading)).getByRole(
      'combobox',
    );
    await expect(attribute).toHaveTextContent(name);
    // The control's value cuts a name that does not fit short with an
    // ellipsis; the whole name fits when it is no wider than its box.
    const value = attribute.firstElementChild;
    if (value === null) throw new Error('The attribute has no value.');
    await expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth);
  }
};

/** The width of the stage editor's section at 1024 pixels. */
export const FitsANarrowSection: Story = {
  args: sectionOfWidth(614),
  play: async ({ canvasElement }) => {
    await expectTableFits(canvasElement);
  },
};

/** The width of the stage editor's section at 1440 pixels. */
export const FitsAWideSection: Story = {
  args: sectionOfWidth(790),
  play: async ({ canvasElement }) => {
    await expectTableFits(canvasElement);
  },
};

/**
 * Columns of true and false values mapped to the options of a categorical
 * attribute. A column whose values are all true or false can be stored in
 * one option, listed after its attribute as "contactType › In person". An
 * option that another column is stored in cannot be chosen, and neither can
 * the attribute itself while columns are stored in its options. A column of
 * names is not offered the options.
 */
export const ColumnsMappedToOptions: Story = {
  args: {
    children: (
      <Mapping
        columns={WITH_OPTION_COLUMNS}
        initialValue={[
          { column: 'name', variable: NAME },
          {
            column: 'met_in_person',
            variable: CONTACT_TYPE,
            option: 'in_person',
          },
        ]}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();

    const mapped = await rowOf(canvasElement, 'met_in_person');
    const held = within(mapped).getByRole('combobox');
    await expect(held).toHaveTextContent('contactType › In person');
    await expect(attributeOf(await rowOf(canvasElement, 'called'))).toBe(
      'Not mapped',
    );

    const attribute = within(await rowOf(canvasElement, 'called')).getByRole(
      'combobox',
    );
    const list = within(document.body);
    await userEvent.click(attribute);
    const used = 'The “met_in_person” column already uses this attribute.';
    const inPerson = await list.findByRole('option', {
      name: /^contactType › In person/,
    });
    await expect(inPerson).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(inPerson);
    await expect(await within(inPerson).findByText(used)).toBeVisible();
    const whole = list.getByRole('option', { name: /^contactType(?! ›)/ });
    await expect(whole).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(whole);
    await expect(await within(whole).findByText(used)).toBeVisible();
    const call = list.getByRole('option', {
      name: /^contactType › Phone or video call/,
    });
    await expect(call).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(call);

    await waitFor(async () =>
      expect(attributeOf(await rowOf(canvasElement, 'called'))).toBe(
        'contactType › Phone or video call',
      ),
    );
    const chosen = within(await rowOf(canvasElement, 'called')).getByRole(
      'combobox',
    );
    await expect(chosen).toHaveTextContent('contactType › Phone or video call');

    // A column of names cannot be stored in an option.
    await userEvent.click(
      within(await rowOf(canvasElement, 'name')).getByRole('combobox'),
    );
    await list.findByRole('option', { name: /^name/ });
    await expect(list.queryByRole('option', { name: / › / })).toBeNull();
    await userEvent.keyboard('{Escape}');
  },
};

/**
 * Two columns mapped to options of `contactType`, the first of them a column
 * with no values, which any attribute could store. In the first column's row
 * the whole attribute cannot be chosen, because the second column is still
 * mapped to one of its options.
 */
export const TheWholeAttributeFromTheFirstOptionColumn: Story = {
  args: {
    children: (
      <Mapping
        columns={[
          COLUMNS[0] as DataFileColumn,
          {
            heading: 'blank',
            inferredType: { type: 'text' },
            sampleValues: [],
            storableTypes: ['number', 'scalar', 'boolean', 'datetime'],
            optionValues: [],
          },
          WITH_OPTION_COLUMNS[2] as DataFileColumn,
        ]}
        initialValue={[
          { column: 'name', variable: NAME },
          { column: 'blank', variable: CONTACT_TYPE, option: 'in_person' },
          { column: 'called', variable: CONTACT_TYPE, option: 'call' },
        ]}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();

    const attribute = within(await rowOf(canvasElement, 'blank')).getByRole(
      'combobox',
    );
    await expect(attribute).toHaveTextContent('contactType › In person');
    await userEvent.click(attribute);
    const whole = await within(document.body).findByRole('option', {
      name: /^contactType(?! ›)/,
    });
    await expect(whole).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(whole);
    await expect(
      await within(whole).findByText(
        'The “called” column already uses this attribute.',
      ),
    ).toBeVisible();
    await userEvent.keyboard('{Escape}');
  },
};

/**
 * A column mapped to an option, after the data file was replaced by one whose
 * column has values other than true and false: the row says that the values
 * cannot be stored, and why.
 */
export const AnOptionColumnThatIsNotTrueOrFalse: Story = {
  args: {
    children: (
      <Mapping
        columns={WITH_TEXT_COLUMNS}
        initialValue={[
          { column: 'name', variable: NAME },
          { column: 'nickname', variable: CONTACT_TYPE, option: 'call' },
        ]}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();

    const row = await rowOf(canvasElement, 'nickname');
    const attribute = within(row).getByRole('combobox');
    await expect(attribute).toHaveTextContent(
      'contactType › Phone or video call',
    );
    await expect(attribute).toHaveAccessibleDescription(
      expect.stringContaining(
        'Some values in this column are not Boolean values (true or false).',
      ),
    );
  },
};

/**
 * A column mapped to an option that the data file no longer has: its row
 * names the attribute and the option, and Remove takes it out of the mapping.
 */
export const AnOptionColumnTheFileNoLongerHas: Story = {
  args: {
    children: (
      <Mapping
        initialValue={[
          { column: 'name', variable: NAME },
          { column: 'texted', variable: CONTACT_TYPE, option: 'text' },
        ]}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();

    const missing = await rowOf(canvasElement, 'texted');
    await expect(missing).toHaveTextContent('Not in the data file');
    await expect(missing).toHaveTextContent('contactType › Text or messaging');
  },
};
