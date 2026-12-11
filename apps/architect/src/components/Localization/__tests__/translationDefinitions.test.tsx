import { configureStore } from '@reduxjs/toolkit';
import { act, render, waitFor } from '@testing-library/react';
import { isEqual } from 'es-toolkit';
import { useContext, useEffect } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import FormStoreProvider, {
  FormStoreContext,
} from '@codaco/fresco-ui/form/store/formStoreProvider';
import {
  testId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  createDefaultFinishSessionStage,
  type CurrentProtocol,
  dynamicValueNameFor,
  fieldBlockMarkdown,
  ownerOfTextPath,
} from '@codaco/protocol-validation';
import { formOf } from '@codaco/protocol-validation/testing';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import { getTranslationGroups } from '~/selectors/issues';
import { getProtocol } from '~/selectors/protocol';

import { cellValue, readCellValue, translationFieldName } from '../cellNames';
import { saveTranslations } from '../saveTranslations';
import {
  useDefinitionsInTable,
  useTranslationDraft,
} from '../translationDrafts';

const NAME_FIELD = testId('field-name');
const NAME = testVariableId('name');
const NAME_VALUE = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: NAME,
});
const INITIALS = testId('function/initials');
const INITIALS_NAME = dynamicValueNameFor({ kind: 'function', id: INITIALS });
const INITIALS_USE = { function: 'initials', from: { value: NAME_VALUE } };
const STAGE = ['stages', 0] as const;
const CONTENT = [...STAGE, 'form', 'content'];

/** An Ego Form whose heading shows the initials of the participant's name. */
const protocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {},
  codebook: {
    node: {},
    edge: {},
    ego: {
      variables: {
        [NAME]: { name: 'name', type: 'text', component: 'Text' },
      },
    },
  },
  stages: [
    {
      id: testId('about'),
      type: 'EgoForm',
      label: { en: 'About you' },
      functions: { [INITIALS]: INITIALS_USE },
      form: formOf(
        [
          {
            id: NAME_FIELD,
            variable: NAME,
            prompt: { en: 'What is your name?' },
          },
        ],
        { before: `# About {${INITIALS_NAME}}` },
      ),
    },
    createDefaultFinishSessionStage({
      id: testId('finish'),
      localization: { defaultLocale: 'en', locales: ['en'] },
    }),
  ],
} as unknown as CurrentProtocol;

type Definitions = NonNullable<ReturnType<typeof useDefinitionsInTable>>;

/** The conditions or functions as a cell writes them. */
type Written = Readonly<{
  values: Readonly<Record<string, unknown>>;
  set: (next: Readonly<Record<string, unknown>>) => void;
}>;

const writable = (held: Definitions[keyof Definitions]): Written => {
  const { set } = held;
  if (set === undefined) throw new Error('The cell does not write them.');
  return { values: held.values, set };
};

type Cell = Readonly<{ path: readonly (string | number)[]; locale: string }>;

/** The English cell of the form's text. */
const CONTENT_EN: Cell = { path: CONTENT, locale: 'en' };

/**
 * The conditions and functions of each cell's owner (the stage, or a
 * codebook entity type) as cells of the table see them, through the hook
 * that a text's editor writes them with, over the table's own form: as the
 * English cell of the form's text writes them, and as each of `others` does.
 */
