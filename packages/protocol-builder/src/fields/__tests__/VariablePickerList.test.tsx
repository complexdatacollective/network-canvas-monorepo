import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { CreateOptionOutcome } from '../VariablePickerField.tsx';
import type { VariablePickerGroup } from '../VariablePickerList.tsx';
import VariablePickerList from '../VariablePickerList.tsx';

const NODE = { id: 'node', label: 'Node' };
const PARTICIPANT = { id: 'ego', label: 'Participant' };

/** An Insert attribute menu's groups: a node's Label first, then the rest. */
const GROUPS: readonly VariablePickerGroup[] = [
  {
    id: 'node-label',
    label: 'Label',
    labelHidden: true,
    entity: NODE,
    ordered: true,
    options: [
      {
        value: 'node_label',
        label: 'Label',
        description: 'Text shown on the node being placed',
      },
    ],
  },
  {
    id: 'node-attributes',
    label: 'Attributes',
    entity: NODE,
    ordered: true,
    options: [
      { value: 'node-name', label: 'name', type: 'text' },
      { value: 'node-age', label: 'age', type: 'number' },
    ],
  },
  {
    id: 'ego-attributes',
    label: 'Attributes',
    entity: PARTICIPANT,
    ordered: true,
    options: [{ value: 'ego-name', label: 'name', type: 'text' }],
  },
];

const renderList = (
  props: Partial<Parameters<typeof VariablePickerList>[0]> = {},
) =>
  render(
    <VariablePickerList
      aria-label="Insert an attribute"
      groups={GROUPS}
      onSelect={vi.fn()}
      {...props}
    />,
  );

const optionValues = () =>
  screen
    .getAllByRole('option')
    .map((option) => option.getAttribute('data-attribute-id'));

describe('the attribute list', () => {
  it('opens on the node’s Label, highlighted, with what it is', async () => {
    renderList();
    const [first] = screen.getAllByRole('option');
    expect(first).toHaveAttribute('data-attribute-id', 'node_label');
    expect(first).toHaveAccessibleDescription(
      expect.stringContaining('Text shown on the node being placed'),
    );
    await waitFor(() => expect(first).toHaveAttribute('data-highlighted'));
    // The Label's group is named for a screen reader but draws no subheading.
    expect(
      screen.getByRole('group', { name: 'Node, Label' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Label', { selector: 'span.uppercase' })).toBe(
      null,
    );
  });

  it('finds an option by its entity’s heading and its name together', async () => {
    const user = userEvent.setup();
    renderList();
    const search = screen.getByRole('combobox', { name: 'Find an attribute' });

    await user.type(search, 'node label');
    expect(optionValues()).toEqual(['node_label']);

    await user.clear(search);
    await user.type(search, 'participant name');
    expect(optionValues()).toEqual(['ego-name']);

    // A name alone still finds every option with it.
    await user.clear(search);
    await user.type(search, 'name');
    expect(optionValues()).toEqual(['node-name', 'ego-name']);
  });

  it('names the listbox itself, and only once', () => {
    renderList();
    const listbox = screen.getByRole('listbox', {
      name: 'Insert an attribute',
    });
    // The scrolling group inside it adds no second name.
    expect(
      within(listbox).queryByRole('group', { name: 'Attributes' }),
    ).toBeNull();
  });

  describe('when none of the attributes can be used, with the reasons shown in place', () => {
    const unavailable: readonly VariablePickerGroup[] = [
      {
        id: 'attributes',
        label: 'Attributes',
        entity: NODE,
        options: [
          {
            value: 'node-name',
            label: 'name',
            unavailableReason: 'Another field already collects it.',
          },
        ],
      },
    ];

    it('says so without asking to choose one to see why', () => {
      renderList({ groups: unavailable });
      expect(
        screen.getByText('None of these attributes can be used here.'),
      ).toBeInTheDocument();
      expect(screen.queryByText(/see why/)).toBeNull();
    });

    it('gives the instruction to create an attribute once', () => {
      renderList({
        groups: unavailable,
        onCreateOption: vi.fn(() =>
          Promise.resolve<CreateOptionOutcome>({ status: 'created' }),
        ),
      });
      expect(
        screen.getByText(
          'None of these attributes can be used here. Type a name above to create a new attribute.',
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(
          'Type a name in the search box to create a new attribute.',
        ),
      ).toBeNull();
    });
  });
});
