import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import { hasOpenNestedEditor } from '~/components/DialogForm/nestedDraftRegistry';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { getCodebook } from '~/selectors/protocol';
import { templateTypeId } from '~/templates/__tests__/templateCodebookIds';
import { developmentProtocol } from '~/templates/development-protocol';

import Codebook from '../Codebook';
import type { CodebookLink } from '../codebookLinks';

const PERSON = templateTypeId(developmentProtocol, 'node', 'person');
const DYNAMIC_ATTRIBUTE = '6f1c2a4e-5b7d-4e8f-9a0b-1c2d3e4f5a6b';

const renderCodebook = (
  props: { link?: CodebookLink; onLinkClosed?: () => void } = {},
  prepare: (protocol: CurrentProtocol) => void = () => {},
) => {
  const protocol = structuredClone(developmentProtocol);
  prepare(protocol);
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(protocolActions.setActiveProtocol(protocol));
  store.dispatch(setActiveProtocolId('protocol-1'));
  render(
    <Provider store={store}>
      <QueryClientProvider client={new QueryClient()}>
        <Codebook {...props} />
      </QueryClientProvider>
    </Provider>,
  );
  return { store, user: userEvent.setup() };
};

const typeNames = (
  store: ReturnType<typeof renderCodebook>['store'],
  entity: 'node' | 'edge',
) =>
  Object.values(getCodebook(store.getState())?.[entity] ?? {}).map(
    (type) => type.name,
  );

