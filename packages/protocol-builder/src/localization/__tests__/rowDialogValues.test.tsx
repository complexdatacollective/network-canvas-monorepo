import { act, screen, waitFor, within } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { alterFormStageEditor } from '../../editors/alter-form/AlterFormStageEditor.ts';
import { defineStageEditor } from '../../editors/defineStageEditor.tsx';
import { dyadCensusStageEditor } from '../../editors/dyad-census/DyadCensusStageEditor.ts';
import { dyadCensusPrompts } from '../../editors/dyad-census/sections/dyadCensusPrompts.tsx';
import {
  type StageEditorFormContextValue,
  useStageEditorForm,
} from '../../form/stageEditorContext.ts';
import {
  caretInQuestion,
  formEditor,
} from '../../sections/form-document/__tests__/formDocumentTesting.ts';
import { subjectPicker } from '../../sections/subject-picker/subjectPicker.tsx';
import { stageFieldsOf } from '../../stageDocument.ts';
import { chooseFromInsertMenu } from '../../testing/insertMenu.ts';
import {
  loadFixtureStage,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';

const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
const CONTACT_FREQ = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'contactFreq',
);
/** The first node of the pair's contactFreq, as text names it. */
const FIRST_CONTACT_FREQ = dynamicValueNameFor({
  kind: 'attribute',
  role: 'dyadSource',
  variableId: CONTACT_FREQ,
});

/** A use of a function, the first node's number, and text that shows it. */
const NUMBER = testId('function/number');
const NUMBER_NAME = dynamicValueNameFor({ kind: 'function', id: NUMBER });

const TODAY = testId('function/today');
const TODAY_NAME = dynamicValueNameFor({ kind: 'function', id: TODAY });

/** The only use of a function that a saved stage declares, as text shows it. */
const todayIn = (stage: Record<string, unknown> | undefined): string => {
  const functions = stage?.functions;
  const uses =
    typeof functions === 'object' && functions !== null
      ? Object.entries(functions)
      : [];
  expect(uses.map(([, use]) => use)).toEqual([{ function: 'today' }]);
  return `{${dynamicValueNameFor({ kind: 'function', id: uses[0]?.[0] ?? '' })}}`;
};
const USES_NUMBER = `Is person {${NUMBER_NAME}} a friend?`;

/** The name of the list that Attribute in the Insert menu opens. */
const ATTRIBUTE_MENU = 'Insert an attribute';

const openCensus = () => {
  const { id, type, fields } = loadFixtureStage('dyad-census-1');
  return renderStageEditor({
    stage: {
      id,
      type,
      fields: {
        ...fields,
        prompts: [
          {
            id: testId('dyad-census-prompt-1'),
            text: { 'en-US': 'Who do you know?' },
            createEdge: KNOWS,
            nodeTypes: [PERSON],
          },
        ],
      },
    },
    registry: dyadCensusStageEditor,
  });
};

type Harness = ReturnType<typeof openCensus>;

/** Opens the only prompt's dialog, and hands back the dialog. */
const openPrompt = async (harness: Harness) => {
  await harness.opened();
  await harness.user.click(screen.getByRole('button', { name: 'Edit prompt' }));
  return within(await screen.findByRole('dialog'));
};

/** Opens the attribute list from the toolbar of the open row's text. */
const openAttributeMenu = async (
  harness: Harness,
  dialog: ReturnType<typeof within>,
) => {
  await chooseFromInsertMenu(
    harness.user,
    /^Attribute/,
    dialog.getByRole('textbox', { name: /^Prompt text/ }),
  );
  return within(await screen.findByRole('dialog', { name: ATTRIBUTE_MENU }));
};

