import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useState } from 'react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { useAppIntl } from '@codaco/app-i18n/react';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { NODE_TYPE_SORT_KEY } from '@codaco/protocol-validation';

import {
  sortAttributeOptions,
  sortRuleKey,
  type SortSubjectChoice,
  unusableSortAttributeOptions,
} from './sortRules.ts';
import SortRulesField from './SortRulesField.tsx';

const PERSON = 'person';
const FAMILY_MEMBER = 'family-member';

const PERSON_SUBJECT: SortSubjectChoice = {
  nodeType: {
    id: PERSON,
    label: 'Person',
    color: 'node-color-seq-1',
    shape: 'circle',
  },
  attributes: [
    { id: 'name', label: 'Name', type: 'text' },
    {
      id: 'contactType',
      label: 'Contact type',
      type: 'categorical',
      values: [
        { value: 'call', label: 'Phone call' },
        { value: 'in_person', label: 'In person' },
        { value: 'text', label: 'Text or messaging' },
      ],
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
  attributes: [{ id: 'relationship', label: 'Relationship', type: 'text' }],
};

type SortRule = Record<string, unknown>;

/** A rule as the play functions read it: its choice, then how it sorts. */
const describeRule = (rule: SortRule) => {
  const subject = typeof rule.type === 'string' ? `${rule.type}.` : '';
  const how = Array.isArray(rule.order)
    ? rule.order.join('>')
    : String(rule.direction);
  return `${subject}${String(rule.property)}:${how}`;
};

/**
 * The field on its own, with the Attribute choices that a stage editor builds
 * for it, and the rules that it last reported written out below it.
 */
function Control({
  subjects,
  initialValue,
  readOnly = false,
}: Readonly<{
  subjects: readonly SortSubjectChoice[];
  initialValue?: SortRule[];
  readOnly?: boolean;
}>) {
  const intl = useAppIntl();
  const [value, setValue] = useState(initialValue);
  const rules = useMemo(() => value ?? [], [value]);

  const options = useMemo(() => {
    const offered = sortAttributeOptions({
      subjects,
      typed: true,
      nodeTypeRuleExists: false,
      intl,
    });
    return [
      ...offered,
      ...unusableSortAttributeOptions(rules, offered, true, intl),
    ];
  }, [intl, rules, subjects]);
  const unusableRules = rules.filter((rule) => {
    const key = sortRuleKey(rule, true);
    return options.some(
      (option) => option.key === key && option.unusableReason !== undefined,
    );
  }).length;

  return (
    <DialogProvider>
      <div className="max-w-3xl p-6">
        <SortRulesField
          name="sortOrder"
          value={value}
          onChange={setValue}
          addButtonLabel="Add new sort rule"
          emptyStateMessage="No sort rules yet."
          typed
          options={options}
          maxItems={
            options.filter((option) => option.unusableReason === undefined)
              .length + unusableRules
          }
          readOnly={readOnly}
        />
        <output data-testid="reported-rules">
          {value === undefined ? 'none' : value.map(describeRule).join(', ')}
        </output>
      </div>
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
          'One ordered list of sort rules. Each rule chooses, in its Attribute picker, an attribute of one node type, the order of nomination, or the node type. The picker lists the order of nomination and the node type first, then the attributes under the name of their node type. A choice that another rule already makes is listed under "Not available here". A rule that sorts by node type, or by a categorical or ordinal attribute, puts the values in order in a reorderable list. Any other rule sorts in a direction. The rules apply in the order of the list, and each rule orders the nodes that the rules before it left tied. An empty list is saved as no sort rules.',
      },
    },
  },
  args: { subjects: [PERSON_SUBJECT, FAMILY_MEMBER_SUBJECT] },
  tags: ['autodocs'],
} satisfies Meta<typeof Control>;

export default meta;
type Story = StoryObj<typeof meta>;

const reported = (canvasElement: HTMLElement) =>
  within(canvasElement).getByTestId('reported-rules').textContent;

/** Every rule's attribute picker, named by its label and its current choice. */
const attributePickers = (canvasElement: HTMLElement) =>
  within(canvasElement).getAllByRole('combobox', { name: /^Attribute/u });

const openPicker = async (picker: HTMLElement) => {
  await userEvent.click(picker);
  const search = await screen.findByRole('combobox', {
    name: 'Find an attribute',
  });
  await waitFor(() => expect(search).toHaveFocus());
  return screen.getByRole('listbox');
};

const choose = async (picker: HTMLElement, name: string) => {
  const list = await openPicker(picker);
  await userEvent.click(within(list).getByRole('option', { name }));
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
};

