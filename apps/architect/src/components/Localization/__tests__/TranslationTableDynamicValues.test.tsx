import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  type CurrentProtocol,
  dynamicValueNameFor,
  fieldBlockMarkdown,
  optionCaseKey,
} from '@codaco/protocol-validation';
import { getProtocol } from '~/selectors/protocol';

import { cellValue, readCellValue, translationFieldName } from '../cellNames';
import { dynamicValuesProtocol, FIRST_NAME } from './dynamicValuesProtocol';
import {
  historyButton,
  isMarkedUnsaved,
  openCell,
  type RenderedTable,
  renderTranslationTable,
} from './renderTranslationTable';

const WELCOME = `Welcome back, {${FIRST_NAME}}`;

const protocol = dynamicValuesProtocol({ en: WELCOME });

const renderTable = (initial: CurrentProtocol = protocol) =>
  renderTranslationTable(initial);

const title = (store: RenderedTable['store']): unknown => {
  const stage = getProtocol(store.getState())?.stages[0];
  return stage && 'content' in stage ? stage.content : undefined;
};

const cellName = (language: string) => new RegExp(`Content ${language}$`);

const titleCell = (language: string) =>
  screen.getByRole('button', { name: cellName(language) });

/** Leaves the cell for the stage name's English cell. */
const leaveCell = async (user: RenderedTable['user']) => {
  await openCell(user, /Stage name English$/);
};

