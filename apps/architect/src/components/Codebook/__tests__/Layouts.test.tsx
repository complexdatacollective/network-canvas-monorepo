import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { testId } from '@codaco/protocol-builder/testing/testId';
import {
  asEntityAttributeReference,
  getStageNodeTypes,
} from '@codaco/protocol-validation';
import { routeFocusTargetProps } from '~/components/RouteFocus';
import { deleteLayoutAsync } from '~/ducks/modules/protocol/codebook';
import { getProtocol } from '~/selectors/protocol';

// The delete confirmation is part of what these tests check.
vi.unmock('@codaco/fresco-ui/dialogs/useDialog');

import {
  protocolShowingUnplacedLayout,
  SHOWN_ONLY_LAYOUT,
} from '~/templates/__tests__/layoutReadFixtures';
import { templateTypeId } from '~/templates/__tests__/templateCodebookIds';
import { developmentProtocol } from '~/templates/development-protocol';

import { querySection, renderCodebook, sectionNamed } from './renderCodebook';

// The fixture's first Sociogram places people in closenessLayout, and its
// Network Composer places people and venues there; its first Narrative shows
// closenessLayout and shownOnlyLayout, a layout no stage places nodes in. Its
// second Sociogram places venues in Layout. The people-and-venues Sociogram
// places both types in people_and_venues, which the second Narrative shows.
// Nothing uses manualLayout or Layout_Manual.
const FIXTURE = protocolShowingUnplacedLayout().protocol;

const layoutId = (name: string) => {
  const entry = Object.entries(FIXTURE.codebook.layouts ?? {}).find(
    ([, layout]) => layout.name === name,
  );
  if (!entry) throw new Error(`The protocol has no layout "${name}".`);
  return entry[0];
};

const stageId = (label: string) => {
  const stage = developmentProtocol.stages.find(
    (candidate) => candidate.label === label,
  );
  if (!stage) throw new Error(`The protocol has no stage "${label}".`);
  return stage.id;
};

const PERSON = templateTypeId(developmentProtocol, 'node', 'person');

/** The names listed after `term` in an entry. */
const listed = (entry: HTMLElement, term: string) => {
  const definition = within(entry).getByText(term).nextElementSibling;
  if (!(definition instanceof HTMLElement)) {
    throw new Error(`Nothing is listed after "${term}".`);
  }
  return within(definition)
    .getAllByRole('listitem')
    .map((item) => item.textContent);
};

const LAYOUTS_ROW = 'Layouts';

/** The list that the words saying how much uses a layout open. */
const usesOf = (name: string) => {
  fireEvent.click(
    within(sectionNamed(name)).getByRole('button', { name: /^used in/ }),
  );
  return screen.findByRole('dialog', { name: 'Used in' });
};
const closeUses = async () => {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
};

const search = (term: string) => {
  fireEvent.change(
    screen.getByRole('searchbox', { name: 'Search the codebook' }),
    { target: { value: term } },
  );
};

const showUnusedOnly = () => {
  fireEvent.click(screen.getByRole('checkbox', { name: 'Show unused only' }));
};

const layoutsGroup = () =>
  within(
    screen.getByRole('navigation', { name: 'Codebook sections' }),
  ).getByRole('heading', { name: 'Layouts' }).parentElement?.parentElement;

