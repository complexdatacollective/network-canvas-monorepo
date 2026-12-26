import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useState } from 'react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { useAppIntl } from '@codaco/app-i18n/react';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type Codebook,
  type Functions,
  NODE_TYPE_SORT_KEY,
} from '@codaco/protocol-validation';
import {
  attributeName,
  functionName,
  nodeTypeFixture,
} from '@codaco/protocol-validation/testing';

import { RuleCodebookProvider } from '../rules/ruleCodebookSource.ts';
import { useStageFunctionRules } from '../rules/stageFunctionRules.ts';
import {
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from './dynamicText/editorEnvironment.ts';
import { functionRowValue } from './dynamicText/entityGroups.ts';
import {
  sortRuleGroups,
  type SortSubjectChoice,
  unofferedSortOptions,
} from './sortRules.ts';
import SortRulesField from './SortRulesField.tsx';

const PERSON = testTypeId('sort/person');
const FAMILY_MEMBER = testTypeId('sort/family member');
const NAME = testVariableId('sort/name');
const CONTACT_TYPE = testVariableId('sort/contact type');
const BORN = testVariableId('sort/born');
const SECRET = testVariableId('sort/secret');
const RELATIONSHIP = testVariableId('sort/relationship');
const AGE = testId('sort/age');
const SECRET_INITIALS = testId('sort/secret initials');
const YEARS = testId('sort/years since');
const INITIALS = testId('sort/initials');
const EXISTING = testId('sort/existing order');
const LETTERS = testId('sort/first letters');

/** What the parameters of a function can read, by the names shown. */
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({
      name: 'Person',
      variables: {
        [NAME]: { name: 'Name', type: 'text', component: 'Text' },
        [BORN]: { name: 'Born', type: 'datetime', component: 'DatePicker' },
        [SECRET]: {
          name: 'Secret',
          type: 'text',
          component: 'Text',
          encrypted: true,
        },
      },
      dynamicAttributes: {
        [AGE]: {
          name: 'Age',
          type: 'number',
          value: { value: functionName(YEARS) },
        },
        [SECRET_INITIALS]: {
          name: 'Secret initials',
          type: 'text',
          value: { value: functionName(INITIALS) },
        },
      },
      functions: {
        [YEARS]: {
          function: 'yearsSince',
          date: { value: attributeName('node', BORN) },
        },
        [INITIALS]: {
          function: 'initials',
          from: { value: attributeName('node', SECRET) },
        },
      },
    }),
    [FAMILY_MEMBER]: nodeTypeFixture({ name: 'Family member' }),
  },
};

const PERSON_SUBJECT: SortSubjectChoice = {
  nodeType: {
    id: PERSON,
    label: 'Person',
    color: 'node-color-seq-1',
    shape: 'circle',
  },
  attributes: [
    { id: NAME, label: 'Name', type: 'text' },
    {
      id: CONTACT_TYPE,
      label: 'Contact type',
      type: 'categorical',
      values: [
        { value: 'call', label: 'Phone call' },
        { value: 'in_person', label: 'In person' },
        { value: 'text', label: 'Text or messaging' },
      ],
    },
    {
      id: AGE,
      label: 'Age',
      type: 'number',
      dynamic: true,
      description: 'Whole years since the date of birth.',
    },
    {
      id: SECRET_INITIALS,
      label: 'Secret initials',
      type: 'text',
      dynamic: true,
      readsEncrypted: true,
    },
  ],
};

const FAMILY_MEMBER_SUBJECT: SortSubjectChoice = {
  nodeType: {
    id: FAMILY_MEMBER,
    label: 'Family member',
    color: 'node-color-seq-2',
    shape: 'square',
  },
  attributes: [{ id: RELATIONSHIP, label: 'Relationship', type: 'text' }],
};

const SUBJECTS = [PERSON_SUBJECT, FAMILY_MEMBER_SUBJECT];
const NODE_TYPES = [PERSON, FAMILY_MEMBER];

const LABELS: Readonly<Record<string, string>> = {
  [PERSON]: 'Person',
  [FAMILY_MEMBER]: 'Family member',
  [NAME]: 'Name',
  [CONTACT_TYPE]: 'Contact type',
  [AGE]: 'Age',
};

type SortRule = Record<string, unknown>;