const renderTableDefinitions = (
  seeded: CurrentProtocol = protocol,
  others: readonly Cell[] = [],
) => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });
  store.dispatch(setActiveProtocol(structuredClone(seeded)));
  const cells = [CONTENT_EN, ...others];
  const held: {
    definitions: (Definitions | undefined)[];
    form?: NonNullable<React.ContextType<typeof FormStoreContext>>;
    logic: (ReturnType<typeof useTranslationDraft> | undefined)[];
  } = { definitions: [], logic: [] };
  const rows = getTranslationGroups(store.getState()).flatMap(
    (group) => group.rows,
  );
  const Probe = ({ index }: { index: number }) => {
    const cell = cells[index] ?? CONTENT_EN;
    const row = rows.find(
      ({ path }) => JSON.stringify(path) === JSON.stringify(cell.path),
    );
    if (row === undefined) throw new Error('The cell has no row.');
    const definitions =
      useDefinitionsInTable(ownerOfTextPath(cell.path), cell) ?? undefined;
    const form = useContext(FormStoreContext) ?? undefined;
    // Whether the cell is changed, its logic included, and Escape there.
    const logic = useTranslationDraft({ row, locale: cell.locale });
    useEffect(() => {
      held.definitions[index] = definitions;
      held.form = form;
      held.logic[index] = logic;
    });
    return null;
  };
  render(
    <Provider store={store}>
      <FormStoreProvider>
        {cells.map((cell, index) => (
          <Probe key={JSON.stringify(cell)} index={index} />
        ))}
      </FormStoreProvider>
    </Provider>,
  );
  /** The definitions as the cell at `index` (0, the English cell of the form's text, or one of `others` after it) writes them. */
  const definitions = (index = 0) => {
    const found = held.definitions[index];
    if (found === undefined) throw new Error('Not rendered');
    return {
      conditions: writable(found.conditions),
      functions: writable(found.functions),
    };
  };
  const form = () => {
    if (held.form === undefined) throw new Error('Not rendered');
    return held.form;
  };
  /** The logic that the cell at `index` changed. */
  const logic = (index = 0) => {
    const found = held.logic[index];
    if (found === undefined) throw new Error('Not rendered');
    return found;
  };
  /** Writes `text` into the cell of `path` in `locale`, as a cell does. */
  const type = (
    path: readonly (string | number)[],
    text: string,
    locale = 'en',
  ) => {
    const name = translationFieldName(path, locale);
    const state = form().getState();
    if (!state.fields.has(name)) {
      state.registerField({ name, initialValue: cellValue('') });
    }
    const was = readCellValue(state.getFieldState(name)?.value);
    state.setFieldValue(name, cellValue(text, was.logic));
  };
  const save = () =>
    saveTranslations({
      values: form().getState().getFormValues(),
      formStore: form(),
      getState: () => store.getState(),
      dispatch: store.dispatch,
      getWords: () => ({
        intl: createAppIntl({ locale: 'en' }),
        languageName: (locale: string) => locale,
      }),
    });
  const stage = () => {
    const saved = getProtocol(store.getState())?.stages[0];
    if (saved?.type !== 'EgoForm') throw new Error('The stage is a form.');
    return saved;
  };
  /** What the cell of `path` in `locale` shows, and whether it is unsaved. */
  const cell = (path: readonly (string | number)[], locale = 'en') => {
    const field = form()
      .getState()
      .getFieldState(translationFieldName(path, locale));
    return {
      text: readCellValue(field?.value).text,
      changed: field !== undefined && !isEqual(field.value, field.initialValue),
    };
  };
  return { definitions, form, logic, type, save, stage, cell, store };
};

const PREFERRED_NAME = testId('dynamic/preferred-name');
const PREFERRED_NAME_TEXT = [
  'codebook',
  'ego',
  'dynamicAttributes',
  PREFERRED_NAME,
  'text',
];

/** The form above, and a dynamic attribute of the participant. */
const withDynamicAttribute = {
  ...protocol,
  codebook: {
    ...protocol.codebook,
    ego: {
      ...protocol.codebook.ego,
      dynamicAttributes: {
        [PREFERRED_NAME]: { name: 'Preferred name', text: { en: 'Friend' } },
      },
    },
  },
} as unknown as CurrentProtocol;

const ASKED = testId('condition/asked');
const ASKED_NAME = dynamicValueNameFor({
  kind: 'condition',
  conditionId: ASKED,
});
const ASKED_CONDITION = {
  rules: [
    {
      id: testId('rule/asked'),
      type: 'ego',
      options: { attribute: NAME, operator: 'EXACTLY', value: 'Sam' },
    },
  ],
};
const LETTERS = testId('function/letters');
const LETTERS_NAME = dynamicValueNameFor({ kind: 'function', id: LETTERS });
const LETTERS_USE = {
  function: 'firstLetters',
  from: { value: NAME_VALUE },
  count: { number: 2 },
};

