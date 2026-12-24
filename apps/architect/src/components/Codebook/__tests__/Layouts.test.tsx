import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { testId } from '@codaco/protocol-builder/testing/testId';
import { asEntityAttributeReference } from '@codaco/protocol-validation';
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

const row = (name: string) => {
  const found = screen
    .getByRole('button', { name: `View layout ${name}` })
    .closest('tr');
  if (found === null) throw new Error(`No row for the layout “${name}”.`);
  return found;
};
const queryRow = (name: string) =>
  screen.queryByRole('button', { name: `View layout ${name}` });

/** Opens the row of a layout, which closes the one that was open. */
const openRow = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: `View layout ${name}` }));
  const details = row(name).nextElementSibling;
  if (!(details instanceof HTMLElement)) {
    throw new Error(`The row of the layout “${name}” did not open.`);
  }
  return details;
};

const REMOVE_FIRST =
  'To delete this layout, first remove it from the stages that use it.';

const search = (term: string) => {
  fireEvent.change(
    screen.getByRole('searchbox', { name: 'Search the codebook' }),
    { target: { value: term } },
  );
};

const showUnusedOnly = () => {
  fireEvent.click(screen.getByRole('checkbox', { name: 'Show unused only' }));
};

const sidebar = () =>
  within(screen.getByRole('navigation', { name: 'Codebook sections' }));

describe('the layouts on the Codebook page', () => {
  it('lists each layout with setting stages, reading stages and node types', () => {
    renderCodebook({ protocol: FIXTURE });

    const closeness = openRow('closenessLayout');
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

    const shared = openRow('people_and_venues');
    expect(listed(shared, 'Created on')).toEqual([
      'Sociogram with people and venues',
    ]);
    expect(listed(shared, 'Shown on')).toEqual([
      'Narrative with people and venues',
    ]);
    expect(listed(shared, 'Applied to')).toEqual(['person', 'venue']);

    // A layout that is only read has no node types with positions in it.
    const shownOnly = openRow(SHOWN_ONLY_LAYOUT.name);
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
      const details = within(openRow(name));
      expect(details.getByText(REMOVE_FIRST)).toBeInTheDocument();
      expect(
        details.queryByRole('button', { name: 'Delete layout' }),
      ).not.toBeInTheDocument();
    }
    expect(
      within(row('manualLayout')).getByText('Not used'),
    ).toBeInTheDocument();
    const unused = openRow('manualLayout');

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

  it('moves focus to the section once a layout is deleted, and to the page after the last one', async () => {
    render(<h1 {...routeFocusTargetProps}>Codebook</h1>);
    renderCodebook({ protocol: FIXTURE });
    const remove = async (name: string) => {
      fireEvent.click(
        within(openRow(name)).getByRole('button', { name: 'Delete layout' }),
      );
      await screen.findByRole('dialog');
      fireEvent.click(screen.getByTestId('dialog-primary'));
      await waitFor(() => expect(queryRow(name)).not.toBeInTheDocument());
    };

    showUnusedOnly();
    // The button that opened the dialog went with its row.
    await remove('manualLayout');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Layouts' })).toHaveFocus(),
    );

    // The section goes with its last row.
    await remove('Layout_Manual');
    expect(querySection('Layouts')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(document.body).not.toHaveFocus();
      expect(document.activeElement).toHaveAttribute('aria-expanded');
    });
  });

  it('has no section when the protocol has no layouts', () => {
    const protocol = structuredClone(FIXTURE);
    protocol.codebook.layouts = {};
    renderCodebook({ protocol });

    expect(querySection('Layouts')).not.toBeInTheDocument();
    expect(sidebar().queryByRole('button', { name: /^Layouts/ })).toBeNull();
  });

  it('is one section at the end, with a row for each layout', () => {
    renderCodebook({ protocol: FIXTURE });
    const section = within(sectionNamed('Layouts'));

    expect(sectionNamed('Layouts').nextElementSibling).toBeNull();
    const count = Object.keys(FIXTURE.codebook.layouts ?? {}).length;
    expect(section.getByText(`${count} layouts`)).toBeInTheDocument();
    const names = section
      .getAllByRole('button', { name: /^View layout/ })
      .map((button) => button.getAttribute('aria-label'));
    expect(names).toHaveLength(count);
    expect(names).toEqual(
      names.toSorted((a, b) => `${a}`.localeCompare(`${b}`)),
    );
    expect(sidebar().getAllByRole('button', { name: /^Layouts/ })).toHaveLength(
      1,
    );

    const closeness = row('closenessLayout');
    expect(closeness).toHaveTextContent('Applied to person and venue');
    expect(closeness).toHaveTextContent('3 stages');
    // What a heading of a type has, and the layouts say for themselves.
    expect(
      section.queryByRole('button', { name: /^(Edit|Add|Delete|used)/ }),
    ).not.toBeInTheDocument();

    fireEvent.click(section.getByRole('button', { name: 'Layouts' }));
    expect(queryRow('closenessLayout')).not.toBeInTheDocument();
  });

  it('does not offer delete for a layout that only a filter rule names', () => {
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

    expect(row('manualLayout')).toHaveTextContent('Sociogram');
    const details = openRow('manualLayout');
    expect(listed(details, 'Stages with rules that name it')).toEqual([
      'Sociogram',
    ]);
    expect(within(details).getByText(REMOVE_FIRST)).toBeInTheDocument();
    expect(
      within(details).queryByRole('button', { name: 'Delete layout' }),
    ).not.toBeInTheDocument();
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

  it('leaves the names of layouts to their own rows', () => {
    renderCodebook({ protocol: FIXTURE });

    expect(sectionNamed('person')).not.toHaveTextContent('closenessLayout');
  });

  it('moves to a node type of a layout, past a search that hides it', async () => {
    renderCodebook({ protocol: FIXTURE });
    search('closeness');
    expect(querySection('person')).not.toBeInTheDocument();

    const followed = fireEvent.click(
      within(openRow('closenessLayout')).getByRole('link', { name: 'person' }),
    );

    // The browser's own jump to the anchor is replaced, not added to.
    expect(followed).toBe(false);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'person' })).toHaveFocus(),
    );
  });

  it('lists only the layouts whose names match the search', () => {
    renderCodebook({ protocol: FIXTURE });

    search('closeness');

    expect(row('closenessLayout')).toBeInTheDocument();
    expect(queryRow('manualLayout')).not.toBeInTheDocument();
    search('layouts');
    expect(queryRow('people_and_venues')).toBeInTheDocument();
  });

  it('lists only unused layouts under "Show unused only"', () => {
    renderCodebook({ protocol: FIXTURE });

    showUnusedOnly();

    expect(row('manualLayout')).toBeInTheDocument();
    for (const name of [
      'closenessLayout',
      SHOWN_ONLY_LAYOUT.name,
      'Layout',
      'people_and_venues',
    ]) {
      expect(queryRow(name)).not.toBeInTheDocument();
    }
  });
});