/** Opens the prompt's dialog and inserts today's date into its text. */
const insertTodayInPrompt = async (harness: Harness) => {
  const dialog = await openPrompt(harness);
  const menu = await openAttributeMenu(harness, dialog);
  await harness.user.click(menu.getByRole('option', { name: /Today’s date/ }));
  await waitFor(() =>
    expect(
      dialog.getByRole('textbox', { name: /^Prompt text/ }),
    ).toHaveTextContent('Today’s date'),
  );
  return dialog;
};

const dialogClosed = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

/** The names the text of the stage's prompts uses for its values. */
const promptsText = (prompts: unknown) => JSON.stringify(prompts);

/**
 * What a row's dialog inserts is written into the row's text, and the row
 * reaches the stage only when the dialog saves.
 */
describe('values inserted in a row dialog', () => {
  it('leave the stage as it was when the dialog is cancelled', async () => {
    const harness = openCensus();
    const dialog = await insertTodayInPrompt(harness);
    await harness.user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await harness.user.click(
      await screen.findByRole('button', { name: 'Discard changes' }),
    );
    await dialogClosed();

    // An edit outside the dialog, so the stage has something to save.
    await harness.user.type(
      screen.getByRole('textbox', { name: 'Stage name' }),
      ' again',
    );
    const saved = await harness.submit();
    expect(saved?.stageDocument.prompts).toEqual([
      expect.objectContaining({ text: { 'en-US': 'Who do you know?' } }),
    ]);
    expect(saved?.stageDocument).not.toHaveProperty('conditions');
    expect(saved?.stageDocument).not.toHaveProperty('functions');
  });

  it('are in the row’s text by name when the dialog is saved', async () => {
    const harness = openCensus();
    const dialog = await insertTodayInPrompt(harness);

    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await dialogClosed();

    const saved = await harness.submit();
    // Put in before the text was clicked: at its end.
    expect(saved?.stageDocument.prompts).toEqual([
      expect.objectContaining({
        text: { 'en-US': `Who do you know?${todayIn(saved?.stageDocument)}` },
      }),
    ]);
  });
});

/**
 * The conditions and the uses of functions that a row's text names are kept
 * on the stage, and a row dialog edits them there at once. A dialog that is
 * cancelled puts both back as they were when it opened.
 */
describe('conditions and functions edited in a row dialog', () => {
  const CONDITION = testId('condition/linked');
  const ADDED_CONDITION = testId('condition/added');
  const RULES = { join: 'all', rules: [] };
  const AT_OPEN = {
    conditions: { [CONDITION]: { about: 'dyadSource', rules: RULES } },
  };
  const EDITED = {
    conditions: {
      [CONDITION]: { about: 'dyadTarget', rules: RULES },
      [ADDED_CONDITION]: { about: 'dyadSource', rules: RULES },
    },
    functions: { [NUMBER]: { function: 'nodeNumber', about: 'dyadSource' } },
  };

  /**
   * The census, with a section that hands back the stage form, so that a
   * test can write the stage's conditions and functions as an open row's
   * text does.
   */
  const openCensusWithItsForm = () => {
    const held: { form?: StageEditorFormContextValue } = {};
    function Probe() {
      const form = useStageEditorForm();
      useLayoutEffect(() => {
        held.form = form;
      });
      return null;
    }
    const { id, type, fields } = loadFixtureStage('dyad-census-1');
    const harness = renderStageEditor({
      stage: {
        id,
        type,
        fields: {
          ...fields,
          ...AT_OPEN,
          prompts: [
            {
              id: testId('dyad-census-prompt-1'),
              text: { 'en-US': 'Who do you know?' },
              createEdge: KNOWS,
              nodeTypes: [PERSON],
            },
          ],
        },
      },
      registry: defineStageEditor('DyadCensus', [
        subjectPicker({ entity: 'node', filter: true }),
        dyadCensusPrompts(),
        () => <Probe />,
      ]),
    });
    const form = (): StageEditorFormContextValue => {
      if (held.form === undefined) throw new Error('No stage form mounted');
      return held.form;
    };
    const stageLogic = () => {
      const { conditions, functions } = stageFieldsOf(form().liveDraft());
      return { conditions, functions };
    };
    const editInDialog = () => {
      act(() => {
        const { setFieldValue } = form().storeApi.getState();
        setFieldValue('conditions', EDITED.conditions);
        setFieldValue('functions', EDITED.functions);
      });
    };
    return { harness, stageLogic, editInDialog };
  };

  it('are put back as they were when the dialog is cancelled', async () => {
    const { harness, stageLogic, editInDialog } = openCensusWithItsForm();
    const dialog = await openPrompt(harness);
    editInDialog();
    expect(stageLogic()).toEqual(EDITED);

    await harness.user.click(dialog.getByRole('button', { name: 'Cancel' }));
    const discard = screen.queryByRole('button', { name: 'Discard changes' });
    if (discard !== null) await harness.user.click(discard);
    await dialogClosed();

    // The edited condition goes back, and what the dialog declared goes.
    await waitFor(() =>
      expect(stageLogic()).toEqual({ ...AT_OPEN, functions: undefined }),
    );
  });

  it('are kept when the dialog is saved', async () => {
    const { harness, stageLogic, editInDialog } = openCensusWithItsForm();
    const dialog = await openPrompt(harness);
    editInDialog();

    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await dialogClosed();

    expect(stageLogic()).toEqual(EDITED);
  });
});

