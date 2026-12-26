import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import Surface from '@codaco/fresco-ui/layout/Surface';

import {
  ANOTHER_FIELD,
  attributePill,
  useAttributeGroups,
} from '../testing/attributePickerGroups.ts';
import VariablePickerList, {
  type VariablePickerGroup,
} from './VariablePickerList.tsx';

function ListHarness() {
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const [closeRequests, setCloseRequests] = useState(0);
  const groups = useAttributeGroups();
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 p-8">
      <Surface floating spacing="none" noContainer>
        <VariablePickerList
          groups={groups}
          optionPill={attributePill}
          onSelect={setChosen}
          onOpenChange={(open) => {
            if (!open) setCloseRequests((count) => count + 1);
          }}
          onCreateOption={() => Promise.resolve({ status: 'created' })}
          aria-label="Insert an attribute"
        />
      </Surface>
      <output data-testid="chosen">{chosen ?? 'nothing'}</output>
      <output data-testid="close-requests">{closeRequests}</output>
    </div>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Attribute list',
  component: ListHarness,
  parameters: {
    docs: {
      description: {
        component:
          'The searchable list of attributes that every attribute picker shows. The attribute picker opens it in its own popup; the Attribute menu of the rich text editor and the field picker of a form draw it in place inside their own popovers. Attributes are listed under headings, and an attribute that cannot be used here is dimmed in its place among the others: choosing it shows the reason beneath it.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof ListHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The list on its own, drawn in place. It searches and chooses like the list
 * of the attribute picker, and asks its popover to close after a choice.
 */
export const InPlace: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const search = await canvas.findByRole('combobox', {
      name: 'Find or create an attribute',
    });
    await expect(
      canvas.getByText(
        'Type a name in the search box to create a new attribute.',
      ),
    ).toBeVisible();
    // Drawn in place, the list keeps the 20rem floor of every attribute list.
    const list = search.closest<HTMLElement>('[data-attribute-picker-popup]');
    await expect(list).not.toBeNull();
    if (list !== null) {
      await expect(getComputedStyle(list).minWidth).toBe('320px');
    }

    await userEvent.click(search);
    await userEvent.type(search, 'gend');
    await waitFor(() =>
      expect(
        canvas
          .getAllByRole('option')
          .map((option) => option.dataset.attributeId)
          .filter((id) => id !== undefined),
      ).toEqual(['gender']),
    );
    // The create row comes first, highlighted; the attribute is the next row.
    await expect(
      canvas.getByRole('option', { name: 'Create “gend”' }),
    ).toHaveAttribute('data-highlighted');
    await userEvent.keyboard('{ArrowDown}');
    await expect(
      canvas.getByRole('option', { name: 'gender' }),
    ).toHaveAttribute('data-highlighted');
    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(canvas.getByTestId('chosen')).toHaveTextContent('gender'),
    );
    await expect(canvas.getByTestId('close-requests')).toHaveTextContent('1');
  },
};

/**
 * An unavailable attribute is dimmed in its place among the others, under its
 * entity's heading. Choosing it shows the reason beneath it and chooses nothing.
 */
export const UnavailableAttributes: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const row = await canvas.findByRole('option', { name: /^first_name/ });
    await expect(row).toHaveAttribute('aria-disabled', 'true');
    await expect(
      within(canvas.getByRole('group', { name: 'Ego, Attributes' })).getByRole(
        'option',
        { name: /^first_name/ },
      ),
    ).toBe(row);
    await expect(row).not.toHaveTextContent(ANOTHER_FIELD);
    row.scrollIntoView({ block: 'nearest' });
    await userEvent.click(row);
    await expect(await within(row).findByText(ANOTHER_FIELD)).toBeVisible();
    await expect(row).toHaveAccessibleDescription(
      expect.stringContaining(ANOTHER_FIELD),
    );
    await expect(canvas.getByTestId('chosen')).toHaveTextContent('nothing');
    await expect(canvas.getByTestId('close-requests')).toHaveTextContent('0');
  },
};