describe('the codebook’s editors', () => {
  it.each([
    ['node', 'Create node type', 'Create new node type', 'Node type name'],
    ['edge', 'Create edge type', 'Create new edge type', 'Edge type name'],
  ] as const)(
    'creates a %s type in the shared editor',
    async (entity, trigger, title, nameLabel) => {
      const { store, user } = renderCodebook();

      await user.click(screen.getByRole('button', { name: trigger }));
      const dialog = await screen.findByRole('dialog', { name: title });
      await user.type(
        within(dialog).getByRole('textbox', { name: nameLabel }),
        'Workplace',
      );
      await user.click(
        within(dialog).getByRole('button', { name: 'Save entity' }),
      );

      await waitFor(() =>
        expect(typeNames(store, entity)).toContain('Workplace'),
      );
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
    },
  );

  it('asks before discarding a changed type, and counts as an open editor meanwhile', async () => {
    const { store, user } = renderCodebook();
    const before = typeNames(store, 'node');

    await user.click(screen.getByRole('button', { name: 'Create node type' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Create new node type',
    });
    expect(hasOpenNestedEditor()).toBe(true);
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Node type name' }),
      'Abandoned',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    // Architect's test setup answers every confirm with a yes.
    expect(globalThis.__architectDialogMocks.confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Discard your changes?',
        confirmLabel: 'Discard changes',
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(typeNames(store, 'node')).toEqual(before);
    await waitFor(() => expect(hasOpenNestedEditor()).toBe(false));
  });

  it('opens the linked type for editing and reports when it closes', async () => {
    const onLinkClosed = vi.fn();
    const { user } = renderCodebook({
      link: { entity: 'node', type: PERSON },
      onLinkClosed,
    });

    const dialog = await screen.findByRole('dialog', {
      name: 'Edit this node type',
    });
    expect(
      within(dialog).getByRole('textbox', { name: 'Node type name' }),
    ).not.toHaveValue('');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(onLinkClosed).toHaveBeenCalledTimes(1));
  });

  it('saves a change to a node type that was stored without an icon', async () => {
    const { store, user } = renderCodebook(
      { link: { entity: 'node', type: PERSON } },
      (protocol) => {
        delete protocol.codebook.node?.[PERSON]?.icon;
      },
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Edit this node type',
    });
    const name = within(dialog).getByRole('textbox', {
      name: 'Node type name',
    });
    await user.clear(name);
    await user.type(name, 'Renamed');
    await user.click(
      within(dialog).getByRole('button', { name: 'Save entity' }),
    );

    await waitFor(() => expect(typeNames(store, 'node')).toContain('Renamed'));
  });

  it('opens nothing for a link to a type that does not exist', () => {
    renderCodebook({ link: { entity: 'node', type: 'missing' } });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('creates an attribute for the ego in the shared attribute editor', async () => {
    const { store, user } = renderCodebook();

    const [addEgoAttribute] = screen.getAllByRole('button', {
      name: 'Add attribute',
    });
    if (addEgoAttribute === undefined) throw new Error('no Add attribute');
    await user.click(addEgoAttribute);
    const dialog = await screen.findByRole('dialog', {
      name: 'Create attribute',
    });
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Attribute name' }),
      'shoe_size',
    );
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Attribute type' }),
      'Number',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Create attribute' }),
    );

    await waitFor(() =>
      expect(
        Object.values(getCodebook(store.getState())?.ego?.variables ?? {}).map(
          (variable) => variable.name,
        ),
      ).toContain('shoe_size'),
    );
  });

  it('lists each node type’s Label first, marked while it is the default label', () => {
    renderCodebook({}, (protocol) => {
      const person = protocol.codebook.node?.[PERSON];
      if (person === undefined) throw new Error('No Person node type.');
      person.label = 'default';
    });

    const lists = screen.getAllByRole('list', { name: /dynamic attributes$/ });
    const person = lists.find((list) =>
      within(list).queryByText('Default label'),
    );
    expect(person).toBeDefined();
    const [first] = within(person as HTMLElement).getAllByRole('listitem');
    expect(first).toHaveTextContent(/^LabelDefault label$/);
  });

  it('opens the participant’s dynamic attributes for editing', async () => {
    const { user } = renderCodebook();

    await user.click(
      screen.getByRole('button', { name: 'Edit dynamic attributes' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit the participant',
    });
    expect(
      within(dialog).getByRole('heading', { name: 'Dynamic attributes' }),
    ).toBeInTheDocument();
  });

  it('opens a node type’s Label from its row, switched on with focus in its editor', async () => {
    const { user } = renderCodebook();

    await user.click(
      screen.getByRole('button', { name: 'Edit the Label of person' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit this node type',
    });
    // The person type uses the default Label, whose section starts switched
    // off unless the editor is opened to it.
    const editor = await within(dialog).findByRole('textbox', {
      name: 'Label',
    });
    await waitFor(() => expect(editor).toHaveFocus());
  });

  it.each([
    ['a node type’s', 'Short name'],
    ['the participant’s', 'Greeting'],
  ] as const)(
    'opens %s dynamic attribute from its row, in its own dialog',
    async (_whose, name) => {
      const { user } = renderCodebook({}, (protocol) => {
        const person = protocol.codebook.node?.[PERSON];
        if (person === undefined) throw new Error('No Person node type.');
        person.dynamicAttributes = {
          [DYNAMIC_ATTRIBUTE]: { name: 'Short name', text: { en: 'Pal' } },
        };
        protocol.codebook.ego = {
          ...protocol.codebook.ego,
          dynamicAttributes: {
            [DYNAMIC_ATTRIBUTE]: { name: 'Greeting', text: { en: 'Hello' } },
          },
        };
      });

      await user.click(
        screen.getByRole('button', { name: `Edit dynamic attribute ${name}` }),
      );
      const dialog = await screen.findByRole('dialog', {
        name: 'Edit this dynamic attribute',
      });
      expect(
        within(dialog).getByRole('textbox', { name: /^Name/ }),
      ).toHaveValue(name);
    },
  );

  it('an edge type entry shows Directed and its rules in words', () => {
    const PROFESSIONAL = templateTypeId(
      developmentProtocol,
      'edge',
      'professional',
    );
    const FRIEND = templateTypeId(developmentProtocol, 'edge', 'friend');
    const VENUE = templateTypeId(developmentProtocol, 'node', 'venue');
    renderCodebook({}, (protocol) => {
      const professional = protocol.codebook.edge?.[PROFESSIONAL];
      const friend = protocol.codebook.edge?.[FRIEND];
      if (!professional || !friend) throw new Error('no edge types');
      professional.directed = true;
      professional.endpointRules = [
        { sourceType: PERSON, targetType: VENUE },
        { sourceType: PERSON, targetType: PERSON },
      ];
      friend.endpointRules = [{ sourceType: PERSON, targetType: VENUE }];
    });

    const entry = (name: string) => {
      const section = screen
        .getByRole('heading', { name: `${name} edge type` })
        .closest('section');
      if (!(section instanceof HTMLElement)) throw new Error(`no ${name}`);
      return section;
    };
    const professional = entry('professional');
    expect(within(professional).getByText('Directed')).toBeInTheDocument();
    // Each rule is drawn as two badges joined by an arrow or a line, which
    // screen readers skip in favour of the rule read as a sentence.
    expect(within(professional).getByText('person to venue')).toHaveClass(
      'sr-only',
    );
    expect(within(professional).getByText('person to person')).toHaveClass(
      'sr-only',
    );

    const friend = entry('friend');
    expect(within(friend).getByText('Undirected')).toBeInTheDocument();
    expect(
      within(friend).getByText('between person and venue'),
    ).toBeInTheDocument();

    // The development protocol's own rule.
    const visits = entry('visits');
    expect(within(visits).getByText('Directed')).toBeInTheDocument();
    expect(within(visits).getByText('person to venue')).toBeInTheDocument();

    const familyEdge = entry('family_edge');
    expect(within(familyEdge).getByText('Undirected')).toBeInTheDocument();
    expect(
      within(familyEdge).getByText('Any two node types'),
    ).toBeInTheDocument();
  });
});