describe('the logic that a cell of the translation table writes', () => {
  it('is saved with the text that uses it: a new function, and the rules of a new logic block', async () => {
    const table = renderTableDefinitions();

    act(() => {
      table.definitions().conditions.set({ [ASKED]: ASKED_CONDITION });
    });
    act(() => {
      table.definitions().functions.set({
        ...table.definitions().functions.values,
        [LETTERS]: LETTERS_USE,
      });
    });
    // The cell's text shows the new function, and its logic block
    // tests the new rules.
    const content = [
      `# About {${INITIALS_NAME}}, {${LETTERS_NAME}}`,
      fieldBlockMarkdown(NAME_FIELD),
      `{${ASKED_NAME}, select, true {Welcome back.} other {}}`,
    ].join('\n\n');
    act(() => table.type(CONTENT, content));
    // Read as the table holds it, before it is saved.
    expect(table.definitions().conditions.values).toEqual({
      [ASKED]: ASKED_CONDITION,
    });
    expect(table.definitions().functions.values).toHaveProperty(
      LETTERS,
      LETTERS_USE,
    );

    const result = await act(() => table.save());

    expect(result).toEqual({ success: true });
    const stage = table.stage();
    expect(stage.form.content.en).toBe(content);
    expect(stage.conditions).toEqual({ [ASKED]: ASKED_CONDITION });
    expect(stage.functions).toEqual({
      [INITIALS]: INITIALS_USE,
      [LETTERS]: LETTERS_USE,
    });
  });

  it('drops a function and the rules that no text uses, and is not refused for them', async () => {
    const table = renderTableDefinitions();

    act(() => {
      table.definitions().conditions.set({ [ASKED]: ASKED_CONDITION });
    });
    act(() => {
      table.definitions().functions.set({
        ...table.definitions().functions.values,
        [LETTERS]: LETTERS_USE,
      });
    });

    const result = await act(() => table.save());

    expect(result).toEqual({ success: true });
    const stage = table.stage();
    expect(stage.conditions).toBeUndefined();
    expect(stage.functions).toEqual({ [INITIALS]: INITIALS_USE });
  });
});

describe('the logic that the cell of a dynamic attribute writes', () => {
  it('belongs to the dynamic attribute’s entity type, and is saved there rather than on the stage', async () => {
    const table = renderTableDefinitions(withDynamicAttribute, [
      { path: PREFERRED_NAME_TEXT, locale: 'en' },
    ]);

    act(() => {
      table.definitions(1).functions.set({ [LETTERS]: LETTERS_USE });
    });
    act(() => table.type(PREFERRED_NAME_TEXT, `{${LETTERS_NAME}}`));
    expect(table.definitions(1).functions.values).toEqual({
      [LETTERS]: LETTERS_USE,
    });
    // The stage's own cell reads only the stage's functions.
    expect(table.definitions(0).functions.values).toEqual({
      [INITIALS]: INITIALS_USE,
    });

    const result = await act(() => table.save());

    expect(result).toEqual({ success: true });
    const { codebook } = getProtocol(table.store.getState()) ?? {};
    expect(codebook?.ego?.functions).toEqual({ [LETTERS]: LETTERS_USE });
    expect(codebook?.ego?.dynamicAttributes?.[PREFERRED_NAME]?.text).toEqual({
      en: `{${LETTERS_NAME}}`,
    });
    expect(table.stage().functions).toEqual({ [INITIALS]: INITIALS_USE });
  });
});

