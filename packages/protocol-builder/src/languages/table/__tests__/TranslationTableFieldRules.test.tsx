import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { testOptionId } from '@codaco/protocol-builder-core/testing/testId';
import {
  asEntityAttributeReference,
  type CurrentProtocol,
  CurrentProtocolSchema,
  validateProtocol,
  createProtocolObjectId,
} from '@codaco/protocol-validation';
import ecoGenetic from '@codaco/protocols/templates/eco-genetic-relationship-maps';

import { cellValue } from '../cellNames.ts';
import {
  closedCell,
  closedCellOnceLeft,
  editorWithFocus,
  openCell,
  type RenderedTable,
  renderTranslationTable,
} from './renderTranslationTable.tsx';

const template = CurrentProtocolSchema.parse(ecoGenetic);

const idNamed = (
  entries: Readonly<Record<string, { name: string }>> | undefined,
  name: string,
): string => {
  const found = Object.entries(entries ?? {}).find(
    ([, entry]) => entry.name === name,
  );
  if (!found) throw new Error(`The template has no "${name}".`);
  return found[0];
};
const PERSON = idNamed(template.codebook.node, 'Person');
const personVariable = (name: string) =>
  idNamed(template.codebook.node?.[PERSON]?.variables, name);

/**
 * A valid protocol in English and Spanish: a Narrative Pedigree with two
 * diseases, the first translated into Spanish as "Diabetes" and the second
 * not translated, and an attribute whose first two options are translated.
 */
const bilingual = (): CurrentProtocol => {
  const protocol = structuredClone(template);
  protocol.localization = { defaultLocale: 'en', locales: ['en', 'es'] };
  const stage = protocol.stages.find(
    ({ type }) => type === 'NarrativePedigree',
  );
  if (stage?.type !== 'NarrativePedigree') throw new Error('No pedigree');
  const [condition] = stage.diseases;
  if (!condition) throw new Error('No disease');
  stage.diseases = [
    { ...condition, label: { en: 'Cancer', es: 'Diabetes' } },
    {
      ...condition,
      id: createProtocolObjectId(),
      attribute: asEntityAttributeReference(personVariable('had_testing')),
      color: 'node-color-seq-2',
      label: { en: 'Heart disease' },
    },
  ];
  const livingStatus =
    protocol.codebook.node?.[PERSON]?.variables?.[
      personVariable('living_status')
    ];
  if (livingStatus?.type !== 'categorical') throw new Error('No options');
  const held = livingStatus.options;
  // Each option keeps the id the fixture gave it.
  const idOf = (value: string) =>
    held.find((option) => option.value === value)?.id ??
    testOptionId(personVariable('living_status'), value);
  livingStatus.options = [
    {
      id: idOf('living'),
      value: 'living',
      label: { en: 'Living', es: 'Vivo' },
    },
    {
      id: idOf('deceased'),
      value: 'deceased',
      label: { en: 'Deceased', es: 'Fallecido' },
    },
    { id: idOf('unknown'), value: 'unknown', label: { en: 'Don’t know' } },
  ];
  return protocol;
};

type Rendered = RenderedTable;

const diseaseName = (position: number, language: string) =>
  new RegExp(`Disease ${position} › Disease label ${language}$`);

/** A disease's name, in its cell before the cell has focus. */
const disease = (position: number, language: string) =>
  closedCell(diseaseName(position, language));

/** Opens a disease's name for editing, and gives back its editor. */
const openDisease = (
  user: Rendered['user'],
  position: number,
  language: string,
) => openCell(user, diseaseName(position, language));

const optionLabelName = (position: number, language: string) =>
  new RegExp(`living_status › Option ${position} label ${language}$`);

/** An option label's cell, which holds formatted text, before it has focus. */
const optionLabel = (position: number, language: string) =>
  screen.getByRole('button', { name: optionLabelName(position, language) });

/** The editor the option label's cell opens when it is selected. */
const openOptionLabel = async (
  user: Rendered['user'],
  position: number,
  language: string,
) => {
  await user.click(optionLabel(position, language));
  const editor = await screen.findByRole('textbox', {
    name: optionLabelName(position, language),
  });
  await waitFor(() => expect(editor).toHaveFocus());
  return editor;
};

/** The table cell holding `control`, which shows why it is refused. */
const cellOf = (control: HTMLElement) => {
  const cell = control.closest('td');
  if (!cell) throw new Error('Not in a cell');
  return cell;
};

const retype = async (
  user: Rendered['user'],
  box: HTMLElement,
  text: string,
) => {
  await user.clear(box);
  await user.type(box, text);
};

/** Presses Save and waits for the save, and the check before it, to end. */
const save = async (user: Rendered['user']) => {
  const button = screen.getByRole('button', { name: 'Save' });
  await user.click(button);
  await waitFor(() => expect(button).toBeEnabled());
};