describe('TranslationTable: text that shows values', () => {
  it('shows each value as the pill the stage editor draws, until the cell has focus', () => {
    renderTable();

    const cell = titleCell('English').closest('td');
    // The pill names the attribute; the text's own name for it is not shown.
    expect(
      cell?.querySelector('data[data-attribute-type="text"]'),
    ).toHaveTextContent('first_name');
    expect(cell).toHaveTextContent('first_name');
    expect(cell).not.toHaveTextContent(FIRST_NAME);
  });

  it('keeps the values a translation shows when the table is saved', async () => {
    const { store, user } = renderTable();

    await user.click(titleCell('English'));
    const editor = await screen.findByRole('textbox', {
      name: cellName('English'),
    });
    await waitFor(() => expect(editor).toHaveFocus());
    await leaveCell(user);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(title(store)).toEqual({ en: WELCOME });
  });

  it('saves a translation that leaves out a value the original text shows', async () => {
    const { store, user } = renderTable();

    await user.click(titleCell('French'));
    const editor = await screen.findByRole('textbox', {
      name: cellName('French'),
    });
    await waitFor(() => expect(editor).toHaveFocus());
    await user.type(editor, 'Bon retour');
    await leaveCell(user);

    expect(titleCell('French')).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText(/must show/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(title(store)).toEqual({ en: WELCOME, fr: 'Bon retour' }),
    );
  });

  // The stage shows no value anywhere yet: its text still offers them, as
  // its editor on the stage does.
  it('saves a default-language edit that adds a value an untouched translation does not show', async () => {
    const [stage] = protocol.stages;
    const { store, user } = renderTable({
      ...protocol,
      stages: [{ ...stage, content: { en: 'Welcome back', fr: 'Bon retour' } }],
    } as CurrentProtocol);

    await user.click(titleCell('English'));
    const editor = await screen.findByRole('textbox', {
      name: cellName('English'),
    });
    await waitFor(() => expect(editor).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Attribute' }));
    const [option] = await screen.findAllByRole('option', {
      name: /Today’s date/,
    });
    if (option === undefined) throw new Error('No value offered');
    await user.click(option);
    await waitFor(() =>
      expect(editor.querySelector('[data-inline-value="now"]')).not.toBeNull(),
    );
    await leaveCell(user);

    expect(titleCell('French')).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText(/must show/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(title(store)).toMatchObject({ fr: 'Bon retour' }),
    );
    expect(JSON.stringify(title(store))).toContain('{now');
  });

  it('lets a translation insert any value its place can show', async () => {
    const [stage] = protocol.stages;
    const mood = testVariableId('mood');
    const happy = testId('option/happy');
    const moodName = dynamicValueNameFor({
      kind: 'attribute',
      role: 'ego',
      variableId: mood,
    });
    const { user } = renderTable({
      ...protocol,
      codebook: {
        ...protocol.codebook,
        ego: {
          variables: {
            ...protocol.codebook.ego?.variables,
            [mood]: {
              name: 'mood',
              type: 'categorical',
              options: [
                { id: happy, value: 'happy', label: { en: 'Happy' } },
                {
                  id: testId('option/sad'),
                  value: 'sad',
                  label: { en: 'Sad' },
                },
              ],
            },
          },
        },
      },
      stages: [
        {
          ...stage,
          content: { en: `Hello, {${moodName}}` },
        },
      ],
    } as unknown as CurrentProtocol);

    await user.click(titleCell('French'));
    const editor = await screen.findByRole('textbox', {
      name: cellName('French'),
    });
    await waitFor(() => expect(editor).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Attribute' }));
    const offered = (await screen.findAllByRole('option')).map(
      (option) => option.textContent ?? '',
    );
    expect(offered.some((label) => label.includes('mood'))).toBe(true);
    expect(offered.some((label) => label.includes('first_name'))).toBe(true);
  });

  it('puts in a function with its parameters, kept with the cell for the stage', async () => {
    const { user, form } = renderTable();

    await user.click(titleCell('French'));
    const editor = await screen.findByRole('textbox', {
      name: cellName('French'),
    });
    await waitFor(() => expect(editor).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Attribute' }));
    await user.click(await screen.findByRole('option', { name: /^Initials/ }));
    // In the text at once, with the menu of its attribute open.
    const values = await screen.findByRole('listbox', {
      name: 'Choose a value',
    });
    await user.click(
      await within(values).findByRole('option', { name: /first_name/ }),
    );

    const field = translationFieldName(['stages', 0, 'content'], 'fr');
    await waitFor(() =>
      expect(
        Object.values(
          readCellValue(form().getState().getFieldState(field)?.value).logic
            ?.functions ?? {},
        ),
      ).toEqual([
        expect.objectContaining({
          value: { function: 'initials', from: { value: FIRST_NAME } },
        }),
      ]),
    );
    expect(
      readCellValue(form().getState().getFieldState(field)?.value).text,
    ).toMatch(/\{function_/);
  });
});

describe('TranslationTable: a function’s parameters', () => {
  const LETTERS = testId('function/letters');
  const letters = dynamicValueNameFor({ kind: 'function', id: LETTERS });
  const withFunction = (): CurrentProtocol => {
    const [stage] = protocol.stages;
    return {
      ...protocol,
      stages: [
        {
          ...stage,
          content: { en: `Hi {${letters}}`, fr: `Salut {${letters}}` },
          functions: {
            [LETTERS]: {
              function: 'firstLetters',
              from: { value: FIRST_NAME },
              count: { number: 1 },
            },
          },
        },
      ],
    } as CurrentProtocol;
  };

  it('are the same in every language: a change in one language’s cell changes the pill in the others', async () => {
    const { user } = renderTable(withFunction());
    expect(titleCell('English').closest('td')).toHaveTextContent(
      'First letters (first_name, 1)',
    );

    await user.click(titleCell('French'));
    const editor = await screen.findByRole('textbox', {
      name: cellName('French'),
    });
    await waitFor(() => expect(editor).toHaveFocus());
    const count = within(editor).getByRole('textbox', {
      name: /^How many letters, First letters/,
    });
    act(() => count.focus());
    // Said beside the parameter while it has the keyboard, and to a screen
    // reader in the parameter's description.
    await waitFor(() =>
      expect(
        document.querySelector('[data-function-slot-bubble]'),
      ).toHaveTextContent('The parameters are the same in every language.'),
    );
    expect(count).toHaveAccessibleDescription(
      'The parameters are the same in every language.',
    );
    await user.clear(count);
    await user.type(count, '2{Enter}');
    await leaveCell(user);

    await waitFor(() =>
      expect(titleCell('English').closest('td')).toHaveTextContent(
        'First letters (first_name, 2)',
      ),
    );
  });
});

/**
 * The pill of a value its place cannot offer says what the value was, and
 * shows the name that the text uses for it only when that name refers to no
 * kind of value at all.
 */
describe.each([
  ['a name that refers to no kind of value', 'ghost', 'ghost'],
  [
    'an attribute the codebook does not have',
    dynamicValueNameFor({
      kind: 'attribute',
      role: 'ego',
      variableId: testVariableId('deleted'),
    }),
    'Deleted attribute',
  ],
])('TranslationTable: text naming %s', (_, ghost, shown) => {
  const ghostTitle = {
    en: `{${ghost}} welcome`,
    fr: `{${ghost}} bienvenue`,
  };

  it('keeps the value as a pill when reading', () => {
    renderTable(dynamicValuesProtocol(ghostTitle));

    const cell = titleCell('English').closest('td');
    expect(
      cell?.querySelector('data[data-attribute-missing]'),
    ).toHaveTextContent(shown);
    expect(cell).toHaveTextContent(`${shown} welcome`);
  });

  it('keeps the value as a pill when editing', async () => {
    const { user } = renderTable(dynamicValuesProtocol(ghostTitle));

    await user.click(titleCell('English'));
    const editor = await screen.findByRole('textbox', {
      name: cellName('English'),
    });
    await waitFor(() =>
      expect(
        editor.querySelector(`[data-inline-value="${ghost}"]`),
      ).toHaveTextContent(shown),
    );
    expect(editor).toHaveTextContent(/welcome$/);
  });

  it('refuses the text at its cell once the cell is left', async () => {
    const { user } = renderTable(dynamicValuesProtocol(ghostTitle));

    await user.click(titleCell('English'));
    const editor = await screen.findByRole('textbox', {
      name: cellName('English'),
    });
    await waitFor(() => expect(editor).toHaveFocus());
    await user.type(editor, ' there');
    await leaveCell(user);

    await waitFor(() =>
      expect(titleCell('English')).toHaveAttribute('aria-invalid', 'true'),
    );
  });
});

const PLACE_NAME_ID = testVariableId('placeName');
const PLACE_NAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: PLACE_NAME_ID,
});
const GREETING = testId('dynamic/greeting');
const GREETING_VALUE = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: GREETING,
});