describe('the logic that a cell changed, put back with Escape', () => {
  // The English text has a logic block on whether the participant is Sam.
  const withLogicBlock = (() => {
    const seeded = structuredClone(protocol) as unknown as {
      stages: [
        {
          conditions?: Record<string, unknown>;
          form: { content: Record<string, string> };
        },
      ];
    };
    const [stage] = seeded.stages;
    stage.conditions = { [ASKED]: ASKED_CONDITION };
    stage.form.content.en = [
      stage.form.content.en,
      `{${ASKED_NAME}, select, true {Welcome back.} other {}}`,
    ].join('\n\n');
    return seeded as unknown as CurrentProtocol;
  })();
  const askedAlex = {
    rules: [
      {
        ...ASKED_CONDITION.rules[0],
        options: { attribute: NAME, operator: 'EXACTLY', value: 'Alex' },
      },
    ],
  };

  it('is changed when a rule of its logic block is, though the text is not', async () => {
    const table = renderTableDefinitions(withLogicBlock);
    expect(table.logic().changed).toBe(false);

    act(() => {
      table.definitions().conditions.set({ [ASKED]: askedAlex });
    });

    await waitFor(() => expect(table.logic().changed).toBe(true));
  });

  it('puts back the rules that the cell changed, so that a save leaves them as they were', async () => {
    const table = renderTableDefinitions(withLogicBlock);
    act(() => {
      table.definitions().conditions.set({ [ASKED]: askedAlex });
    });
    await waitFor(() => expect(table.logic().changed).toBe(true));

    act(() => table.logic().revert());

    await waitFor(() => expect(table.logic().changed).toBe(false));
    expect(table.definitions().conditions.values).toEqual({
      [ASKED]: ASKED_CONDITION,
    });
    await act(() => table.save());
    expect(table.stage().conditions).toEqual({ [ASKED]: ASKED_CONDITION });
  });

  describe('when two cells of the stage changed its logic one after the other', () => {
    /** The cell of the stage's name, whose owner is the stage too. */
    const LABEL_EN: Cell = { path: [...STAGE, 'label'], locale: 'en' };
    const FIRST = 0;
    const SECOND = 1;
    const askedJo = {
      rules: [
        {
          ...ASKED_CONDITION.rules[0],
          options: { attribute: NAME, operator: 'EXACTLY', value: 'Jo' },
        },
      ],
    };
    /** The function that the heading shows, as the table holds it. */
    const shownFunction = (table: ReturnType<typeof renderTableDefinitions>) =>
      table.definitions().functions.values[INITIALS];

    /** The first cell changes the rule; the second, the function that the heading shows: it keeps the first two letters of the name in place of its initials. */
    const changeBoth = async () => {
      const table = renderTableDefinitions(withLogicBlock, [LABEL_EN]);
      act(() => {
        table.definitions(FIRST).conditions.set({ [ASKED]: askedAlex });
      });
      act(() => {
        table.definitions(SECOND).functions.set({ [INITIALS]: LETTERS_USE });
      });
      await waitFor(() => expect(table.logic(SECOND).changed).toBe(true));
      expect(table.logic(FIRST).changed).toBe(true);
      expect(shownFunction(table)).toEqual(LETTERS_USE);
      return table;
    };

    /** Both cells change the same rule. */
    const changeSameRule = async () => {
      const table = renderTableDefinitions(withLogicBlock, [LABEL_EN]);
      act(() => {
        table.definitions(FIRST).conditions.set({ [ASKED]: askedAlex });
      });
      act(() => {
        table.definitions(SECOND).conditions.set({ [ASKED]: askedJo });
      });
      await waitFor(() => expect(table.logic(SECOND).changed).toBe(true));
      expect(table.logic(FIRST).changed).toBe(true);
      return table;
    };

    it("puts back with Escape in the first cell only that cell's change", async () => {
      const table = await changeBoth();

      act(() => table.logic(FIRST).revert());

      await waitFor(() => expect(table.logic(FIRST).changed).toBe(false));
      expect(table.logic(SECOND).changed).toBe(true);
      expect(table.definitions().conditions.values).toEqual({
        [ASKED]: ASKED_CONDITION,
      });
      expect(shownFunction(table)).toEqual(LETTERS_USE);
    });

    it("puts back with Escape in the second cell only that cell's change", async () => {
      const table = await changeBoth();

      act(() => table.logic(SECOND).revert());

      await waitFor(() => expect(table.logic(SECOND).changed).toBe(false));
      expect(table.logic(FIRST).changed).toBe(true);
      expect(table.definitions().conditions.values).toEqual({
        [ASKED]: askedAlex,
      });
      expect(shownFunction(table)).toEqual(INITIALS_USE);
    });

    it("keeps the second cell's change to the same rule after Escape in the first, and Escape in the second then puts the rule back as it was", async () => {
      const table = await changeSameRule();

      act(() => table.logic(FIRST).revert());

      await waitFor(() => expect(table.logic(FIRST).changed).toBe(false));
      expect(table.logic(SECOND).changed).toBe(true);
      expect(table.definitions().conditions.values).toEqual({
        [ASKED]: askedJo,
      });

      act(() => table.logic(SECOND).revert());

      await waitFor(() => expect(table.logic(SECOND).changed).toBe(false));
      expect(table.definitions().conditions.values).toEqual({
        [ASKED]: ASKED_CONDITION,
      });
    });

    it("puts the same rule back to the first cell's change with Escape in the second, and as it was with Escape in the first", async () => {
      const table = await changeSameRule();

      act(() => table.logic(SECOND).revert());

      await waitFor(() => expect(table.logic(SECOND).changed).toBe(false));
      expect(table.logic(FIRST).changed).toBe(true);
      expect(table.definitions().conditions.values).toEqual({
        [ASKED]: askedAlex,
      });

      act(() => table.logic(FIRST).revert());

      await waitFor(() => expect(table.logic(FIRST).changed).toBe(false));
      expect(table.definitions().conditions.values).toEqual({
        [ASKED]: ASKED_CONDITION,
      });
      await act(() => table.save());
      expect(table.stage().conditions).toEqual({ [ASKED]: ASKED_CONDITION });
    });
  });
});