describe('a deleted row', () => {
  it('takes with it the use of a function that only it showed', async () => {
    const { id, type, fields } = loadFixtureStage('dyad-census-1');
    const harness = renderStageEditor({
      stage: {
        id,
        type,
        fields: {
          ...fields,
          functions: {
            [NUMBER]: { function: 'nodeNumber', about: 'dyadSource' },
          },
          prompts: [
            {
              id: testId('dated'),
              text: { 'en-US': USES_NUMBER },
              createEdge: KNOWS,
              nodeTypes: [PERSON],
            },
            {
              id: testId('plain'),
              text: { 'en-US': 'Who do you know?' },
              createEdge: KNOWS,
              nodeTypes: [PERSON],
            },
          ],
        },
      },
      registry: dyadCensusStageEditor,
    });
    await harness.opened();

    const [deleteDated] = screen.getAllByRole('button', {
      name: 'Delete prompt',
    });
    if (deleteDated === undefined) throw new Error('No prompt to delete');
    await harness.user.click(deleteDated);
    const confirm = within(await screen.findByRole('dialog'));
    await harness.user.click(confirm.getByRole('button', { name: /Delete/ }));
    await dialogClosed();

    const saved = await harness.submit();
    expect(saved?.stageDocument.prompts).toEqual([
      expect.objectContaining({ id: testId('plain') }),
    ]);
    expect(saved?.stageDocument).not.toHaveProperty('functions');
  });
});

