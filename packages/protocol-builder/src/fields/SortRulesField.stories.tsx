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
    { id: 'name', label: 'Name' },
    {
      id: 'contactType',
      label: 'Contact type',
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
  attributes: [{ id: 'relationship', label: 'Relationship' }],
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
    return options.some((option) => option.key === key && option.unusable);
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
            options.filter((option) => option.unusable !== true).length +
            unusableRules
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
          'One ordered list of sort rules. Each rule chooses, in its Attribute control, an attribute of one node type, the order of nomination, or the node type. A rule that sorts by node type, or by a categorical or ordinal attribute, puts the values in order in a reorderable list. Any other rule sorts in a direction. The rules apply in the order of the list, and each rule orders the nodes that the rules before it left tied. An empty list is saved as no sort rules.',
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

/** No rules: the list says so, and a new rule starts with no attribute. */
export const NoRules: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('No sort rules yet.')).toBeVisible();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Add new sort rule' }),
    );
    const attribute = canvas.getByRole('combobox', { name: 'Attribute' });
    await userEvent.selectOptions(attribute, 'Name');
    await userEvent.selectOptions(
      canvas.getByRole('combobox', { name: 'Direction' }),
      'asc',
    );

    await expect(reported(canvasElement)).toBe('person.name:asc');
  },
};

/**
 * A stage that shows two node types. The Attribute control groups each
 * attribute under its node type and offers the node type itself. A Node type
 * rule puts the types in order, and moving the first type down by keyboard
 * reports the new order.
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
    const [byType, byName, ...others] = canvas.getAllByRole('combobox', {
      name: 'Attribute',
    });
    if (byType === undefined || byName === undefined) {
      throw new Error('The two rules are not shown.');
    }
    await expect(others).toHaveLength(0);
    await expect(byType).toHaveDisplayValue('Node type');
    await expect(byName).toHaveDisplayValue('Name');
    await expect(
      within(byName).getByRole('group', { name: 'Family member' }),
    ).toBeInTheDocument();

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
    await userEvent.selectOptions(
      canvas.getByRole('combobox', { name: 'Attribute' }),
      'Contact type',
    );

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
 * A rule that names a deleted attribute is shown as it is. Deleting the last
 * rule asks first, and then reports no sort rules at all.
 */
export const RuleNamingDeletedAttribute: Story = {
  args: {
    initialValue: [
      { id: 'deleted', type: PERSON, property: 'gone', direction: 'asc' },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('combobox', { name: 'Attribute' }),
    ).toHaveDisplayValue('gone — this attribute is no longer in the codebook');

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
    await expect(
      canvas.getByRole('combobox', { name: 'Attribute' }),
    ).toBeDisabled();
    await expect(
      canvas.getByRole('button', { name: 'Delete sort rule' }),
    ).toBeDisabled();
  },
};
