import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder/testing/testId';
import {
  createProtocolObjectId,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';
import { getProtocol } from '~/selectors/protocol';

import {
  closedCellOnceLeft,
  openCell,
  type RenderedTable,
  renderTranslationTable,
} from './renderTranslationTable';

// Every protocol shows the interview's Back button, which Network Canvas
// words as "Back" in English.
const study = (
  interfaceText?: CurrentProtocol['interfaceText'],
): CurrentProtocol => ({
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [
    {
      id: createProtocolObjectId(),
      type: 'Information',
      label: 'Welcome',
      content: { en: '# Hello\n\nRead this' },
    },
  ],
  ...(interfaceText === undefined ? {} : { interfaceText }),
});

const save = async (user: ReturnType<typeof userEvent.setup>) => {
  const button = screen.getByRole('button', { name: 'Save' });
  await user.click(button);
  await waitFor(() => expect(button).toBeEnabled());
};

const heldInterfaceText = (store: RenderedTable['store']) =>
  getProtocol(store.getState())?.interfaceText;

/** The English cell of the Back button's wording, before it has focus. */
const backCell = () =>
  screen.getByRole('button', { name: /Back button English$/ });

/**
 * Opens the cell of the Back button's wording, and gives its editor with
 * everything in it selected: interface text is edited as any other text
 * that can show values.
 */
const openBack = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(backCell());
  const editor = await screen.findByRole('textbox', {
    name: /Back button English$/,
  });
  await waitFor(() => expect(editor).toHaveFocus());
  await user.keyboard('{Control>}a{/Control}');
  return editor;
};

/** Leaves the cell for the page content's English cell. */
const leaveCell = async (user: ReturnType<typeof userEvent.setup>) => {
  await openCell(user, /Configure content English$/);
  await waitFor(() =>
    expect(
      screen.queryByRole('textbox', { name: /Back button English$/ }),
    ).not.toBeInTheDocument(),
  );
};

describe('a text Network Canvas words, in the translation table', () => {
  it("shows Network Canvas's wording where the protocol has none, and stores a rewording", async () => {
    const { store, user } = renderTranslationTable(study());
    expect(heldInterfaceText(store)).toBeUndefined();
    expect(backCell().closest('td')).toHaveTextContent(/^Back/);

    const editor = await openBack(user);
    expect(editor).toHaveTextContent(/^Back$/);
    await user.keyboard('Previous');
    await leaveCell(user);
    await save(user);

    expect(heldInterfaceText(store)).toEqual({
      navigation: { back: { en: 'Previous' } },
    });
  });

  it('names a dynamic attribute of the interview that the wording shows', () => {
    const SIZE = testId('dynamic attribute/size');
    const shown = dynamicValueNameFor({
      kind: 'interviewDynamicAttribute',
      id: SIZE,
    });
    renderTranslationTable({
      ...study({ navigation: { back: { en: `Back {${shown}}` } } }),
      codebook: {
        interview: {
          dynamicAttributes: {
            [SIZE]: {
              name: 'Network size',
              type: 'number',
              value: { number: 3 },
            },
          },
        },
      },
    });

    expect(backCell().closest('td')).toHaveTextContent(/^Back Network size/);
  });

  it("goes back to Network Canvas's wording when its cell is left empty, and stores nothing for it", async () => {
    const { store, user } = renderTranslationTable(
      study({ navigation: { back: { en: 'Previous' } } }),
    );

    await openBack(user);
    await user.keyboard('{Backspace}');
    await leaveCell(user);

    expect(backCell().closest('td')).toHaveTextContent(/^Back/);
    expect(backCell()).not.toHaveAttribute('aria-invalid', 'true');

    await save(user);
    expect(heldInterfaceText(store)).toBeUndefined();
    expect(backCell().closest('td')).toHaveTextContent(/^Back/);
  });

  // A save started from the keyboard checks the cells before the emptied
  // one is left, so nothing has put its wording back yet.
  it("saves an emptied cell that still has focus as Network Canvas's wording", async () => {
    const { store, user } = renderTranslationTable(
      study({ navigation: { back: { en: 'Previous' } } }),
    );

    const editor = await openBack(user);
    await user.keyboard('{Backspace}');
    expect(editor).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(heldInterfaceText(store)).toBeUndefined());
    // The cell keeps focus, not refused, and reads as Network Canvas words
    // it once it is left.
    expect(editor).toHaveFocus();
    expect(editor).not.toHaveAttribute('aria-invalid', 'true');
    await leaveCell(user);
    expect(backCell().closest('td')).toHaveTextContent(/^Back/);
  });

  it('stores nothing for a rewording typed back to exactly what Network Canvas says', async () => {
    const { store, user } = renderTranslationTable(
      study({ navigation: { back: { en: 'Previous' } } }),
    );

    await openBack(user);
    await user.keyboard('Back');
    await leaveCell(user);
    await save(user);

    expect(heldInterfaceText(store)).toBeUndefined();
  });

  it('still refuses to clear the only translation of a text Network Canvas does not word', async () => {
    const { user } = renderTranslationTable(study());

    await user.clear(await openCell(user, /Configure content English$/));
    // The first Escape selects the block that the caret is in.
    await user.keyboard('{Escape}{Escape}');

    const content = await closedCellOnceLeft(/Configure content English$/);
    await waitFor(() =>
      expect(content).toHaveAttribute('aria-invalid', 'true'),
    );
  });

  it('starts the label of a node type in a language that Network Canvas does not word from the logic of its English wording', () => {
    renderTranslationTable({
      ...study(),
      localization: { defaultLocale: 'en', locales: ['en', 'ja'] },
      codebook: { node: { person: nodeTypeFixture() }, edge: {}, ego: {} },
    });

    const header = screen
      .getAllByRole('rowheader')
      .find((each) => each.firstElementChild?.textContent === 'Label');
    const row = header?.closest('tr');
    if (!row) throw new Error('expected the label row');
    const japanese = within(row).getAllByRole('cell')[1];
    const starting = japanese?.querySelector('[data-starting-translation]');
    if (!starting) throw new Error('expected the English wording’s logic');
    // Conditional text, as any text with conditional text: the rule of each
    // version, with none of the English wording, each waiting for its
    // translation.
    expect(
      Array.from(
        starting.querySelectorAll('[data-branch-summary]'),
        (version) => version.textContent,
      ),
    ).toEqual([
      'If Find attribute (name) has an answerNot translated yet.',
      'Else if Find attribute (label) has an answerNot translated yet.',
      'OtherwiseNot translated yet.',
    ]);
    expect(starting).not.toHaveTextContent(/Node\b/);
    expect(within(row).getByText('Needs translation')).toBeInTheDocument();
  });
});
