import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { CreateOptionOutcome } from '../VariablePickerField.tsx';
import type { VariablePickerGroup } from '../VariablePickerList.tsx';
import VariablePickerList from '../VariablePickerList.tsx';

const NODE = { id: 'node', label: 'Node' };
const PARTICIPANT = { id: 'ego', label: 'Participant' };

/** An Insert attribute menu's groups. */
const GROUPS: readonly VariablePickerGroup[] = [
  {
    id: 'node-label',
    entity: NODE,
    ordered: true,
    options: [
      {
        value: 'node_label',
        label: 'label',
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
    id: 'node-dynamic',
    label: 'Dynamic attributes',
    entity: NODE,
    ordered: true,
    options: [{ value: 'node_nickname', label: 'Nickname', type: 'text' }],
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
  it('opens on the first option, highlighted', async () => {
    renderList();
    const [first] = screen.getAllByRole('option');
    expect(first).toHaveAttribute('data-attribute-id', 'node_label');
    await waitFor(() => expect(first).toHaveAttribute('data-highlighted'));
  });

  it('lists a node’s label first, in a group without a heading of its own, with what it is', () => {
    renderList();
    const label = within(screen.getByRole('group', { name: 'Node' })).getByRole(
      'option',
    );
    expect(label).toHaveAttribute('data-attribute-id', 'node_label');
    expect(label).toHaveAccessibleDescription(
      expect.stringContaining('Text shown on the node being placed'),
    );
    expect(optionValues()[0]).toBe('node_label');
    // The node's heading, then the label, then the next group's heading.
    const drawn = screen.getByRole('listbox').textContent ?? '';
    expect(drawn.indexOf('Node')).toBeLessThan(drawn.indexOf('label'));
    expect(drawn.indexOf('label')).toBeLessThan(drawn.indexOf('Attributes'));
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
    expect(optionValues()).toEqual(['node-name', 'node_nickname', 'ego-name']);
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

  describe('when none of the attributes can be used', () => {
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

    it('says so, and how to see why', () => {
      renderList({ groups: unavailable });
      expect(
        screen.getByText(
          'None of the attributes below can be used here. Choose one to see why.',
        ),
      ).toBeInTheDocument();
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
          'None of the attributes below can be used here. Type a name above to create a new attribute, or choose one below to see why it cannot be used.',
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(
          'Type a name in the search box to create a new attribute.',
        ),
      ).toBeNull();
    });
  });

  it('lists what cannot be chosen in its place under its entity’s heading, without its reason', () => {
    renderList({
      groups: [
        {
          id: 'first-attributes',
          label: 'Attributes',
          entity: { id: 'dyadSource', label: 'First node' },
          options: [
            { value: 'first-name', label: 'First node: name' },
            {
              value: 'first-flag',
              label: 'First node: flag',
              unavailableReason: 'It has no labels.',
            },
          ],
        },
        {
          id: 'ego-attributes',
          label: 'Attributes',
          entity: PARTICIPANT,
          options: [
            {
              value: 'ego-flag',
              label: 'flag',
              unavailableReason: 'It has no labels.',
            },
          ],
        },
      ],
    });
    expect(optionValues()).toEqual(['first-flag', 'first-name', 'ego-flag']);
    expect(
      within(
        screen.getByRole('group', { name: 'First node, Attributes' }),
      ).getByRole('option', { name: 'First node: flag' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(
      within(
        screen.getByRole('group', { name: 'Participant, Attributes' }),
      ).getByRole('option', { name: 'flag' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByText('It has no labels.')).toBeNull();
  });

  it('runs one of its own actions, and closes', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const onSelect = vi.fn();
    const onOpenChange = vi.fn();
    renderList({
      onSelect,
      onOpenChange,
      actions: [{ id: 'none', label: 'Leave this column unmapped', onAction }],
    });
    await user.click(
      screen.getByRole('option', { name: 'Leave this column unmapped' }),
    );
    expect(onAction).toHaveBeenCalledOnce();
    expect(onSelect).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
