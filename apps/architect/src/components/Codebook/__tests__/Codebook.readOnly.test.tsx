import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import { renderCodebook, sectionNamed } from './renderCodebook';

/** With a node type that nothing uses, and a dynamic attribute of the interview. */
const withUnusedType = (protocol: CurrentProtocol) => {
  protocol.codebook.interview = {
    dynamicAttributes: {
      '7f1c2a4e-5b7d-4e8f-9a0b-1c2d3e4f5a6b': {
        name: 'Study',
        type: 'number',
        value: { number: 3 },
      },
    },
  };
  const [person] = Object.values(protocol.codebook.node ?? {});
  if (person === undefined) throw new Error('No node type.');
  protocol.codebook.node = {
    ...protocol.codebook.node,
    unused_node_type: {
      ...structuredClone(person),
      name: 'Unused',
      variables: {},
    },
  };
};

describe('Codebook while another tab owns the protocol', () => {
  it('disables every control that creates or edits', () => {
    renderCodebook({ readOnly: true, prepare: withUnusedType });

    const controls = [
      screen.getByRole('button', { name: 'Create node type' }),
      screen.getByRole('button', { name: 'Create edge type' }),
      screen.getByRole('button', { name: 'Edit dynamic attributes of Ego' }),
      screen.getByRole('button', {
        name: 'Edit dynamic attributes of Interview',
      }),
      screen.getByRole('button', { name: 'Create dynamic attribute' }),
      screen.getByRole('button', { name: 'Edit dynamic attribute Study' }),
      ...screen.getAllByRole('button', { name: /^Edit type / }),
      ...screen.getAllByRole('button', { name: 'Add attribute' }),
      ...screen.getAllByRole('button', { name: /^Edit the label of / }),
    ];
    expect(controls.length).toBeGreaterThan(10);
    for (const control of controls) {
      expect(control).toBeDisabled();
      fireEvent.click(control);
    }
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers no deletion', async () => {
    const { user } = renderCodebook({
      readOnly: true,
      prepare: withUnusedType,
    });

    await user.click(
      within(sectionNamed('person')).getByRole('button', {
        name: 'View attribute advice_friend',
      }),
    );
    expect(
      screen.getByRole('textbox', { name: 'Attribute name' }),
    ).toHaveAttribute('readonly');
    for (const button of screen.getAllByRole('button', { name: /^Delete/ })) {
      expect(button).toBeDisabled();
    }
    expect(
      screen.queryByRole('button', { name: 'Delete attribute' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('gives focus to the row that was opened last', async () => {
    const { user } = renderCodebook({ readOnly: true });
    await user.click(
      screen.getByRole('button', { name: 'View attribute contactFreq' }),
    );
    const next = screen.getByRole('button', {
      name: 'View attribute contactType',
    });
    // Anywhere in the row.
    await user.click(next.closest('tr')?.querySelector('td') ?? next);

    expect(next).toHaveAttribute('aria-expanded', 'true');
    expect(next).toHaveFocus();
  });

  it('keeps the search, the unused filter and the sections usable', async () => {
    const { user } = renderCodebook({ readOnly: true });

    await user.type(
      screen.getByRole('searchbox', { name: 'Search the codebook' }),
      'advice_friend',
    );
    await user.click(
      screen.getByRole('checkbox', { name: 'Show unused only' }),
    );
    expect(
      screen.getByRole('checkbox', { name: 'Show unused only' }),
    ).toBeChecked();
    const row = { name: 'View attribute advice_friend' };
    expect(screen.getByRole('button', row)).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'person' }));
    expect(screen.queryByRole('button', row)).not.toBeInTheDocument();
  });
});

it('offers every control while the protocol can be edited', () => {
  renderCodebook({ prepare: withUnusedType });

  for (const name of [
    'Create node type',
    'Create edge type',
    'Edit dynamic attributes of Ego',
    'Edit dynamic attributes of Interview',
    'Edit type person',
    'Add attribute',
    'Add layout',
    'Delete type Unused',
  ]) {
    const buttons = screen.getAllByRole('button', { name });
    expect(buttons.length, name).toBeGreaterThan(0);
    for (const button of buttons) expect(button).toBeEnabled();
  }
});