/** A rule as the play functions read it: its choice, then how it sorts. */
const describeRule = (rule: SortRule, functions: Functions) => {
  const how = Array.isArray(rule.order)
    ? rule.order.map((value) => LABELS[String(value)] ?? value).join('>')
    : String(rule.direction);
  if (typeof rule.function === 'string') {
    const use = functions[rule.function];
    return `${use === undefined ? 'no function' : JSON.stringify(use)}:${how}${rule.uses === undefined ? '' : ' (incomplete)'}`;
  }
  const subject =
    typeof rule.type === 'string' ? `${LABELS[rule.type] ?? rule.type}.` : '';
  const property = String(rule.property);
  return `${subject}${LABELS[property] ?? property}:${how}`;
};

type ControlProps = Readonly<{
  initialValue?: SortRule[];
  /** The functions that the stage has. */
  initialFunctions?: Functions;
  readOnly?: boolean;
  /** Whether the field shows what a refused save says. */
  invalid?: boolean;
}>;

function Rules({
  initialValue,
  readOnly = false,
  invalid = false,
}: Omit<ControlProps, 'initialFunctions'>) {
  const intl = useAppIntl();
  const [value, setValue] = useState(initialValue);
  const source = useStageFunctionRules('nodes', NODE_TYPES);
  const functions = useMemo(() => source?.functions ?? {}, [source]);

  const groups = useMemo(
    () =>
      sortRuleGroups({
        site: 'nodes',
        subjects: SUBJECTS,
        source,
        typed: true,
        nodeTypeRuleExists: false,
        intl,
      }),
    [intl, source],
  );
  const unoffered = useMemo(
    () =>
      unofferedSortOptions({
        rules: value ?? [],
        offered: groups.flatMap(({ options }) => options),
        typed: true,
        functions,
        intl,
      }),
    [functions, groups, intl, value],
  );

  return (
    <div className="max-w-4xl p-6">
      <SortRulesField
        name="sortOrder"
        value={value}
        onChange={setValue}
        addButtonLabel="Add new sort rule"
        emptyStateMessage="No sort rules yet."
        typed
        groups={groups}
        unoffered={unoffered}
        source={source}
        readOnly={readOnly}
        aria-invalid={invalid}
      />
      <output data-testid="reported-rules" className="text-xs">
        {value === undefined
          ? 'none'
          : value.map((rule) => describeRule(rule, functions)).join(', ')}
      </output>
    </div>
  );
}

/**
 * The field on its own, with the choices that a stage editor builds for it, a
 * stage's functions, and the rules that it last reported written out below it.
 */
function Control({ initialFunctions = {}, ...rules }: ControlProps) {
  const [definitions, setDefinitions] = useState<TextDefinitions>({
    conditions: {},
    functions: initialFunctions,
  });
  const owner = useMemo(
    (): EditorOwner => ({
      owner: { kind: 'stage' },
      definitions,
      writeDefinitions: setDefinitions,
    }),
    [definitions],
  );
  return (
    <DialogProvider>
      <RuleCodebookProvider
        value={{ codebook: CODEBOOK, wholeCodebook: CODEBOOK }}
      >
        <EditorOwnerContext value={owner}>
          <Rules {...rules} />
        </EditorOwnerContext>
      </RuleCodebookProvider>
    </DialogProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Sort rules',
  component: Control,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'One ordered list of sort rules. Each rule chooses what it sorts by in its “Sort by” list: the node type, an attribute of one node type, which can be a dynamic one, or a function. The list has the node type first, then the attributes under the name of their node type, and then the functions, with Existing order at the top. A choice that cannot be made is dimmed, and choosing it shows the reason. A function with parameters can be chosen in several rules, and its parameters are shown below its rule. A rule that sorts by node type, or by a categorical or ordinal attribute, puts the values in order in a reorderable list. Any other rule sorts in a direction. The rules apply in the order of the list, and each rule orders the nodes that the rules before it left tied. An empty list is saved as no sort rules.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof Control>;

export default meta;
type Story = StoryObj<typeof meta>;

const reported = (canvasElement: HTMLElement) =>
  within(canvasElement).getByTestId('reported-rules').textContent;

/** Every rule's “Sort by” picker, named by its label and its current choice. */
const sortByPickers = (canvasElement: HTMLElement) =>
  within(canvasElement).getAllByRole('combobox', { name: /^Sort by/u });

const openPicker = async (picker: HTMLElement) => {
  await userEvent.click(picker);
  const search = await screen.findByRole('combobox', {
    name: 'Find an attribute or function',
  });
  await waitFor(() => expect(search).toHaveFocus());
  return screen.getByRole('listbox');
};

const choose = async (picker: HTMLElement, name: string) => {
  const list = await openPicker(picker);
  const option = within(list).getByRole('option', { name });
  option.scrollIntoView({ block: 'nearest' });
  await userEvent.click(option);
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
};

const BY_TYPE = {
  id: 'by-type',
  property: NODE_TYPE_SORT_KEY,
  order: [PERSON, FAMILY_MEMBER],
};
const BY_NAME = {
  id: 'by-name',
  type: PERSON,
  property: NAME,
  direction: 'desc',
};

/** No rules: the list says so, and a new rule starts with nothing chosen. */
export const NoRules: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('No sort rules yet.')).toBeVisible();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Add new sort rule' }),
    );
    const [attribute] = sortByPickers(canvasElement);
    if (attribute === undefined) throw new Error('The rule is not shown.');
    await expect(attribute).toHaveAccessibleName(
      'Sort by Select an attribute or function',
    );
    await choose(attribute, 'Name');
    await userEvent.selectOptions(
      canvas.getByRole('combobox', { name: 'Direction' }),
      'asc',
    );

    await expect(reported(canvasElement)).toBe('Person.Name:asc');
  },
};