describe('TranslationTable: the rules a field shares with its neighbours', () => {
  it('starts from a protocol that is valid', async () => {
    expect((await validateProtocol(bilingual(), { draft: true })).success).toBe(
      true,
    );
  });

  it('refuses a disease name another disease has, and says so in its cell', async () => {
    const { host, onSaved, user } = renderTranslationTable(bilingual());
    const before = host.protocol.getSnapshot().protocol;

    await retype(user, await openDisease(user, 2, 'English'), 'cancer');
    await user.keyboard('{Escape}');

    const refused = await closedCellOnceLeft(diseaseName(2, 'English'));
    await waitFor(() =>
      expect(refused).toHaveAttribute('aria-invalid', 'true'),
    );
    expect(
      within(cellOf(refused)).getByText(
        'Another disease has the same name in English. Give each disease a name participants can tell apart.',
      ),
    ).toBeInTheDocument();

    await save(user);
    expect(host.protocol.getSnapshot().protocol).toBe(before);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('refuses a name that repeats another disease’s only where it is not translated, and shows the cell whatever hid it', async () => {
    const { host, onSaved, user } = renderTranslationTable(bilingual());
    const before = host.protocol.getSnapshot().protocol;

    // The second disease has no Spanish name, so Spanish readers see its
    // English one: "Diabetes", the first disease's Spanish name. No cell the
    // researcher edited breaks a rule; the protocol the save would write does.
    await retype(user, await openDisease(user, 2, 'English'), 'Diabetes');
    await user.keyboard('{Escape}');
    expect(await closedCellOnceLeft(diseaseName(2, 'English'))).toHaveAttribute(
      'aria-invalid',
      'false',
    );

    // The cell at fault is hidden twice over: by a search its row does not
    // match, and by hiding the Spanish column.
    await user.type(
      screen.getByRole('searchbox', { name: 'Search translations' }),
      'Heart',
    );
    await user.click(screen.getByRole('button', { name: /^Languages/ }));
    await user.click(
      await screen.findByRole('menuitemcheckbox', { name: 'Spanish' }),
    );
    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('button', { name: /Disease 1 › Disease label/ }),
    ).toBeNull();

    await save(user);

    expect(host.protocol.getSnapshot().protocol).toBe(before);
    expect(onSaved).not.toHaveBeenCalled();
    const atFault = await editorWithFocus(diseaseName(1, 'Spanish'));
    expect(atFault).toHaveAttribute('aria-invalid', 'true');
    expect(
      within(cellOf(atFault)).getByText(
        'Another disease has the same name in Spanish. Give each disease a name participants can tell apart.',
      ),
    ).toBeInTheDocument();
  });

  it('refuses an option label another option of the attribute has in a language other than the default', async () => {
    const { host, onSaved, user } = renderTranslationTable(bilingual());
    const before = host.protocol.getSnapshot().protocol;

    await openOptionLabel(user, 2, 'Spanish');
    await user.keyboard('{Control>}a{/Control}vivo');
    await user.click(disease(1, 'English'));
    await editorWithFocus(diseaseName(1, 'English'));

    const refused = optionLabel(2, 'Spanish');
    await waitFor(() =>
      expect(
        within(cellOf(refused)).queryByText(/Another option/),
      ).not.toBeNull(),
    );
    expect(
      within(cellOf(refused)).getByText(
        'Another option of this attribute has the same label in Spanish. Give each option a label participants can tell apart.',
      ),
    ).toBeInTheDocument();

    await save(user);
    expect(host.protocol.getSnapshot().protocol).toBe(before);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('writes a save the rules allow once, which one undo takes back', async () => {
    const { host, onSaved, user } = renderTranslationTable(bilingual());
    const before = host.protocol.getSnapshot().protocol;
    let writes = 0;
    let held = before;
    host.protocol.subscribe(() => {
      const current = host.protocol.getSnapshot().protocol;
      if (current !== held) writes += 1;
      held = current;
    });

    await user.type(await openDisease(user, 2, 'Spanish'), 'Cardiopatía');
    await openOptionLabel(user, 3, 'Spanish');
    await user.keyboard('No lo sé');
    await save(user);

    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(writes).toBe(1);
    const stage = host.protocol
      .getSnapshot()
      .protocol.stages.find(({ type }) => type === 'NarrativePedigree');
    expect(
      stage?.type === 'NarrativePedigree' ? stage.diseases[1]?.label : null,
    ).toEqual({ en: 'Heart disease', es: 'Cardiopatía' });

    await act(() => host.history.undo());
    expect(host.protocol.getSnapshot().protocol).toEqual(before);
  });
});

describe('TranslationTable: a disease’s name, a one-line plain string', () => {
  // Typing or pasting one becomes a space, so this is the rule behind that:
  // the name's declaration, which is one line, refuses the text in the cell.
  it('refuses a line break the cell holds, saying so in the cell', async () => {
    const { host, onSaved, form, user } = renderTranslationTable(bilingual());
    const before = host.protocol.getSnapshot().protocol;

    const editor = await openDisease(user, 2, 'Spanish');
    await user.type(editor, 'Cardiopatía');
    const name = cellOf(editor).dataset.fieldPath;
    if (name === undefined) throw new Error('The cell has no field');
    act(() => {
      const state = form().getState();
      state.setFieldValue(name, cellValue('Cardiopatía\ncongénita'));
      state.setFieldBlurred(name);
      void state.validateField(name);
    });

    const refused = editor;
    await waitFor(() =>
      expect(refused).toHaveAttribute('aria-invalid', 'true'),
    );
    expect(
      within(cellOf(refused)).getByText(
        'This string breaks one of the protocol’s rules, so it cannot be saved. Details: This wording cannot contain a line break.',
      ),
    ).toBeInTheDocument();
    await save(user);
    expect(host.protocol.getSnapshot().protocol).toBe(before);
    expect(onSaved).not.toHaveBeenCalled();
  });
});