describe('a value with answers inserted in a row dialog', () => {
  it('is written by its name when the value itself is shown', async () => {
    const harness = openCensus();
    const dialog = await openPrompt(harness);
    const menu = await openAttributeMenu(harness, dialog);
    await harness.user.click(
      menu.getByRole('option', { name: /^First node: contactFreq/ }),
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await dialogClosed();

    const saved = await harness.submit();
    const text = promptsText(saved?.stageDocument.prompts);
    expect(text).toContain(`{${FIRST_CONTACT_FREQ}}`);
    expect(text).not.toContain(`{${FIRST_CONTACT_FREQ}, select,`);
  });
});

describe('a yes-or-no value without labels for its answers', () => {
  it('is listed but cannot be shown as itself', async () => {
    const harness = openCensus();
    const dialog = await openPrompt(harness);
    const menu = await openAttributeMenu(harness, dialog);

    const asItself = menu.getByRole('option', { name: /^First node: flagged/ });
    expect(asItself).toHaveAttribute('aria-disabled', 'true');
    await harness.user.click(asItself);
    await waitFor(() =>
      expect(asItself).toHaveTextContent(
        'Add labels for its true and false answers first',
      ),
    );
    expect(
      dialog.getByRole('textbox', { name: /^Prompt text/ }),
    ).not.toHaveTextContent('flagged');
  });
});

describe("a census prompt's preview", () => {
  it('shows the value its text fills in as a pill', async () => {
    const { id, type, fields } = loadFixtureStage('dyad-census-1');
    const harness = renderStageEditor({
      stage: {
        id,
        type,
        fields: {
          ...fields,
          functions: { [TODAY]: { function: 'today' } },
          prompts: [
            {
              id: testId('dated'),
              text: { 'en-US': `Who did you see on {${TODAY_NAME}}?` },
              createEdge: KNOWS,
              nodeTypes: [PERSON],
            },
          ],
        },
      },
      registry: dyadCensusStageEditor,
    });
    await harness.opened();

    await waitFor(() =>
      expect(
        document.querySelector('data[data-attribute-type="function"]'),
      ).toHaveTextContent('Today’s date'),
    );
    expect(screen.queryByText(/\{function_/)).not.toBeInTheDocument();
  });
});

describe("a form's text", () => {
  /** The fixture alter form's fields, as the stage stores them. */
  const fixtureFields = () => {
    const form = loadFixtureStage('alter-form-1').fields.form as {
      fields: readonly { id: string; prompt: Record<string, string> }[];
    };
    return form.fields;
  };

  it('offers every attribute of the node it asks about', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      registry: alterFormStageEditor,
    });
    await harness.opened();
    const editor = await formEditor();
    const [first] = fixtureFields();
    if (first === undefined) throw new Error('The fixture has no field.');
    await caretInQuestion(harness, editor, first.id);
    await chooseFromInsertMenu(harness.user, /^Attribute/);
    const menu = within(
      await screen.findByRole('dialog', { name: ATTRIBUTE_MENU }),
    );

    const offered = menu
      .getAllByRole('option')
      .map((option) => option.textContent ?? '');
    // The name comes from an earlier stage; the form asks for the other two,
    // the first field for relationship_to_ego itself.
    for (const attribute of ['name', 'relationship_to_ego', 'flagged']) {
      expect(offered.some((label) => label.startsWith(attribute))).toBe(true);
    }
  });

  it('shows a value inserted in a field’s question as a pill, and saves it by name', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      registry: alterFormStageEditor,
    });
    await harness.opened();
    const editor = await formEditor();
    const [first] = fixtureFields();
    if (first === undefined) throw new Error('The fixture has no field.');
    await caretInQuestion(harness, editor, first.id);
    await chooseFromInsertMenu(harness.user, /^Attribute/);
    const menu = within(
      await screen.findByRole('dialog', { name: ATTRIBUTE_MENU }),
    );
    await harness.user.click(
      menu.getByRole('option', { name: /Today’s date/ }),
    );

    // The question is drawn as the participant sees it, the value as a pill.
    const question = await waitFor(() => {
      const found = editor
        .querySelector(`[data-field-id="${first.id}"]`)
        ?.querySelector<HTMLElement>('[data-field-label]');
      if (found === null || found === undefined) throw new Error('No question');
      return found;
    });
    await waitFor(() =>
      expect(
        question.querySelector('data[data-attribute-type="function"]'),
      ).toHaveTextContent('Today’s date'),
    );
    expect(question).toHaveTextContent("What is this person's relationship");
    expect(question).not.toHaveTextContent('{function_');

    const saved = await harness.submit();
    const form = saved?.stageDocument.form as
      | { fields: { id: string; prompt: Record<string, string> }[] }
      | undefined;
    expect(
      form?.fields.find((field) => field.id === first.id)?.prompt['en-US'],
    ).toBe(`${todayIn(saved?.stageDocument)}${first.prompt['en-US']}`);
  });
});

