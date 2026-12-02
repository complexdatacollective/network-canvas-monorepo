import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { createProtocolObjectId } from '@codaco/protocol-validation';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';
import { getProtocol } from '~/selectors/protocol';

import {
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
      label: { en: 'Welcome' },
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

describe('a text Network Canvas words, in the translation table', () => {
  it("shows Network Canvas's wording where the protocol has none, and stores a rewording", async () => {
    const { store, user } = renderTranslationTable(study());
    expect(heldInterfaceText(store)).toBeUndefined();

    const back = screen.getByDisplayValue('Back');
    await user.clear(back);
    await user.type(back, 'Previous');
    await save(user);

    expect(heldInterfaceText(store)).toEqual({
      navigation: { back: { en: 'Previous' } },
    });
  });

  it("goes back to Network Canvas's wording when its cell is left empty, and stores nothing for it", async () => {
    const { store, user } = renderTranslationTable(
      study({ navigation: { back: { en: 'Previous' } } }),
    );

    const back = screen.getByDisplayValue('Previous');
    await user.clear(back);
    await user.tab();

    expect(back).toHaveValue('Back');
    expect(back).not.toHaveAttribute('aria-invalid', 'true');

    await save(user);
    expect(heldInterfaceText(store)).toBeUndefined();
    expect(back).toHaveValue('Back');
  });

  // A save started from the keyboard checks the cells before the emptied
  // one is left, so nothing has put its wording back yet.
  it("saves an emptied cell that still has focus as Network Canvas's wording", async () => {
    const { store, user } = renderTranslationTable(
      study({ navigation: { back: { en: 'Previous' } } }),
    );

    const back = screen.getByDisplayValue('Previous');
    await user.clear(back);
    expect(back).toHaveFocus();
    const button = screen.getByRole('button', { name: 'Save' });
    fireEvent.click(button);
    await waitFor(() => expect(heldInterfaceText(store)).toBeUndefined());

    expect(back).toHaveFocus();
    await waitFor(() => expect(back).toHaveValue('Back'));
    expect(back).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('stores nothing for a rewording typed back to exactly what Network Canvas says', async () => {
    const { store, user } = renderTranslationTable(
      study({ navigation: { back: { en: 'Previous' } } }),
    );

    const back = screen.getByDisplayValue('Previous');
    await user.clear(back);
    await user.type(back, 'Back');
    await save(user);

    expect(heldInterfaceText(store)).toBeUndefined();
  });

  it('still refuses to clear the only translation of a text Network Canvas does not word', async () => {
    const { user } = renderTranslationTable(study());

    const title = screen.getByDisplayValue('Welcome');
    await user.clear(title);
    await user.tab();

    expect(title).toHaveValue('');
    await waitFor(() => expect(title).toHaveAttribute('aria-invalid', 'true'));
  });

  it('starts the default node label in a language that Network Canvas does not word from the logic of its English wording', () => {
    renderTranslationTable({
      ...study(),
      localization: { defaultLocale: 'en', locales: ['en', 'ja'] },
      codebook: { node: { person: nodeTypeFixture() }, edge: {}, ego: {} },
    });

    const header = screen
      .getAllByRole('rowheader')
      .find(
        (each) =>
          each.firstElementChild?.textContent ===
          'Messages › Default node label',
      );
    const row = header?.closest('tr');
    if (!row) throw new Error('expected the default node label row');
    const japanese = within(row).getAllByRole('cell')[1];
    const starting = japanese?.querySelector('[data-starting-translation]');
    if (!starting) throw new Error('expected the English wording’s logic');
    // One If … else, as any text with inline logic: the rule of each
    // version, with none of the English wording, each waiting for its
    // translation.
    expect(
      Array.from(
        starting.querySelectorAll('[data-branch-summary]'),
        (version) => version.textContent,
      ),
    ).toEqual([
      'If: Find attribute (name) has an answerNot translated yet.',
      'Else if: Find attribute (label) has an answerNot translated yet.',
      'OtherwiseNot translated yet.',
    ]);
    expect(starting).not.toHaveTextContent(/Node\b/);
    expect(within(row).getByText('Needs translation')).toBeInTheDocument();
  });

  it('tags the default node label as wording supplied by Network Canvas until the protocol rewords it', () => {
    const defaultLabelCell = (protocol: CurrentProtocol) => {
      renderTranslationTable(protocol);
      const header = screen
        .getAllByRole('rowheader')
        .find(
          (each) =>
            each.firstElementChild?.textContent ===
            'Messages › Default node label',
        );
      const cell = header?.closest('tr')?.querySelector('td');
      if (!cell) throw new Error('expected the default node label row');
      return cell;
    };
    const supplied = defaultLabelCell({
      ...study(),
      codebook: { node: { person: nodeTypeFixture() }, edge: {}, ego: {} },
    });
    expect(
      within(supplied).getByText('Wording supplied by Network Canvas'),
    ).toBeInTheDocument();
    cleanup();

    const reworded = defaultLabelCell({
      ...study({
        messages: {
          defaultNodeLabel: {
            en: '{hasName, select, true {{name}} other {Person {number}}}',
          },
        },
      }),
      codebook: { node: { person: nodeTypeFixture() }, edge: {}, ego: {} },
    });
    expect(
      within(reworded).queryByText('Wording supplied by Network Canvas'),
    ).toBeNull();
  });
});