describe('the layouts on the Codebook page', () => {
  it('lists each layout with setting stages, reading stages and node types', async () => {
    renderCodebook({ protocol: FIXTURE });

    const closeness = await usesOf('closenessLayout');
    expect(listed(closeness, 'Created on')).toEqual([
      'Sociogram',
      'Network Composer',
    ]);
    expect(listed(closeness, 'Shown on')).toEqual(['Narrative']);
    expect(listed(closeness, 'Applied to')).toEqual(['person', 'venue']);
    expect(
      within(closeness).getByRole('link', { name: 'Narrative' }),
    ).toHaveAttribute('href', `/protocol/stage/${stageId('Narrative')}`);
    expect(
      within(closeness).getByRole('link', { name: 'person' }),
    ).toHaveAttribute('href', `#codebook-node-${PERSON}`);

    await closeUses();
    const shared = await usesOf('people_and_venues');
    expect(listed(shared, 'Created on')).toEqual([
      'Sociogram with people and venues',
    ]);
    expect(listed(shared, 'Shown on')).toEqual([
      'Narrative with people and venues',
    ]);
    expect(listed(shared, 'Applied to')).toEqual(['person', 'venue']);

    // A layout that is only read has no node types with positions in it.
    await closeUses();
    const shownOnly = await usesOf(SHOWN_ONLY_LAYOUT.name);
    expect(listed(shownOnly, 'Shown on')).toEqual(['Narrative']);
    expect(within(shownOnly).queryByText('Applied to')).not.toBeInTheDocument();
  });

  it('offers delete only for an unused layout', async () => {
    const { store } = renderCodebook({ protocol: FIXTURE });

    for (const name of [
      'closenessLayout',
      SHOWN_ONLY_LAYOUT.name,
      'Layout',
      'people_and_venues',
    ]) {
      expect(
        within(sectionNamed(name)).getByRole('button', {
          name: 'Delete layout',
        }),
      ).toHaveAccessibleDescription(
        'To delete this layout, first remove it from the stages that use it.',
      );
    }
    const unused = sectionNamed('manualLayout');
    expect(within(unused).getByText('not used')).toBeInTheDocument();

    fireEvent.click(
      within(unused).getByRole('button', { name: 'Delete layout' }),
    );
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByTestId('dialog-primary'));

    await waitFor(() => {
      expect(
        getProtocol(store.getState())?.codebook.layouts,
      ).not.toHaveProperty(layoutId('manualLayout'));
    });
    expect(getProtocol(store.getState())?.codebook.layouts).toHaveProperty(
      layoutId('closenessLayout'),
    );
  });

  it('moves focus to the page heading once a layout is deleted', async () => {
    render(<h1 {...routeFocusTargetProps}>Codebook</h1>);
    renderCodebook({ protocol: FIXTURE });

    fireEvent.click(
      within(sectionNamed('manualLayout')).getByRole('button', {
        name: 'Delete layout',
      }),
    );
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByTestId('dialog-primary'));

    // The button that opened the dialog went with its section, so focus would
    // otherwise fall back to the top of the document.
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveFocus(),
    );
  });

  it('says so when the protocol has no layouts', () => {
    const protocol = structuredClone(FIXTURE);
    protocol.codebook.layouts = {};
    renderCodebook({ protocol });

    expect(layoutsGroup()).toHaveTextContent(/No layouts yet/);
  });

  it('does not offer delete for a layout that only a filter rule names', async () => {
    const protocol = structuredClone(FIXTURE);
    const sociogram = protocol.stages.find(
      (stage) => stage.id === stageId('Sociogram'),
    );
    if (sociogram?.type !== 'Sociogram') {
      throw new Error('The protocol has no Sociogram.');
    }
    sociogram.filter = {
      join: 'OR',
      rules: [
        {
          type: 'node',
          id: testId('placed-rule'),
          options: {
            type: PERSON,
            attribute: asEntityAttributeReference(layoutId('manualLayout')),
            operator: 'EXISTS',
          },
        },
      ],
    };
    renderCodebook({ protocol });

    const named = sectionNamed('manualLayout');
    expect(
      listed(await usesOf('manualLayout'), 'Stages with rules that name it'),
    ).toEqual(['Sociogram']);
    expect(within(named).queryByText('not used')).not.toBeInTheDocument();
    expect(
      within(named).getByRole('button', { name: 'Delete layout' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('refuses to delete a layout that a stage uses, whatever the page shows', async () => {
    const { store } = renderCodebook({ protocol: FIXTURE });

    await expect(
      store
        .dispatch(deleteLayoutAsync({ layoutId: SHOWN_ONLY_LAYOUT.id }))
        .unwrap(),
    ).rejects.toThrow(/in use and cannot be deleted/);
    expect(getProtocol(store.getState())?.codebook.layouts).toHaveProperty(
      SHOWN_ONLY_LAYOUT.id,
    );
  });

  it('a node type entry lists its layouts', () => {
    renderCodebook({ protocol: FIXTURE });

    const entry = sectionNamed('person');
    expect(listed(entry, LAYOUTS_ROW)).toEqual([
      'closenessLayout',
      'people_and_venues',
    ]);
    const link = within(entry).getByRole('link', { name: 'closenessLayout' });
    expect(link).toHaveAttribute(
      'href',
      `#${sectionNamed('closenessLayout').id}`,
    );
  });

  it('lists no layouts on a node type that no stage places, or on an edge type', () => {
    const VENUE = templateTypeId(developmentProtocol, 'node', 'venue');
    const protocol = structuredClone(FIXTURE);
    protocol.stages = protocol.stages.filter(
      (stage) =>
        !(stage.type === 'Sociogram' || stage.type === 'NetworkComposer') ||
        !getStageNodeTypes(stage).includes(VENUE),
    );
    renderCodebook({ protocol });

    expect(listed(sectionNamed('person'), LAYOUTS_ROW)).toEqual([
      'closenessLayout',
    ]);
    expect(
      within(sectionNamed('venue')).queryByText(LAYOUTS_ROW),
    ).not.toBeInTheDocument();
    expect(
      within(sectionNamed('friend')).queryByText(LAYOUTS_ROW),
    ).not.toBeInTheDocument();
  });

  it('moves to a layout, past a filter that hides it', async () => {
    renderCodebook({ protocol: FIXTURE });
    search('person');
    expect(querySection('closenessLayout')).not.toBeInTheDocument();

    const followed = fireEvent.click(
      within(sectionNamed('person')).getByRole('link', {
        name: 'closenessLayout',
      }),
    );

    // The browser's own jump to the anchor is replaced, not added to.
    expect(followed).toBe(false);
    await waitFor(() =>
      expect(
        within(
          screen.getByRole('heading', { level: 2, name: 'closenessLayout' }),
        ).getByText('closenessLayout').parentElement,
      ).toHaveFocus(),
    );
  });

  it('lists only the layouts whose names match the search', () => {
    renderCodebook({ protocol: FIXTURE });

    search('closeness');

    expect(sectionNamed('closenessLayout')).toBeInTheDocument();
    expect(querySection('manualLayout')).not.toBeInTheDocument();
  });

  it('lists only unused layouts under "Show unused only"', () => {
    renderCodebook({ protocol: FIXTURE });

    showUnusedOnly();

    expect(sectionNamed('manualLayout')).toBeInTheDocument();
    for (const name of [
      'closenessLayout',
      SHOWN_ONLY_LAYOUT.name,
      'Layout',
      'people_and_venues',
    ]) {
      expect(querySection(name)).not.toBeInTheDocument();
    }
  });
});