/** No rules: the list says so, and a new rule starts with no attribute. */
export const NoRules: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('No sort rules yet.')).toBeVisible();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Add new sort rule' }),
    );
    const [attribute] = attributePickers(canvasElement);
    if (attribute === undefined) throw new Error('The rule is not shown.');
    await expect(attribute).toHaveAccessibleName(
      'Attribute Select an attribute',
    );
    await choose(attribute, 'Name');
    await userEvent.selectOptions(
      canvas.getByRole('combobox', { name: 'Direction' }),
      'asc',
    );

    await expect(reported(canvasElement)).toBe('person.name:asc');
  },
};

/**
 * The attribute picker of a rule on a stage that shows two node types, left
 * open. The order of nomination is listed first, each attribute is listed
 * under its node type, and the node type, which the first rule already sorts
 * by, is listed under "Not available here".
 */
export const AttributePickerOpen: Story = {
  args: {
    initialValue: [
      {
        id: 'by-type',
        property: NODE_TYPE_SORT_KEY,
        order: [PERSON, FAMILY_MEMBER],
      },
      { id: 'by-name', type: PERSON, property: 'name', direction: 'desc' },
    ],
  },
  play: async ({ canvasElement }) => {
    const byName = attributePickers(canvasElement)[1];
    if (byName === undefined) throw new Error('The second rule is not shown.');
    const list = await openPicker(byName);

    await expect(
      within(list)
        .getAllByRole('option')
        .map((option) => option.dataset.attributeId),
    ).toEqual([
      '*',
      JSON.stringify([PERSON, 'contactType']),
      JSON.stringify([PERSON, 'name']),
      JSON.stringify([FAMILY_MEMBER, 'relationship']),
      NODE_TYPE_SORT_KEY,
    ]);
    await expect(
      within(list).getByRole('group', { name: 'Family member' }),
    ).toBeInTheDocument();
    await expect(
      within(list).getByRole('option', { name: 'Node type' }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

/**
 * The attribute picker of the first rule, left open, while the second rule
 * sorts by the Name of a Person. That attribute is listed under "Not available
 * here" rather than under its node type, so the row names its node type
 * itself.
 */
export const AttributeUsedByAnotherRule: Story = {
  args: {
    initialValue: [
      {
        id: 'by-type',
        property: NODE_TYPE_SORT_KEY,
        order: [PERSON, FAMILY_MEMBER],
      },
      { id: 'by-name', type: PERSON, property: 'name', direction: 'desc' },
    ],
  },
  play: async ({ canvasElement }) => {
    const byType = attributePickers(canvasElement)[0];
    if (byType === undefined) throw new Error('The first rule is not shown.');
    const list = await openPicker(byType);

    const unavailable = within(list).getByRole('group', {
      name: 'Not available here',
    });
    const name = within(unavailable).getByRole('option', { name: /^Name/u });
    await expect(name).toHaveAttribute('aria-disabled', 'true');
    await expect(
      within(name).getByText('Person', { selector: '[data-option-group]' }),
    ).toBeVisible();
    // It has left the Person heading, which lists only what can be chosen.
    await expect(
      within(within(list).getByRole('group', { name: 'Person' })).queryByRole(
        'option',
        { name: /^Name/u },
      ),
    ).toBeNull();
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
    initialValue: [
      {
        id: 'by-type',
        property: NODE_TYPE_SORT_KEY,
        order: [PERSON, FAMILY_MEMBER],
      },
      { id: 'by-name', type: PERSON, property: 'name', direction: 'desc' },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [byType, byName, ...others] = attributePickers(canvasElement);
    if (byType === undefined || byName === undefined) {
      throw new Error('The two rules are not shown.');
    }
    await expect(others).toHaveLength(0);
    await expect(byType).toHaveAccessibleName('Attribute Node type');
    await expect(byName).toHaveAccessibleName('Attribute Name');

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
        `${NODE_TYPE_SORT_KEY}:${FAMILY_MEMBER}>${PERSON}, person.name:desc`,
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
    const [attribute] = attributePickers(canvasElement);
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
      'person.contactType:call>in_person>text',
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
    const [attribute] = attributePickers(canvasElement);
    await expect(attribute).toHaveAccessibleName('Attribute gone');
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

/** Read-only: the rules are shown, and none of them can be changed. */
export const ReadOnly: Story = {
  args: {
    readOnly: true,
    initialValue: [
      { id: 'by-name', type: PERSON, property: 'name', direction: 'asc' },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [attribute] = attributePickers(canvasElement);
    await expect(attribute).toHaveAccessibleName('Attribute Name');
    await expect(attribute).toHaveAttribute('aria-disabled', 'true');
    await expect(
      canvas.getByRole('button', { name: 'Delete sort rule' }),
    ).toBeDisabled();
  },
};
