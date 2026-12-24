import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { hasOpenNestedEditor } from '~/components/DialogForm/nestedDraftRegistry';
import { getCodebook } from '~/selectors/protocol';
import { templateTypeId } from '~/templates/__tests__/templateCodebookIds';
import { developmentProtocol } from '~/templates/development-protocol';

import { renderCodebook, sectionNamed } from './renderCodebook';

const PERSON = templateTypeId(developmentProtocol, 'node', 'person');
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
    ['a node type’s', 'Short name', 'Edit this node type'],
    ['the participant’s', 'Greeting', 'Edit the participant'],
    ['the interview’s', 'Study name', 'Edit the interview'],
  ] as const)(
    'opens %s dynamic attribute from its row, in the editor of its owner',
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
      const { user } = renderCodebook({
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
      await waitFor(() =>
        expect(
          within(dialog).getByRole('button', { name: new RegExp(name) }),
        ).toHaveFocus(),
      );
    },
  );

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
