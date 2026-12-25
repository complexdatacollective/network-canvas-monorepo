import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { dynamicValueNameFor } from '@codaco/protocol-validation';
import { hasOpenNestedEditor } from '~/components/DialogForm/nestedDraftRegistry';
import { deleteDynamicAttributeAsync } from '~/ducks/modules/protocol/codebook';
import { getCodebook } from '~/selectors/protocol';
import { templateTypeId } from '~/templates/__tests__/templateCodebookIds';
import { developmentProtocol } from '~/templates/development-protocol';

import { renderCodebook, sectionNamed } from './renderCodebook';

const PERSON = templateTypeId(developmentProtocol, 'node', 'person');
const READER = '7e2d3b5f-6c8e-4f9a-8b1c-2d3e4f5a6b7c';
const DYNAMIC_ATTRIBUTE = '6f1c2a4e-5b7d-4e8f-9a0b-1c2d3e4f5a6b';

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
      // The new type's section has the focus.
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: 'Workplace', expanded: true }),
        ).toHaveFocus(),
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
    const { store, user } = renderCodebook({
      link: { entity: 'node', type: PERSON },
      prepare: (protocol) => {
        delete protocol.codebook.node?.[PERSON]?.icon;
      },
    });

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
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Edit attribute shoe_size' }),
      ).toHaveFocus(),
    );
  });

  it('keeps a search that finds the new attribute', async () => {
    const { user } = renderCodebook();
    const search = screen.getByRole('searchbox', {
      name: 'Search the codebook',
    });
    await user.type(search, 'venue');
    await user.click(
      within(sectionNamed('venue')).getByRole('button', {
        name: 'Add attribute',
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Create attribute',
    });
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Attribute name' }),
      'postcode',
    );
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Attribute type' }),
      'Text',
    );
    // The section matches the search, and every attribute in it with it, so
    // the search is kept.
    await user.click(
      within(dialog).getByRole('button', { name: 'Create attribute' }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Edit attribute postcode' }),
      ).toHaveFocus(),
    );
    expect(search).toHaveValue('venue');
  });

  it.each([
    ['the participant', 'Ego', 'Edit the participant'],
    ['the interview', 'Interview', 'Edit the interview'],
  ])(
    'opens the dynamic attributes of %s for editing',
    async (_owner, section, title) => {
      const { user } = renderCodebook();

      await user.click(
        screen.getByRole('button', {
          name: `Edit dynamic attributes of ${section}`,
        }),
      );
      const dialog = await screen.findByRole('dialog', { name: title });
      expect(
        within(dialog).getByRole('heading', { name: 'Dynamic attributes' }),
      ).toBeInTheDocument();
    },
  );

  it('opens a node type’s label from its row, in the editor of the node type', async () => {
    const { user } = renderCodebook();

    await user.click(
      screen.getByRole('button', { name: 'Edit the label of person' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit this node type',
    });
    await waitFor(() =>
      expect(
        within(dialog).getByRole('textbox', { name: /^Label/ }),
      ).toHaveFocus(),
    );
  });

  it.each([
    ['a node type’s', 'Short name', 'Dynamic attribute for person nodes'],
    ['the ego’s', 'Greeting', 'Dynamic attribute for the ego'],
    ['the interview’s', 'Study name', 'Dynamic attribute for the interview'],
  ] as const)(
    'opens %s dynamic attribute from its row, and saves it',
    async (_whose, name, title) => {
      const owning = (called: string) => ({
        dynamicAttributes: {
          [DYNAMIC_ATTRIBUTE]: {
            name: called,
            type: 'number' as const,
            value: { number: 3 },
          },
        },
      });
      const { user, store } = renderCodebook({
        prepare: ({ codebook }) => {
          const person = codebook.node?.[PERSON];
          if (person === undefined) throw new Error('No Person node type.');
          if (name === 'Short name') Object.assign(person, owning(name));
          if (name === 'Greeting') {
            codebook.ego = { ...codebook.ego, ...owning(name) };
          }
          if (name === 'Study name') codebook.interview = owning(name);
        },
      });

      await user.click(
        screen.getByRole('button', { name: `Edit dynamic attribute ${name}` }),
      );
      const dialog = await screen.findByRole('dialog', { name: title });
      const field = within(dialog).getByRole('textbox', { name: /^Name/ });
      expect(field).toHaveValue(name);
      await user.type(field, ' 2');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      const { node, ego, interview } = getCodebook(store.getState()) ?? {};
      expect(
        [node?.[PERSON], ego, interview].map(
          (owner) => owner?.dynamicAttributes?.[DYNAMIC_ATTRIBUTE]?.name,
        ),
      ).toContain(`${name} 2`);
    },
  );

  it('creates a dynamic attribute of the interview, and moves to it', async () => {
    const { user } = renderCodebook();
    await user.click(
      screen.getByRole('button', { name: 'Create dynamic attribute' }),
    );
    const dialog = within(
      await screen.findByRole('dialog', {
        name: 'Dynamic attribute for the interview',
      }),
    );
    await user.type(dialog.getByRole('textbox', { name: /^Name/ }), 'Wave');
    await user.selectOptions(
      dialog.getByRole('combobox', { name: /^Type/ }),
      'Number',
    );
    await user.click(await dialog.findByRole('combobox', { name: /^Value/ }));
    await user.click(await screen.findByRole('option', { name: /^A number/ }));
    await user.type(dialog.getByRole('textbox', { name: /^Value/ }), '2');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Edit dynamic attribute Wave' }),
      ).toHaveFocus(),
    );
  });

  it('deletes a dynamic attribute from its row, unless something uses it', async () => {
    const { user, store } = renderCodebook({
      prepare: ({ codebook }) => {
        codebook.interview = {
          dynamicAttributes: {
            [DYNAMIC_ATTRIBUTE]: {
              name: 'Wave',
              type: 'number',
              value: { number: 1 },
            },
            [READER]: {
              name: 'Next wave',
              type: 'number',
              value: {
                value: dynamicValueNameFor({
                  kind: 'interviewDynamicAttribute',
                  id: DYNAMIC_ATTRIBUTE,
                }),
              },
            },
          },
        };
      },
    });
    const remove = (name: string) =>
      screen.getByRole('button', { name: `Delete dynamic attribute ${name}` });
    expect(remove('Wave')).toHaveAttribute('aria-disabled', 'true');
    expect(remove('Wave')).toHaveAccessibleDescription(
      'To delete this attribute, first remove it from the places listed under “Used in”.',
    );
    // The store is asked again, whatever the page would offer.
    await expect(
      store
        .dispatch(
          deleteDynamicAttributeAsync({
            entity: 'interview',
            id: DYNAMIC_ATTRIBUTE,
          }),
        )
        .unwrap(),
    ).rejects.toThrow(/in use and cannot be deleted/);

    for (const name of ['Next wave', 'Wave']) {
      await user.click(remove(name));
      const asked = globalThis.__architectDialogMocks.confirm.mock.lastCall;
      await act(async () => {
        await asked?.[0]?.onConfirm?.();
      });
    }
    // An interview that has nothing has no section in the codebook.
    expect(getCodebook(store.getState())).not.toHaveProperty('interview');
  });

  it('the section of an edge type shows Directed and its rules in words', () => {
    const PROFESSIONAL = templateTypeId(
      developmentProtocol,
      'edge',
      'professional',
    );
    const FRIEND = templateTypeId(developmentProtocol, 'edge', 'friend');
    const VENUE = templateTypeId(developmentProtocol, 'node', 'venue');
    renderCodebook({
      prepare: (protocol) => {
        const professional = protocol.codebook.edge?.[PROFESSIONAL];
        const friend = protocol.codebook.edge?.[FRIEND];
        if (!professional || !friend) throw new Error('no edge types');
        professional.directed = true;
        professional.endpointRules = [
          { sourceType: PERSON, targetType: VENUE },
          { sourceType: PERSON, targetType: PERSON },
        ];
        friend.endpointRules = [{ sourceType: PERSON, targetType: VENUE }];
      },
    });

    expect(sectionNamed('professional')).toHaveTextContent(
      'Edge type · Directed · person to venue, person to person · ',
    );
    expect(sectionNamed('friend')).toHaveTextContent(
      'Edge type · Undirected · between person and venue · ',
    );
    // The development protocol's own rule.
    expect(sectionNamed('visits')).toHaveTextContent(
      'Edge type · Directed · person to venue · ',
    );
    expect(sectionNamed('family_edge')).toHaveTextContent(
      'Edge type · Undirected · Any two node types · ',
    );
  });
});