/**
 * A node type whose custom Label shows one of its attributes and one of its
 * own dynamic attributes, in English only.
 */
const protocolWithCustomLabel = (() => {
  const base = dynamicValuesProtocol({ en: WELCOME });
  return {
    ...base,
    codebook: {
      ...base.codebook,
      node: {
        place: {
          name: 'Place',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: { [PLACE_NAME_ID]: { name: 'place_name', type: 'text' } },
          label: { en: `{${PLACE_NAME}} {${GREETING_VALUE}}` },
          dynamicAttributes: {
            [GREETING]: {
              name: 'Greeting',
              text: { en: `Hi {${PLACE_NAME}}` },
            },
          },
        },
      },
    },
  } as unknown as CurrentProtocol;
})();

describe('TranslationTable: the text of a codebook definition', () => {
  const labelCell = (language: string) =>
    screen.getByRole('button', { name: new RegExp(`Label ${language}$`) });

  it('names the dynamic attributes of its own node type by their names', () => {
    renderTable(protocolWithCustomLabel);

    const cell = labelCell('English').closest('td');
    expect(cell).toHaveTextContent('place_name');
    expect(cell).toHaveTextContent('Greeting');
    expect(cell).not.toHaveTextContent('Deleted dynamic attribute');
  });

  it('offers the attributes of its own node type to put in a translation', async () => {
    const { user } = renderTable(protocolWithCustomLabel);

    const name = /Label French$/;
    await user.click(screen.getByRole('button', { name }));
    const editor = await screen.findByRole('textbox', { name });
    await waitFor(() => expect(editor).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Attribute' }));
    const menu = await screen.findByRole('dialog', {
      name: 'Insert an attribute',
    });
    expect(
      await within(menu).findByRole('option', { name: /^place_name/ }),
    ).toBeInTheDocument();
    // The node type's dynamic attributes are not offered as though the text
    // declared them beside it, as a stage's text does.
    expect(menu.querySelector('[data-attribute-id^="dynamic_"]')).toBeNull();
  });
});

/**
 * Presses `pill`, as a pointer does: the editor reads what is under the
 * pointer, which jsdom cannot place.
 */
const clickPill = async (user: RenderedTable['user'], pill: HTMLElement) => {
  const original = document.elementFromPoint.bind(document);
  const target = pill.querySelector('data') ?? pill;
  document.elementFromPoint = () => target;
  try {
    await user.click(target);
  } finally {
    document.elementFromPoint = original;
  }
};

describe("TranslationTable: a dynamic attribute's wording changed in its popover", () => {
  const greetingCell = () =>
    screen.getByRole('button', { name: /Greeting English$/ });
  const greetingIn = (store: RenderedTable['store']) => {
    const place = getProtocol(store.getState())?.codebook.node?.place;
    return place?.dynamicAttributes?.[GREETING]?.text;
  };

  /**
   * In the English cell of the Label, which shows the dynamic attribute,
   * opens the attribute's popover and puts "Oh " before its wording. Returns
   * the editor of the Label's cell, which is still being edited.
   */
  const changeGreeting = async (user: RenderedTable['user']) => {
    const name = /Label English$/;
    await user.click(screen.getByRole('button', { name }));
    const editor = await screen.findByRole('textbox', { name });
    await waitFor(() => expect(editor).toHaveFocus());
    const pill = await waitFor(() => {
      const found = editor.querySelector<HTMLElement>(
        `[data-inline-value="${GREETING_VALUE}"]`,
      );
      if (found === null) throw new Error('The text shows no pill.');
      return found;
    });
    await clickPill(user, pill);
    const popover = await screen.findByRole('dialog', { name: 'Greeting' });
    const wording = await within(popover).findByRole('textbox', {
      name: 'Greeting',
    });
    await user.click(wording);
    // At the start of the wording: the end of it is inside the attribute's
    // pill, which typing does not reach.
    const start = document
      .createTreeWalker(wording, NodeFilter.SHOW_TEXT)
      .nextNode();
    if (start === null) throw new Error('The wording has no text.');
    document.getSelection()?.collapse(start, 0);
    await user.keyboard('Oh ');
    await waitFor(() =>
      expect(greetingCell()).toHaveAccessibleDescription(/^Oh Hi/),
    );
    return editor;
  };

  it('keeps the change when Escape closes the popover and then leaves the cell', async () => {
    const { store, user } = renderTable(protocolWithCustomLabel);
    const label = await changeGreeting(user);

    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Greeting' }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(label).toHaveFocus());
    // The change is not one of the Label's own, so its Undo has nothing to
    // take back.
    expect(historyButton(label, 'Undo')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.keyboard('{Escape}');
    // The change is the wording's own row's, kept there, unsaved.
    expect(greetingCell()).toHaveAccessibleDescription(/^Oh Hi/);
    await waitFor(() =>
      expect(screen.queryByRole('toolbar')).not.toBeInTheDocument(),
    );
    expect(greetingCell()).toHaveAccessibleDescription(/^Oh Hi/);
    expect(isMarkedUnsaved(greetingCell())).toBe(true);
    expect(
      isMarkedUnsaved(screen.getByRole('button', { name: /Label English$/ })),
    ).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(greetingIn(store)).toEqual({ en: `Oh Hi {${PLACE_NAME}}` }),
    );
  });

  it("is put back by Undo in the toolbar of the wording's own row", async () => {
    const { store, user } = renderTable(protocolWithCustomLabel);
    await changeGreeting(user);
    await user.keyboard('{Escape}');
    await leaveCell(user);

    const greeting = await openCell(user, /Greeting English$/);
    expect(greeting).toHaveTextContent(/^Oh Hi/);
    await user.click(historyButton(greeting, 'Undo'));

    expect(greeting).not.toHaveTextContent('Oh');
    expect(isMarkedUnsaved(greeting)).toBe(false);
    await leaveCell(user);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled(),
    );
    expect(greetingIn(store)).toEqual({ en: `Hi {${PLACE_NAME}}` });
  });
});