/**
 * The “Sort by” list of a rule on a stage that shows two node types, left open.
 * The node type is listed first, then the attributes of each node type,
 * dynamic ones among them, then the functions, with Existing order at the top. The node
 * type is dimmed, because the first rule already sorts by it.
 */
export const SortByListOpen: Story = {
  args: { initialValue: [BY_TYPE, BY_NAME] },
  play: async ({ canvasElement }) => {
    const byName = sortByPickers(canvasElement)[1];
    if (byName === undefined) throw new Error('The second rule is not shown.');
    const list = await openPicker(byName);

    await expect(
      within(list)
        .getAllByRole('option')
        .map((option) => option.dataset.attributeId),
    ).toEqual([
      NODE_TYPE_SORT_KEY,
      JSON.stringify([PERSON, AGE]),
      JSON.stringify([PERSON, CONTACT_TYPE]),
      JSON.stringify([PERSON, NAME]),
      JSON.stringify([PERSON, SECRET_INITIALS]),
      JSON.stringify([FAMILY_MEMBER, RELATIONSHIP]),
      functionRowValue('existingOrder', 'node'),
      functionRowValue('nodeNumber', 'node'),
      functionRowValue('findAttribute', 'node'),
      functionRowValue('firstLetters', 'node'),
      functionRowValue('initials', 'node'),
      functionRowValue('add', undefined),
      functionRowValue('subtract', undefined),
      functionRowValue('multiply', undefined),
      functionRowValue('divide', undefined),
      functionRowValue('average', undefined),
      functionRowValue('yearsSince', undefined),
    ]);
    await expect(
      within(list).getByRole('option', { name: 'Existing order' }),
    ).toHaveAccessibleDescription(
      'The order in which the nodes were added to the interview.',
    );
    await expect(
      within(list).getByRole('option', { name: 'Node type' }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

/** Existing order has no parameters: the rule needs only a direction. */
export const ExistingOrder: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Add new sort rule' }),
    );
    const [sortBy] = sortByPickers(canvasElement);
    if (sortBy === undefined) throw new Error('The rule is not shown.');
    await choose(sortBy, 'Existing order');
    await expect(sortBy).toHaveAccessibleName('Sort by Existing order');
    await userEvent.selectOptions(
      canvas.getByRole('combobox', { name: 'Direction' }),
      'desc',
    );
    await expect(reported(canvasElement)).toBe(
      '{"function":"existingOrder","about":"node"}:desc',
    );
  },
};

/**
 * A function with parameters shows them below its rule. Until each has a
 * value, the function is kept in the rule and is not one of the stage's.
 */
export const FunctionWithParameters: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Add new sort rule' }),
    );
    const [sortBy] = sortByPickers(canvasElement);
    if (sortBy === undefined) throw new Error('The rule is not shown.');
    await choose(sortBy, 'First letters (text, how many)');
    await expect(reported(canvasElement)).toBe(
      'no function:undefined (incomplete)',
    );

    await userEvent.click(canvas.getByRole('combobox', { name: /^Text/u }));
    const values = await screen.findByRole('listbox');
    await userEvent.click(within(values).getByRole('option', { name: 'Name' }));
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    await waitFor(async () => {
      await expect(reported(canvasElement)).toBe(
        `${JSON.stringify({
          function: 'firstLetters',
          from: { value: attributeName('node', NAME) },
          count: { number: 1 },
        })}:undefined`,
      );
    });
  },
};

