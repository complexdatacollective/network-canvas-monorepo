import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Redacted } from 'effect';
import { describe, expect, it } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { EditorAccess } from '../../host/editorHost.ts';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import CodebookPage from '../CodebookPage.tsx';
import { developmentProtocol } from './developmentProtocol.ts';
import { renderCodebook, sectionNamed } from './renderCodebook.tsx';

const STUDY = '7f1c2a4e-5b7d-4e8f-9a0b-1c2d3e4f5a6b';

/** With a node type that nothing uses, and a dynamic attribute of the interview. */
const withUnusedType = (protocol: CurrentProtocol) => {
  protocol.codebook.interview = {
    dynamicAttributes: {
      [STUDY]: {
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

const REASON =
  'Ada is editing this protocol, so you can read it but not change it.';

describe('Codebook while another person edits the protocol', () => {
  it('makes no control that creates or edits available, and says why', async () => {
    const { user } = renderCodebook({
      readOnly: true,
      prepare: withUnusedType,
    });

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
      screen.getByRole('button', { name: 'Add layout' }),
      ...screen.getAllByRole('button', { name: /^Edit the label of / }),
    ];
    expect(controls.length).toBeGreaterThan(10);
    for (const control of controls) {
      expect(control).toHaveAttribute('aria-disabled', 'true');
      act(() => control.focus());
      expect(control).toHaveFocus();
      expect(await screen.findByRole('tooltip')).toHaveTextContent(REASON);
      expect(control).toHaveAccessibleDescription(
        expect.stringContaining(REASON),
      );
      fireEvent.click(control);
      await user.keyboard('{Enter}');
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
      expect(button).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(button);
      expect(button).toHaveAccessibleDescription(REASON);
    }
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Delete attribute' }),
    ).not.toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Save changes' });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).toHaveAccessibleDescription(REASON);
  });

  it('shows the dynamic attribute that a link names, without a form', async () => {
    renderCodebook({
      readOnly: true,
      prepare: withUnusedType,
      link: { entity: 'interview', attribute: STUDY },
    });

    const dialog = within(await screen.findByRole('dialog', { name: 'Study' }));
    expect(dialog.queryByRole('textbox')).not.toBeInTheDocument();
    expect(
      dialog.queryByRole('button', { name: 'Save' }),
    ).not.toBeInTheDocument();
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
    'Create dynamic attribute',
    'Edit dynamic attribute Study',
    'Delete dynamic attribute Study',
    'Delete type Unused',
  ]) {
    const buttons = screen.getAllByRole('button', { name });
    expect(buttons.length, name).toBeGreaterThan(0);
    for (const button of buttons) {
      expect(button).toBeEnabled();
      expect(button).not.toHaveAttribute('aria-disabled');
      expect(button).not.toHaveAccessibleDescription(/read it but not change/);
    }
  }
});

it('keeps what was typed for a dynamic attribute when another person takes over the protocol', async () => {
  const protocol = structuredClone(developmentProtocol);
  withUnusedType(protocol);
  const memory = createMemoryEditorHost({ protocol });
  const listeners = new Set<() => void>();
  let snapshot = memory.protocol.getSnapshot();
  const setAccess = (access: EditorAccess) =>
    act(() => {
      snapshot = { ...snapshot, access };
      for (const listener of listeners) listener();
    });
  renderWithEditorHost(<CodebookPage undoScope="whileEditing" />, {
    host: {
      ...memory,
      protocol: {
        subscribe: (listener) => {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        getSnapshot: () => snapshot,
      },
    },
  });
  const user = userEvent.setup();
  await user.click(
    screen.getByRole('button', { name: 'Edit dynamic attribute Study' }),
  );
  const name = await screen.findByRole('textbox', { name: /^Name/ });
  await user.type(name, ' 2');

  setAccess({
    state: 'readOnly',
    reason: { kind: 'person', displayName: Redacted.make('Ada') },
  });

  expect(screen.getByRole('textbox', { name: /^Name/ })).toHaveValue('Study 2');
});