const MOOD = testVariableId('mood');
const NICKNAME = testId('dynamic/nickname');
const TIME_KNOWN = testId('dynamic/time-known');
const PREFERRED_NAME = testId('dynamic/preferred-name');

/** A categorical attribute whose one option has wording to translate. */
const moodVariable = {
  name: 'mood',
  type: 'categorical',
  options: [
    { id: testId('option/happy'), value: 'happy', label: { en: 'Happy' } },
  ],
};

/**
 * A Person node type with a custom Label, a dynamic attribute and an
 * attribute whose option has wording; a Place node type that uses the default
 * Label; a Knows edge type and the participant, each with a dynamic attribute.
 * Each codebook entry is written with its attributes before its Label.
 */
const protocolWithDynamicAttributes = (() => {
  const base = dynamicValuesProtocol({ en: WELCOME });
  return {
    ...base,
    codebook: {
      node: {
        person: {
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: { [MOOD]: moodVariable },
          dynamicAttributes: {
            [NICKNAME]: { name: 'Nickname', text: { en: 'Pal' } },
          },
          label: { en: 'Someone' },
        },
        place: {
          name: 'Place',
          color: 'node-color-seq-2',
          shape: { default: 'circle' },
          variables: { [MOOD]: moodVariable },
          label: 'default',
        },
      },
      edge: {
        knows: {
          name: 'Knows',
          dynamicAttributes: {
            [TIME_KNOWN]: { name: 'Time known', text: { en: 'A while' } },
          },
        },
      },
      ego: {
        variables: base.codebook.ego?.variables,
        dynamicAttributes: {
          [PREFERRED_NAME]: { name: 'Preferred name', text: { en: 'Friend' } },
        },
      },
    },
  } as unknown as CurrentProtocol;
})();