/**
 * After a save is refused, a parameter without a value says what it needs.
 */
export const IncompleteFunction: Story = {
  args: {
    invalid: true,
    initialValue: [
      {
        id: 'by-letters',
        function: LETTERS,
        uses: {
          [LETTERS]: {
            function: 'firstLetters',
            role: 'node',
            parameters: { count: { number: 1 } },
          },
        },
        direction: 'asc',
      },
    ],
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('Choose a value.'),
    ).toBeVisible();
  },
};

/**
 * Two rules by the same function with other parameters, and one by Existing
 * order. In the list of the first rule, First letters can still be chosen, but
 * Existing order cannot, because it would be the same in both rules.
 */
export const FunctionUsedByAnotherRule: Story = {
  args: {
    initialFunctions: {
      [EXISTING]: { function: 'existingOrder', about: 'node' },
      [LETTERS]: {
        function: 'firstLetters',
        from: { value: attributeName('node', NAME) },
        count: { number: 2 },
      },
    },
    initialValue: [
      BY_NAME,
      { id: 'by-letters', function: LETTERS, direction: 'asc' },
      { id: 'by-existing', function: EXISTING, direction: 'asc' },
    ],
  },
  play: async ({ canvasElement }) => {
    const [byName] = sortByPickers(canvasElement);
    if (byName === undefined) throw new Error('The first rule is not shown.');
    const list = await openPicker(byName);
    await expect(
      within(list).getByRole('option', { name: 'Existing order' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await expect(
      within(list).getByRole('option', {
        name: 'First letters (text, how many)',
      }),
    ).not.toHaveAttribute('aria-disabled');
    await userEvent.keyboard('{Escape}');
  },
};

/**
 * A dynamic attribute that uses an encrypted answer is dimmed. Choosing it
 * selects nothing and says why.
 */
export const EncryptedDynamicAttribute: Story = {
  args: { initialValue: [BY_NAME] },
  play: async ({ canvasElement }) => {
    const [byName] = sortByPickers(canvasElement);
    if (byName === undefined) throw new Error('The rule is not shown.');
    const list = await openPicker(byName);
    const secret = within(list).getByRole('option', {
      name: 'Secret initials',
    });
    secret.scrollIntoView({ block: 'nearest' });
    await userEvent.click(secret);
    await waitFor(() => expect(secret).toHaveAttribute('data-revealed'));
    await expect(secret).toHaveAccessibleDescription(
      expect.stringContaining(
        'This value uses an encrypted answer, so it cannot be used to sort.',
      ),
    );
    await expect(reported(canvasElement)).toBe('Person.Name:desc');
  },
};

/**
 * The “Sort by” list of the first rule, left open, while the second rule
 * sorts by the Name of a Person. That attribute is dimmed under its node type.
 */
export const AttributeUsedByAnotherRule: Story = {
  args: {
    initialValue: [BY_TYPE, BY_NAME],
  },
  play: async ({ canvasElement }) => {
    const byType = sortByPickers(canvasElement)[0];
    if (byType === undefined) throw new Error('The first rule is not shown.');
    const list = await openPicker(byType);

    const name = within(list).getByRole('option', { name: /^Name/u });
    await expect(name).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Escape}');
  },
};

/**
 * A stage that shows two node types. A Node type rule puts the types in
 * order, and moving the first type down by keyboard reports the new order.
 * Choosing the node type again in the second rule selects nothing and says
 * why.
 */
export const NodeTypeRule: Story = {
  args: {
    initialValue: [BY_TYPE, BY_NAME],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [byType, byName, ...others] = sortByPickers(canvasElement);
    if (byType === undefined || byName === undefined) {
      throw new Error('The two rules are not shown.');
    }
    await expect(others).toHaveLength(0);
    await expect(byType).toHaveAccessibleName('Sort by Node type');
    await expect(byName).toHaveAccessibleName('Sort by Name');

    const list = await openPicker(byName);
    const nodeType = within(list).getByRole('option', { name: 'Node type' });
    nodeType.scrollIntoView({ block: 'nearest' });
    await userEvent.click(nodeType);
    await waitFor(() => expect(nodeType).toHaveAttribute('data-revealed'));
    await expect(nodeType).toHaveAccessibleDescription(
      expect.stringContaining(
        'Another sort rule in this list already sorts by this.',
      ),
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());

    const order = canvas.getByRole('list', { name: 'Order of node types' });
    await expect(
      within(order)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Person', 'Family member']);

    within(order)
      .getByRole('button', { name: 'Reorder “Person” (1 of 2)' })
      .focus();
    await userEvent.keyboard('{ArrowDown}');

    await waitFor(async () => {
      await expect(reported(canvasElement)).toBe(
        `${NODE_TYPE_SORT_KEY}:Family member>Person, Person.Name:desc`,
      );
    });
  },
};

/**
 * A categorical attribute starts a rule that orders its options in codebook
 * order, with no direction.
 */
export const CategoricalAttribute: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Add new sort rule' }),
    );
    const [attribute] = sortByPickers(canvasElement);
    if (attribute === undefined) throw new Error('The rule is not shown.');
    await choose(attribute, 'Contact type');

    const order = await canvas.findByRole('list', { name: 'Order of values' });
    await expect(
      within(order)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Phone call', 'In person', 'Text or messaging']);
    await expect(
      canvas.queryByRole('combobox', { name: 'Direction' }),
    ).toBeNull();
    await expect(reported(canvasElement)).toBe(
      'Person.Contact type:call>in_person>text',
    );
  },
};

/**
 * A rule that names a deleted attribute is shown as it is, with the reason
 * that it cannot stay. Deleting the last rule asks first, and then reports no
 * sort rules at all.
 */
export const RuleNamingDeletedAttribute: Story = {
  args: {
    initialValue: [
      { id: 'deleted', type: PERSON, property: 'gone', direction: 'asc' },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [attribute] = sortByPickers(canvasElement);
    await expect(attribute).toHaveAccessibleName('Sort by gone');
    await expect(attribute).toHaveAccessibleDescription(
      expect.stringContaining(
        'This rule points at an attribute no longer in the codebook. Choose another or delete the rule.',
      ),
    );

    await userEvent.click(
      canvas.getByRole('button', { name: 'Delete sort rule' }),
    );
    const confirm = await screen.findByRole('dialog', {
      name: 'Delete this item?',
    });
    await userEvent.click(
      within(confirm).getByRole('button', { name: 'Delete item' }),
    );

    await waitFor(async () => {
      await expect(reported(canvasElement)).toBe('none');
    });
  },
};

/**
 * A rule whose function the stage no longer has is shown with the reason, and
 * another function can be chosen in its place.
 */
export const RuleNamingDeletedFunction: Story = {
  args: {
    initialValue: [{ id: 'deleted', function: EXISTING, direction: 'asc' }],
  },
  play: async ({ canvasElement }) => {
    const [sortBy] = sortByPickers(canvasElement);
    await expect(sortBy).toHaveAccessibleDescription(
      expect.stringContaining(
        'The function that this rule sorts by is no longer in the protocol. Choose another one or delete the rule.',
      ),
    );

    if (sortBy === undefined) throw new Error('The rule is not shown.');
    await choose(sortBy, 'Existing order');
    await expect(sortBy).not.toHaveAccessibleDescription(
      expect.stringContaining('no longer in the protocol'),
    );
    await expect(reported(canvasElement)).toBe(
      '{"function":"existingOrder","about":"node"}:undefined',
    );
  },
};

/** Read-only: the rules are shown, and none of them can be changed. */
export const ReadOnly: Story = {
  args: {
    readOnly: true,
    initialValue: [
      { id: 'by-name', type: PERSON, property: NAME, direction: 'asc' },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [attribute] = sortByPickers(canvasElement);
    await expect(attribute).toHaveAccessibleName('Sort by Name');
    await expect(attribute).toHaveAttribute('aria-disabled', 'true');
    await expect(
      canvas.getByRole('button', { name: 'Delete sort rule' }),
    ).toBeDisabled();
  },
};