describe('a function inserted in a form’s text', () => {
  /** Opens the Attribute menu at the start of the first field's question. */
  const openMenu = async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      registry: alterFormStageEditor,
    });
    await harness.opened();
    const editor = await formEditor();
    const form = loadFixtureStage('alter-form-1').fields.form as {
      fields: readonly { id: string; prompt: Record<string, string> }[];
    };
    const [first] = form.fields;
    if (first === undefined) throw new Error('The fixture has no field.');
    await caretInQuestion(harness, editor, first.id);
    await chooseFromInsertMenu(harness.user, /^Attribute/);
    const menu = within(
      await screen.findByRole('dialog', { name: ATTRIBUTE_MENU }),
    );
    return { harness, first, menu };
  };

  /** The stage's uses of functions and the first field's question, saved. */
  const savedText = async (
    harness: Awaited<ReturnType<typeof openMenu>>['harness'],
    fieldId: string,
  ) => {
    const saved = await harness.submit();
    const document = saved?.stageDocument as
      | {
          functions?: Record<string, unknown>;
          form?: { fields: { id: string; prompt: Record<string, string> }[] };
        }
      | undefined;
    return {
      functions: document?.functions ?? {},
      prompt:
        document?.form?.fields.find((field) => field.id === fieldId)?.prompt[
          'en-US'
        ] ?? '',
    };
  };

  it('puts in a function without parameters at once, and declares it on the stage', async () => {
    const { harness, first, menu } = await openMenu();
    await harness.user.click(menu.getByRole('option', { name: /Node number/ }));

    const { functions, prompt } = await savedText(harness, first.id);
    const ids = Object.keys(functions);
    expect(ids).toHaveLength(1);
    expect(functions[ids[0]!]).toEqual({
      function: 'nodeNumber',
      about: 'node',
    });
    expect(prompt).toBe(
      `{${dynamicValueNameFor({ kind: 'function', id: ids[0]! })}}${first.prompt['en-US']}`,
    );
  });

  it('puts in a function with parameters at once, with the keyboard in its first parameter', async () => {
    const { harness, first, menu } = await openMenu();
    await harness.user.click(
      menu.getByRole('option', { name: /Find attribute/ }),
    );
    const search = await screen.findByRole('textbox', {
      name: /^Text to look for, Find attribute/,
    });
    await waitFor(() => expect(search).toHaveFocus());
    await harness.user.keyboard('name{Enter}');

    const { functions, prompt } = await savedText(harness, first.id);
    const [id] = Object.keys(functions);
    expect(functions).toEqual({
      [id!]: {
        function: 'findAttribute',
        about: 'node',
        search: { text: 'name' },
      },
    });
    expect(prompt).toContain(
      `{${dynamicValueNameFor({ kind: 'function', id: id! })}}`,
    );
  });
});

describe('a value inserted in default-language text that is translated', () => {
  it('saves the stage, leaving the untouched translation as it was', async () => {
    const { id, type, fields } = loadFixtureStage('dyad-census-1');
    const harness = renderStageEditor({
      stage: {
        id,
        type,
        fields: {
          ...fields,
          prompts: [
            {
              id: testId('dyad-census-prompt-1'),
              text: {
                'en-US': 'Who do you know?',
                'fr': 'Qui connaissez-vous ?',
              },
              createEdge: KNOWS,
              nodeTypes: [PERSON],
            },
          ],
        },
      },
      registry: dyadCensusStageEditor,
      localization: { defaultLocale: 'en-US', locales: ['en-US', 'fr'] },
    });
    const dialog = await insertTodayInPrompt(harness);
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await dialogClosed();

    // Values are optional: the French text need not show the date.
    const saved = await harness.submit();
    expect(saved).not.toBeNull();
    expect(screen.queryByText(/must show/)).not.toBeInTheDocument();
    const text = promptsText(saved?.stageDocument.prompts);
    expect(text).toContain(todayIn(saved?.stageDocument));
    expect(text).toContain('Qui connaissez-vous ?');
  });
});