/** Each group of rows: its heading, then the name of each of its rows. */
const tableGroups = () =>
  Array.from(document.querySelectorAll('tbody')).flatMap((body) => {
    const heading = body.querySelector('th[scope="rowgroup"]');
    if (!heading) return [];
    return [
      [
        heading.textContent,
        ...Array.from(
          body.querySelectorAll('th[scope="row"]'),
          (row) => row.firstElementChild?.textContent,
        ),
      ],
    ];
  });

describe('TranslationTable: the rows of the Label and dynamic attributes', () => {
  it('groups them under their node type, edge type or the participant, the Label first', () => {
    renderTable(protocolWithDynamicAttributes);

    expect(
      tableGroups().filter(([heading]) => heading?.startsWith('Codebook')),
    ).toEqual([
      [
        'Codebook · Person · node type',
        'Label',
        'Dynamic attribute › Nickname',
        'mood › Option 1 label',
      ],
      ['Codebook · Place · node type', 'mood › Option 1 label'],
      ['Codebook · Knows · edge type', 'Dynamic attribute › Time known'],
      ['Codebook · Participant', 'Dynamic attribute › Preferred name'],
    ]);
  });

  it('links each heading to its entry in the codebook', () => {
    renderTable(protocolWithDynamicAttributes);

    for (const name of ['Person', 'Knows', 'Participant']) {
      expect(screen.getByRole('link', { name })).toHaveAttribute(
        'href',
        expect.stringContaining('codebook'),
      );
    }
  });

  // The default Label is Network Canvas's wording, which the type does not
  // store: it is translated in one row for every type, among the messages.
  it('lists the default Label once, among the messages, and not under a node type that uses it', () => {
    renderTable(protocolWithDynamicAttributes);

    const rows = tableGroups().flatMap(([, ...names]) => names);
    expect(rows.filter((row) => row === 'Label')).toHaveLength(1);
    expect(
      rows.filter((row) => row === 'Messages › Default node label'),
    ).toHaveLength(1);
  });

  it('finds the rows of the codebook by searching for it', async () => {
    const { user } = renderTable(protocolWithDynamicAttributes);

    await user.type(screen.getByRole('searchbox'), 'node type');

    await waitFor(() =>
      expect(tableGroups().map(([heading]) => heading)).toEqual([
        'Codebook · Person · node type',
        'Codebook · Place · node type',
      ]),
    );
  });
});

const SAM = testId('condition/sam');
const ALEX = testId('condition/alex');
const KIM = testId('condition/kim');
const isNamed = (conditionId: string) =>
  dynamicValueNameFor({ kind: 'condition', conditionId });

/** If… else if… otherwise: one version for each of `cases`, then `otherwise`. */
const ifChain = (
  cases: readonly (readonly [string, string])[],
  otherwise: string,
): string =>
  cases.reduceRight(
    (rest, [conditionId, text]) =>
      `{${isNamed(conditionId)}, select, true {${text}} other {${rest}}}`,
    otherwise,
  );

/** That the participant's name is exactly `value`. */
const nameIs = (value: string) => ({
  rules: [
    {
      id: testId(`rule/${value}`),
      type: 'ego',
      options: {
        attribute: testVariableId('firstName'),
        operator: 'EXACTLY',
        value,
      },
    },
  ],
});

/** The French question for the town, with a version of its own for Kim. */
const TOWN_FR = ifChain(
  [
    [SAM, 'Ta ville, Sam ?'],
    [KIM, 'Ta ville, Kim ?'],
  ],
  'Votre ville ?',
);

const CITY = testVariableId('city');
const TOWN = testVariableId('town');

/**
 * An Ego Form in English and French whose three questions are each one line
 * of inline logic: the first is not translated yet, the second's French
 * lacks the version that the English gained for Alex, and the third's French
 * has a version of its own, for Kim, that its grammar needs.
 */
const inlineLogicProtocol = (() => {
  const base = dynamicValuesProtocol({ en: WELCOME });
  const fields = [
    {
      id: testId('field/first-name'),
      variable: testVariableId('firstName'),
      prompt: {
        en: ifChain(
          [
            [SAM, 'Is your name still Sam?'],
            [ALEX, 'Is your name still Alex?'],
          ],
          'What is your name?',
        ),
      },
    },
    {
      id: testId('field/city'),
      variable: CITY,
      prompt: {
        en: ifChain(
          [
            [SAM, 'Where do you live, Sam?'],
            [ALEX, 'Where do you live, Alex?'],
          ],
          'Where do you live?',
        ),
        fr: ifChain([[SAM, 'Où habites-tu, Sam ?']], 'Où habitez-vous ?'),
      },
    },
    {
      id: testId('field/town'),
      variable: TOWN,
      prompt: {
        en: ifChain([[SAM, 'Your town, Sam?']], 'Your town?'),
        fr: TOWN_FR,
      },
    },
  ];
  const content = fields.map(({ id }) => fieldBlockMarkdown(id)).join('\n\n');
  return {
    ...base,
    codebook: {
      ...base.codebook,
      ego: {
        variables: {
          ...base.codebook.ego?.variables,
          [CITY]: { name: 'city', type: 'text', component: 'Text' },
          [TOWN]: { name: 'town', type: 'text', component: 'Text' },
        },
      },
    },
    stages: [
      {
        id: testId('stage/about'),
        type: 'EgoForm',
        label: { en: 'About you', fr: 'À propos de vous' },
        conditions: {
          [SAM]: nameIs('Sam'),
          [ALEX]: nameIs('Alex'),
          [KIM]: nameIs('Kim'),
        },
        form: { content: { en: content, fr: content }, fields },
      },
    ],
  } as unknown as CurrentProtocol;
})();

