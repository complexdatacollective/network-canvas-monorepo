import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import { getProtocol } from '~/selectors/protocol';

import {
  type RenderedTable,
  renderTranslationTable,
} from './renderTranslationTable';

/**
 * Built-in wording in the translation table: edited with the same editor,
 * toolbar and Attribute menu as any other text, its logic chosen by its
 * contextual attributes, and checked for the contextual attributes that it
 * must show.
 */

const SIBLINGS =
  '{isYou, select, true {Your brothers and sisters} other {Brothers and sisters of {name}}}';

const protocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [
    {
      id: 'family',
      type: 'FamilyPedigree',
      label: { en: 'Family', fr: 'Famille' },
      completeness: {
        itemText: { siblings: { listItem: { en: SIBLINGS } } },
      },
    },
  ],
} as unknown as CurrentProtocol;

/** The protocol with the list item worded as `listItem`. */
const withListItem = (listItem: string) => {
  const shown = structuredClone(protocol);
  const stage = shown.stages[0];
  if (
    stage !== undefined &&
    'completeness' in stage &&
    stage.completeness?.itemText?.siblings
  ) {
    stage.completeness.itemText.siblings.listItem = { en: listItem };
  }
  return shown;
};

const renderTable = (shown: CurrentProtocol = protocol) =>
  renderTranslationTable(shown);

const listItem = (store: RenderedTable['store']): unknown => {
  const stage = getProtocol(store.getState())?.stages[0];
  return stage && 'completeness' in stage
    ? stage.completeness?.itemText?.siblings?.listItem
    : undefined;
};

/**
 * Presses Save and waits for it to finish: Save checks the protocol it would
 * write before writing it, which takes a moment.
 */
const save = async (user: RenderedTable['user']) => {
  const button = screen.getByRole('button', { name: 'Save' });
  await user.click(button);
  await waitFor(() => expect(button).toBeEnabled());
};

const cellName = (language: string) =>
  new RegExp(`Brothers and sisters item ${language}$`);

/** The cell of the list item, in `language`'s column, before it has focus. */
const wordingCell = (language: string) =>
  screen.getByRole('button', { name: cellName(language) });

/** The editor focus opens in that cell, once it has focus. */
const editedText = async (language: string) => {
  const text = await screen.findByRole('textbox', { name: cellName(language) });
  await waitFor(() => expect(text).toHaveFocus());
  return text;
};

/** Leaves the cell for the stage name's English cell. */
const leaveCell = async (user: RenderedTable['user'], language: string) => {
  await user.click(
    screen.getByRole('textbox', { name: /Stage name English$/ }),
  );
  await waitFor(() =>
    expect(screen.queryByRole('textbox', { name: cellName(language) })).toBe(
      null,
    ),
  );
};

describe('TranslationTable: built-in wording', () => {
  it('shows the wording as the stage editor does, its logic as the versions it chooses between', () => {
    renderTable();

    const cell = wordingCell('English').closest('td');
    const versions = [
      ...(cell?.querySelectorAll('[data-inline-logic-version]') ?? []),
    ];
    // The slash between two versions is drawn with the last word of the
    // version before it.
    expect(versions.map((version) => version.textContent)).toEqual([
      'Your brothers and sisters/',
      'Brothers and sisters of Person’s name',
    ]);
    // The contextual attribute is a pill, named as the Attribute menu names
    // it, never the name the wording stores it under.
    expect(cell?.querySelector('data[value="Person’s name"]')).not.toBeNull();
    expect(cell).not.toHaveTextContent('{name}');
  });

  it('offers its contextual attributes in the Attribute menu, and writes the one chosen', async () => {
    const { store, user } = renderTable();

    await user.click(wordingCell('French'));
    const text = await editedText('French');
    // A translation can word the text its own way: here one phrase that
    // names everyone, the participant included.
    await user.type(text, 'Frères et sœurs de ');
    await user.click(screen.getByRole('button', { name: 'Attribute' }));
    const menu = await screen.findByRole('dialog', {
      name: 'Insert an attribute',
    });
    expect(within(menu).getByText('Contextual attributes')).toBeVisible();
    // A Boolean contextual attribute chooses between versions, through
    // Logic: it is listed, but cannot be shown.
    expect(
      within(menu).getByRole('option', {
        name: /^The person is the participant/,
      }),
    ).toHaveAttribute('aria-disabled', 'true');
    await user.click(
      within(menu).getByRole('option', { name: /^Person’s name/ }),
    );
    await waitFor(() =>
      expect(text.querySelector('[data-inline-value="name"]')).not.toBeNull(),
    );
    await leaveCell(user, 'French');
    expect(listItem(store)).toEqual({ en: SIBLINGS });

    await save(user);
    expect(listItem(store)).toEqual({
      en: SIBLINGS,
      fr: 'Frères et sœurs de {name}',
    });
  });

  it('changes nothing when the cell is opened and left', async () => {
    const { store, user } = renderTable();
    const before = getProtocol(store.getState());

    await user.click(wordingCell('English'));
    await editedText('English');
    await leaveCell(user, 'English');
    await save(user);

    expect(getProtocol(store.getState())).toBe(before);
  });

  it('says which contextual attribute the wording must show, and refuses to save it', async () => {
    const { store, user } = renderTable();
    const before = getProtocol(store.getState());

    await user.click(wordingCell('French'));
    await user.type(await editedText('French'), 'Ses frères et sœurs');
    await leaveCell(user, 'French');

    expect(await screen.findByText(/This wording must show/)).toBeVisible();
    expect(wordingCell('French')).toHaveAttribute('aria-invalid', 'true');

    await save(user);
    expect(getProtocol(store.getState())).toBe(before);
  });

  // Network Canvas words this text, so a cell with none of the researcher's
  // wording is not an empty one: it reads as Network Canvas words it.
  it("goes back to Network Canvas's wording when its only translation is cleared", async () => {
    const { store, user } = renderTable(
      withListItem(
        '{isYou, select, true {Your siblings} other {Siblings of {name}}}',
      ),
    );

    await user.click(wordingCell('English'));
    await user.click(await editedText('English'));
    await user.keyboard('{Control>}a{/Control}{Backspace}');
    await leaveCell(user, 'English');

    await waitFor(() =>
      expect(wordingCell('English')).toHaveAccessibleDescription(
        /Add your biological brothers and sisters, or say you have none/,
      ),
    );
    expect(
      screen.queryByText(/This is the only translation/),
    ).not.toBeInTheDocument();

    await save(user);
    expect(listItem(store)).toBeUndefined();
  });
});