/** The groups of one entity, as the Insert attribute menu lists them. */
function EntityGroupsHarness() {
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const [closeRequests, setCloseRequests] = useState(0);
  const [created, setCreated] = useState(0);
  const node = { id: 'node', label: 'Node', color: 'oklch(0.7 0.15 30)' };
  const groups: VariablePickerGroup[] = [
    {
      id: 'node-label',
      entity: node,
      ordered: true,
      options: [{ value: 'node_label', label: 'label', type: 'text' }],
    },
    {
      id: 'node-attributes',
      label: 'Attributes',
      entity: node,
      ordered: true,
      options: [
        { value: 'node_name', label: 'name', type: 'text' },
        { value: 'node_age', label: 'age', type: 'number' },
        {
          value: 'node_nickname',
          label: 'Nickname',
          type: 'text',
          dynamic: true,
        },
      ],
      action: {
        label: 'Create dynamic attribute',
        description:
          'The new dynamic attribute is added to the Person node type.',
        onAction: () => setCreated((count) => count + 1),
      },
    },
    {
      id: 'interview-attributes',
      label: 'Attributes',
      entity: { id: 'interview', label: 'Interview' },
      ordered: true,
      options: [{ value: 'protocolName', label: 'Protocol name' }],
    },
    {
      id: 'node-functions',
      label: 'Functions',
      entity: node,
      ordered: true,
      options: [
        { value: 'node-number', label: 'Node number' },
        { value: 'find-attribute', label: 'Find attribute (text to look for)' },
      ],
    },
  ];
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 p-8">
      <Surface floating spacing="none" noContainer>
        <VariablePickerList
          groups={groups}
          onSelect={setChosen}
          onOpenChange={(open) => {
            if (!open) setCloseRequests((count) => count + 1);
          }}
          aria-label="Insert an attribute"
          searchPlaceholder="Find an attribute or function…"
          searchLabel="Find an attribute or function"
        />
      </Surface>
      <output data-testid="chosen">{chosen ?? 'nothing'}</output>
      <output data-testid="close-requests">{closeRequests}</output>
      <output data-testid="created">{created}</output>
    </div>
  );
}

/**
 * The Insert attribute menu's groups: an entity's heading, in the colour of
 * its type, above its label and its attributes, each group named with the
 * entity; a row that creates a dynamic attribute; and, after every attribute,
 * the functions, under the entity's heading again. A function that has
 * parameters is chosen at once, and they are written in its pill.
 */
export const GroupedByEntity: Story = {
  render: () => <EntityGroupsHarness />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole('combobox', {
      name: 'Find an attribute or function',
    });
    // The node's heading is above its label and its attributes, and again above
    // its functions, which come after the attributes of the interview.
    await expect(
      canvasElement.querySelectorAll('[data-entity-heading="node"]'),
    ).toHaveLength(2);
    await expect(
      canvasElement.querySelectorAll('[data-entity="node"]'),
    ).toHaveLength(3);
    // The label has no heading of its own: its group is named for the node.
    await expect(
      within(canvas.getByRole('group', { name: 'Node' })).getAllByRole(
        'option',
      ),
    ).toHaveLength(1);
    await expect(canvas.getByText('Interview')).toBeVisible();
    // Each group is named with its entity, the first (under the entity's
    // heading) as well as the others.
    await expect(
      canvas.getByRole('group', { name: 'Node, Attributes' }),
    ).toBeVisible();
    await expect(
      canvas.getByRole('group', { name: 'Node, Functions' }),
    ).toBeVisible();
    // Base UI hides a group's label element (aria-hidden), and a browser
    // names the group with all the text in a hidden label, hidden or not.
    // So the label contains the name alone, and not the drawn heading or
    // group name (which the testing library would leave out of the name).
    for (const name of [
      'Node, Attributes',
      'Node, Functions',
      'Interview, Attributes',
    ]) {
      const labelId = canvas
        .getByRole('group', { name })
        .getAttribute('aria-labelledby');
      await expect(labelId).not.toBeNull();
      await expect(
        canvasElement.ownerDocument.getElementById(labelId ?? '')?.textContent,
      ).toBe(name);
    }

    // A function that has parameters is chosen at once, like any other row.
    await userEvent.click(
      canvas.getByRole('option', { name: /Find attribute/ }),
    );
    await expect(canvas.getByTestId('chosen')).toHaveTextContent(
      'find-attribute',
    );
    await expect(canvas.getByTestId('close-requests')).toHaveTextContent('1');

    // The row that creates a dynamic attribute closes the list too.
    const create = canvas.getByRole('option', {
      name: /Create dynamic attribute/,
    });
    await expect(create).toHaveAccessibleDescription(
      'The new dynamic attribute is added to the Person node type.',
    );
    await userEvent.click(create);
    await expect(canvas.getByTestId('created')).toHaveTextContent('1');
    await expect(canvas.getByTestId('close-requests')).toHaveTextContent('2');

    // So does any other choice.
    await userEvent.click(canvas.getByRole('option', { name: /Node number/ }));
    await waitFor(() =>
      expect(canvas.getByTestId('chosen')).toHaveTextContent('node-number'),
    );
    await expect(canvas.getByTestId('close-requests')).toHaveTextContent('3');
  },
};