/** The cell of the question at `field` (counted from 0) in `language`. */
const questionCell = (field: number, language: string): HTMLElement => {
  const cell = screen.getAllByRole('button', {
    name: new RegExp(`› Question ${language}$`),
  })[field];
  if (cell === undefined)
    throw new Error(`No question ${field} in ${language}.`);
  return cell;
};

/** The text that the cell at `opener` shows, written out by version. */
const versionsIn = (opener: HTMLElement) =>
  Array.from(
    opener.closest('td')?.querySelectorAll('[data-branch-summary]') ?? [],
    (branch) => branch.textContent,
  );

/** The row of the cell at `opener`. */
const rowOfCell = (opener: HTMLElement) => {
  const row = opener.closest('tr');
  if (row === null) throw new Error('The cell is not in a row.');
  return row;
};

const questionOf = (store: RenderedTable['store'], field: number): unknown => {
  const stage = getProtocol(store.getState())?.stages[0];
  return stage?.type === 'EgoForm'
    ? stage.form.fields[field]?.prompt
    : undefined;
};

/** An Ego Form whose one question is inline logic on each answer to mood. */
const answersLogicProtocol = (() => {
  const base = dynamicValuesProtocol({ en: WELCOME });
  const mood = dynamicValueNameFor({
    kind: 'attribute',
    role: 'ego',
    variableId: MOOD,
  });
  const field = {
    id: testId('field/mood'),
    variable: testVariableId('firstName'),
    prompt: {
      en: `{${mood}, select, missing {How are you?} ${optionCaseKey(testId('option/happy'))} {Glad to hear it?} other {How are you?}}`,
    },
  };
  const content = fieldBlockMarkdown(field.id);
  return {
    ...base,
    codebook: {
      ...base.codebook,
      ego: {
        variables: {
          ...base.codebook.ego?.variables,
          [MOOD]: { ...moodVariable, component: 'RadioGroup' },
        },
      },
    },
    stages: [
      {
        id: testId('stage/mood'),
        type: 'EgoForm',
        label: { en: 'Mood' },
        form: { content: { en: content }, fields: [field] },
      },
    ],
  } as unknown as CurrentProtocol;
})();

describe('TranslationTable: inline logic', () => {
  it('writes out a line that is inline logic, each version under the rule that chooses it', () => {
    renderTable(inlineLogicProtocol);

    expect(versionsIn(questionCell(0, 'English'))).toEqual([
      expect.stringMatching(/^If: .*Sam.*Is your name still Sam\?$/),
      expect.stringMatching(/^Else if: .*Alex.*Is your name still Alex\?$/),
      'OtherwiseWhat is your name?',
    ]);
  });

  it('calls a line that is inline logic by the name that its editor gives it', () => {
    renderTable(answersLogicProtocol);

    // The question is the only text with logic, written out by version.
    const block = document.querySelector('[data-logic-summary="answers"]');
    expect(block?.firstElementChild).toHaveTextContent(
      /^Different wording for each answer/,
    );
  });

  it('starts a translation from the logic of the English text, each version empty', () => {
    renderTable(inlineLogicProtocol);

    const french = questionCell(0, 'French');
    const td = french.closest('td');
    // The same rules and versions, with none of the English words: each
    // version that has words in English waits for its translation.
    expect(td?.querySelector('[data-starting-translation]')).not.toBeNull();
    expect(versionsIn(french)).toEqual([
      expect.stringMatching(/^If: .*Sam.*Not translated yet\.$/),
      expect.stringMatching(/^Else if: .*Alex.*Not translated yet\.$/),
      'OtherwiseNot translated yet.',
    ]);
    expect(td).not.toHaveTextContent('Is your name still');
    // No tag names a language: none of the English wording is drawn. A
    // screen reader still hears what participants see.
    expect(
      within(td as HTMLElement).queryByText('Shown in English'),
    ).toBeNull();
    expect(td).toHaveTextContent('Participants see it in English');
    expect(
      within(rowOfCell(french)).getByText('Needs translation'),
    ).toBeInTheDocument();
  });

  it('translates a version of the English text’s logic in a translation that had none', async () => {
    const { store, user } = renderTable(inlineLogicProtocol);

    await user.click(questionCell(0, 'French'));
    const editor = await screen.findByRole('textbox', {
      name: /› Question French$/,
    });
    await waitFor(() => expect(editor).toHaveFocus());
    const logic = editor.querySelector<HTMLElement>(
      '[data-versions-mode="settings"] [data-versions-pill]',
    );
    if (logic === null) throw new Error('The editor shows no inline logic.');

    // Its settings show the English text's versions, each empty and waiting
    // for its translation.
    await user.click(logic);
    const settings = await screen.findByRole('dialog', { name: 'Logic' });
    const shows = within(settings).getAllByRole('textbox', { name: /^Show: / });
    expect(shows.map((show) => show.getAttribute('aria-label'))).toEqual([
      'Show: If',
      'Show: Else if',
      'Show: Otherwise',
    ]);
    for (const show of shows) expect(show).toHaveTextContent(/^$/);

    const [first] = shows;
    if (first === undefined) throw new Error('No version to translate.');
    await user.click(first);
    await user.keyboard('Ton nom est-il toujours Sam ?');
    await user.keyboard('{Escape}');
    await leaveCell(user);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(questionOf(store, 0)).toMatchObject({
        fr: ifChain(
          [
            [SAM, 'Ton nom est-il toujours Sam ?'],
            [ALEX, ''],
          ],
          '',
        ),
      }),
    );
    // The versions left empty still need translating.
    expect(
      within(rowOfCell(questionCell(0, 'French'))).getByText(
        'Needs translation',
      ),
    ).toBeInTheDocument();
  });

  it('saves nothing for a translation whose versions are all left empty', async () => {
    const { store, user, form, onSaved } = renderTable(inlineLogicProtocol);

    await user.click(questionCell(0, 'French'));
    const editor = await screen.findByRole('textbox', {
      name: /› Question French$/,
    });
    await waitFor(() => expect(editor).toHaveFocus());
    const logic = editor.querySelector<HTMLElement>(
      '[data-versions-mode="settings"] [data-versions-pill]',
    );
    if (logic === null) throw new Error('The editor shows no inline logic.');
    await user.click(logic);
    const settings = await screen.findByRole('dialog', { name: 'Logic' });
    const [first] = within(settings).getAllByRole('textbox', {
      name: /^Show: /,
    });
    if (first === undefined) throw new Error('No version to translate.');
    await user.click(first);
    await user.keyboard('X');
    // The word taken out again, as the editor writes it: the English text's
    // logic, with no words.
    const prompt = questionOf(store, 0);
    const field = translationFieldName(
      ['stages', 0, 'form', 'fields', 0, 'prompt'],
      'fr',
    );
    await waitFor(() =>
      expect(form().getState().getFieldState(field)).toBeDefined(),
    );
    act(() =>
      form()
        .getState()
        .setFieldValue(
          field,
          cellValue(
            ifChain(
              [
                [SAM, ''],
                [ALEX, ''],
              ],
              '',
            ),
          ),
        ),
    );
    await user.keyboard('{Escape}');
    await leaveCell(user);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled(),
    );
    // No translation, rather than one that the protocol refuses as blank.
    expect(questionCell(0, 'French')).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(onSaved).toHaveBeenCalled();
    expect(questionOf(store, 0)).toEqual(prompt);
    expect(questionOf(store, 0)).not.toHaveProperty('fr');
  });

  describe('after Undo in the toolbar, once the cell is opened again', () => {
    /**
     * Opens the French cell of the question at `field`, types `words` in the
     * logic's version at `version`, and leaves the cell.
     */
    const translateVersion = async (
      user: RenderedTable['user'],
      field: number,
      version: number,
      words: string,
    ) => {
      await user.click(questionCell(field, 'French'));
      const editor = await screen.findByRole('textbox', {
        name: /› Question French$/,
      });
      await waitFor(() => expect(editor).toHaveFocus());
      const logic = editor.querySelector<HTMLElement>(
        '[data-versions-mode="settings"] [data-versions-pill]',
      );
      if (logic === null) throw new Error('The editor shows no inline logic.');
      await user.click(logic);
      const settings = await screen.findByRole('dialog', { name: 'Logic' });
      const show = within(settings).getAllByRole('textbox', {
        name: /^Show: /,
      })[version];
      if (show === undefined) throw new Error('No such version.');
      await user.click(show);
      await user.keyboard(words);
      await user.keyboard('{Escape}');
      await leaveCell(user);
    };

    /** Opens the French cell of the question at `field` and undoes once. */
    const undoInReopened = async (
      user: RenderedTable['user'],
      field: number,
    ) => {
      await user.click(questionCell(field, 'French'));
      const editor = await screen.findByRole('textbox', {
        name: /› Question French$/,
      });
      await waitFor(() => expect(editor).toHaveFocus());
      await user.click(historyButton(editor, 'Undo'));
      return editor;
    };

    const frenchField = (field: number) =>
      translationFieldName(
        ['stages', 0, 'form', 'fields', field, 'prompt'],
        'fr',
      );

    it('has no translation again where it had none, rather than the English logic with every version empty', async () => {
      const { user, form } = renderTable(inlineLogicProtocol);
      await translateVersion(user, 0, 0, 'Ton nom ?');

      const editor = await undoInReopened(user, 0);

      const held = form().getState().getFieldState(frenchField(0));
      expect(held?.value).toEqual(held?.initialValue);
      expect(isMarkedUnsaved(editor)).toBe(false);
    });

    it('lacks again the version that the English gained, rather than having it empty', async () => {
      const { user, form } = renderTable(inlineLogicProtocol);
      // The version for Alex, which the French lacks.
      await translateVersion(user, 1, 1, 'Où habites-tu, Alex ?');

      const editor = await undoInReopened(user, 1);

      const held = form().getState().getFieldState(frenchField(1));
      expect(held?.value).toEqual(held?.initialValue);
      expect(isMarkedUnsaved(editor)).toBe(false);
    });
  });

  it('shows a version that the English gained empty in the translation, which needs translating', () => {
    renderTable(inlineLogicProtocol);

    const french = questionCell(1, 'French');
    expect(versionsIn(french)).toEqual([
      expect.stringMatching(/^If: .*Sam.*Où habites-tu, Sam \?$/),
      // Gained by the English after the French was written.
      expect.stringMatching(/^Else if: .*Alex.*$/),
      'OtherwiseOù habitez-vous ?',
    ]);
    expect(versionsIn(french)[1]).not.toMatch(/Où|Where/);
    expect(
      within(rowOfCell(french)).getByText('Needs translation'),
    ).toBeInTheDocument();
    expect(french).toHaveAccessibleDescription(
      /Some versions are not translated yet\./,
    );
  });

  it('keeps a version that only the translation has, and needs nothing more of it', async () => {
    const { store, user } = renderTable(inlineLogicProtocol);

    const french = questionCell(2, 'French');
    expect(versionsIn(french)).toEqual([
      expect.stringMatching(/^If: .*Sam.*Ta ville, Sam \?$/),
      expect.stringMatching(/^Else if: .*Kim.*Ta ville, Kim \?$/),
      'OtherwiseVotre ville ?',
    ]);
    expect(
      within(rowOfCell(french)).queryByText('Needs translation'),
    ).toBeNull();

    // Opened and left, it is saved as it is.
    await user.click(french);
    await leaveCell(user);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(questionOf(store, 2)).toMatchObject({ fr: TOWN_FR }),
    );
  });

  it('keeps the condition that a cell’s new inline logic creates with the cell, for the stage', async () => {
    const { user, form } = renderTable(inlineLogicProtocol);

    await user.click(questionCell(2, 'English'));
    const editor = await screen.findByRole('textbox', {
      name: /› Question English$/,
    });
    await waitFor(() => expect(editor).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Logic' }));

    const field = translationFieldName(
      ['stages', 0, 'form', 'fields', 2, 'prompt'],
      'en',
    );
    await waitFor(() =>
      expect(
        Object.keys(
          readCellValue(form().getState().getFieldState(field)?.value).logic
            ?.conditions ?? {},
        ),
      ).toHaveLength(1),
    );
    const [created] = Object.keys(
      readCellValue(form().getState().getFieldState(field)?.value).logic
        ?.conditions ?? {},
    );
    expect([SAM, ALEX, KIM]).not.toContain(created);
  });

  it('lists a text whose translation has versions to translate among those missing that language', async () => {
    const { user } = renderTable(inlineLogicProtocol);

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Translations to show' }),
      'Missing French',
    );
    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: /› Question French$/ }),
      ).toHaveLength(2),
    );
  });
});
