import { act, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { withMod } from '@codaco/fresco-ui/testing/modKey';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { LabelDialog } from '../../../codebook/LabelDialog.tsx';
import { mountedAs } from '../../../editors/__tests__/formEditorHarness.tsx';
import { finishSessionStageEditor } from '../../../editors/finish-session/FinishSessionStageEditor.ts';
import PageContentSection from '../../../sections/page-content/PageContentSection.tsx';
import {
  conditionalTextSettingsAreOpen,
  findConditionalTextSettings,
} from '../../../testing/conditionalText.ts';
import {
  fixtureProtocolSections,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type StageEditorHarness,
} from '../../../testing/renderStageEditor.tsx';
import {
  CodebookDefinitionSlotContext,
  type ValueEditorProps,
} from '../codebookDefinitionSlot.ts';
import {
  DynamicTextEnvironmentContext,
  useDynamicTextEnvironment,
} from '../editorEnvironment.ts';

const NAMED = testId('condition/named');
const NAMED_VALUE = dynamicValueNameFor({
  kind: 'condition',
  conditionId: NAMED,
});
// An ego attribute that the fixture protocol has, so the rules are ones that
// the protocol accepts.
const NAME = fixtureVariableId('ego', 'ego_name');

const rule = (key: string, operator: string) => ({
  id: testId(`rule/${key}`),
  type: 'ego',
  options: { attribute: NAME, operator },
});
const HAS_NAME = rule('has-name', 'EXISTS');
const HAS_NO_NAME = rule('has-no-name', 'NOT_EXISTS');

/** Whether the participant has a name, or has none: two rules. */
const CONDITION = { join: 'OR', rules: [HAS_NAME, HAS_NO_NAME] };

/**
 * A page whose text shows one greeting or another by the condition, as
 * conditional text in a line of text.
 */
const openPage = (
  content = `Hello {${NAMED_VALUE}, select, true {friend} other {stranger}} there`,
  sections: ReactNode = <PageContentSection />,
) =>
  renderStageEditor({
    stage: {
      type: 'Information',
      fields: {
        label: 'Welcome',
        content: { 'en-US': content },
        conditions: { [NAMED]: CONDITION },
      },
    },
    sections,
  });

// A dynamic attribute of the participant, whose pill the page shows.
const NICKNAME = testId('dynamic/nickname');
const NICKNAME_VALUE = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'ego',
  id: NICKNAME,
});

// A condition of the Person node type's own, which its Label tests.
const PERSON = fixtureTypeId('node', 'person');
const LABELED = testId('condition/labeled');
const LABELED_VALUE = dynamicValueNameFor({
  kind: 'condition',
  conditionId: LABELED,
});
const personRule = (key: string, operator: string) => ({
  id: testId(`rule/${key}`),
  type: 'node',
  options: {
    type: PERSON,
    attribute: fixtureVariableId(
      { entity: 'node', typeName: 'person' },
      'name',
    ),
    operator,
  },
});
const PERSON_HAS_NAME = personRule('person-has-name', 'EXISTS');
const PERSON_HAS_NO_NAME = personRule('person-has-no-name', 'NOT_EXISTS');

/**
 * What a pill of the page opens: the dialog of the Person node type's Label.
 * No text of the page itself is about a node, so the pill stands in for one of
 * a Label.
 */
function PersonLabelDialog(props: ValueEditorProps) {
  const environment = useDynamicTextEnvironment();
  return (
    <DynamicTextEnvironmentContext
      value={{
        ...environment,
        entities: [{ role: 'node', entity: 'node', type: PERSON }],
      }}
    >
      <LabelDialog
        {...props}
        valueName={dynamicValueNameFor({ kind: 'label', role: 'node' })}
      />
    </DynamicTextEnvironmentContext>
  );
}

/**
 * The page, with a pill after the greeting that opens the Label of the Person
 * node type: one word or another by a condition of the node type's own.
 */
const openPageWithLabel = () => {
  const harness = openPage(
    `Hello {${NAMED_VALUE}, select, true {friend} other {stranger}}, {${NICKNAME_VALUE}}`,
    <CodebookDefinitionSlotContext
      value={{ DynamicAttributeEditor: PersonLabelDialog }}
    >
      <PageContentSection />
    </CodebookDefinitionSlotContext>,
  );
  const sections = fixtureProtocolSections();
  const person = sections[sectionId({ kind: 'codebookNode', typeId: PERSON })];
  harness.receiveCodebookUpdate({
    ego: {
      ...sections[sectionId({ kind: 'codebookEgo' })],
      dynamicAttributes: {
        [NICKNAME]: {
          name: 'nickname',
          type: 'text',
          value: {
            value: dynamicValueNameFor({
              kind: 'attribute',
              role: 'ego',
              variableId: NAME,
            }),
          },
        },
      },
    },
    node: {
      [PERSON]: {
        ...person,
        label: {
          'en-US': `{${LABELED_VALUE}, select, true {Pal} other {Mate}}`,
        },
        conditions: {
          [LABELED]: {
            about: 'node',
            join: 'OR',
            rules: [PERSON_HAS_NAME, PERSON_HAS_NO_NAME],
          },
        },
      },
    },
  });
  return harness;
};

/** The rules of the node type's own condition, as the editor has them. */
const labelRules = (harness: StageEditorHarness) => {
  const conditions = harness.editorCodebook().node?.[PERSON]?.conditions as
    | Record<string, { rules: unknown[] }>
    | undefined;
  return conditions?.[LABELED]?.rules;
};

// A second condition, which a second text of the stage tests.
const OTHER = testId('condition/other');
const OTHER_VALUE = dynamicValueNameFor({
  kind: 'condition',
  conditionId: OTHER,
});
const OTHER_HAS_NAME = rule('other-has-name', 'EXISTS');
const OTHER_HAS_NO_NAME = rule('other-has-no-name', 'NOT_EXISTS');

/**
 * A stage with two texts, the closing and finished screens of a stage that
 * finishes the interview, each with conditional text on a condition of its own.
 */
const openTwoTexts = () =>
  renderStageEditor({
    stage: {
      type: 'FinishSession',
      fields: {
        mode: 'confirmation',
        label: 'Finish',
        content: {
          'en-US': `Thank you {${NAMED_VALUE}, select, true {friend} other {stranger}}`,
        },
        finishedContent: {
          'en-US': `Goodbye {${OTHER_VALUE}, select, true {friend} other {stranger}}`,
        },
        outcome: 'completed',
        conditions: {
          [NAMED]: CONDITION,
          [OTHER]: { join: 'OR', rules: [OTHER_HAS_NAME, OTHER_HAS_NO_NAME] },
        },
      },
    },
    editor: mountedAs(finishSessionStageEditor.FinishSession),
  });

/** Moves the clock on, so that the next press is not read as a double click. */
const laterPress = () => vi.setSystemTime(Date.now() + 1000);

/**
 * Presses `pill`, as a pointer does: the editor reads what is under the
 * pointer, which jsdom cannot place.
 */
const clickPill = async (harness: StageEditorHarness, pill: HTMLElement) => {
  const original = document.elementFromPoint.bind(document);
  const target = pill.querySelector('data') ?? pill;
  document.elementFromPoint = () => target;
  try {
    await harness.user.click(target);
  } finally {
    document.elementFromPoint = original;
  }
};

const pageEditor = () =>
  screen.findByRole('textbox', { name: 'Create or edit content' });

/** The toolbar of `editor`, which is drawn beside it in its field. */
const toolbarOf = (editor: HTMLElement) => {
  let field = editor.parentElement;
  while (field !== null && field.querySelector('[role="toolbar"]') === null) {
    field = field.parentElement;
  }
  if (field === null) throw new Error('The editor has no toolbar.');
  return within(field).getByRole('toolbar');
};

/** The toolbar's Undo or Redo of `editor`, the page's editor by default. */
const historyButton = (
  name: 'Undo' | 'Redo',
  editor = screen.getAllByRole('textbox', {
    name: 'Create or edit content',
  })[0],
) => {
  if (editor === undefined) throw new Error('The page has no editor.');
  return within(toolbarOf(editor)).getByRole('button', { name });
};

/**
 * Opens the settings of the first piece of conditional text in `editor`,
 * deletes the second rule of its condition there, and closes the settings:
 * a change to the conditions, not to the text. Deleting a rule does not ask
 * first, as Undo takes it back.
 */
const deleteSecondRule = async (
  harness: StageEditorHarness,
  editor: HTMLElement,
) => {
  const logic = await waitFor(() => {
    const found = editor.querySelector<HTMLElement>('[data-versions-pill]');
    if (found === null) throw new Error('The text shows no conditional text.');
    return found;
  });
  await harness.user.click(logic);
  const settings = await findConditionalTextSettings();
  const deleteButtons = () =>
    within(settings).queryAllByRole('button', { name: /^Delete rule:/ });
  const [, second] = deleteButtons();
  if (second === undefined) throw new Error('The logic has one rule.');
  await harness.user.click(second);
  // The rule that is left is the only one, which has no such button.
  await waitFor(() => expect(deleteButtons()).toHaveLength(0));
  expect(screen.queryByRole('dialog', { name: 'Are you sure?' })).toBeNull();
  await harness.user.keyboard('{Escape}');
  await waitFor(() => expect(conditionalTextSettingsAreOpen()).toBe(false));
};

/**
 * Types `text` at the start of the page, with the caret put there through
 * the document's selection, which the editor reads: jsdom has no layout, so
 * the editor cannot find a clicked position.
 */
const typeAtStart = async (
  harness: StageEditorHarness,
  editor: HTMLElement,
  text: string,
) => {
  await harness.user.click(editor);
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  const first = walker.nextNode();
  if (first === null) throw new Error('The page has no text.');
  act(() => {
    const selection = document.getSelection();
    selection?.removeAllRanges();
    const range = document.createRange();
    range.setStart(first, 0);
    range.collapse(true);
    selection?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await waitFor(() => {
    if (document.getSelection()?.anchorNode !== first) {
      throw new Error('The caret did not reach the start of the page.');
    }
  });
  await harness.user.keyboard(text);
};

/** The rules of each condition as the stage is saved with them. */
const savedConditionRules = async (harness: StageEditorHarness) => {
  const saved = await harness.submit();
  const conditions = (saved?.stageDocument.conditions ?? {}) as Record<
    string,
    { rules: unknown[] }
  >;
  return Object.fromEntries(
    Object.entries(conditions).map(([id, condition]) => [id, condition.rules]),
  );
};

/** The rules of the condition as the stage is saved with them. */
const savedRules = async (harness: StageEditorHarness) =>
  (await savedConditionRules(harness))[NAMED];

describe('a rule changed from the settings of logic in a stage’s text', () => {
  it('is taken back by the editor’s Undo, which leaves the text as it was', async () => {
    const harness = openPage();
    const editor = await pageEditor();
    await deleteSecondRule(harness, editor);

    await harness.user.click(historyButton('Undo'));

    expect(await savedRules(harness)).toEqual([HAS_NAME, HAS_NO_NAME]);
    expect(editor).toHaveTextContent('Hello');
    expect(editor).toHaveTextContent('there');
  });

  it('is made again by the editor’s Redo', async () => {
    const harness = openPage();
    const editor = await pageEditor();
    await deleteSecondRule(harness, editor);
    await harness.user.click(historyButton('Undo'));
    await waitFor(() =>
      expect(historyButton('Redo')).toHaveAttribute('aria-disabled', 'false'),
    );

    await harness.user.click(historyButton('Redo'));

    expect(await savedRules(harness)).toEqual([HAS_NAME]);
  });

  it('is taken back and made again by the keys for Undo and Redo in the editor', async () => {
    const harness = openPage();
    const editor = await pageEditor();
    await deleteSecondRule(harness, editor);
    await harness.user.click(editor);

    await harness.user.keyboard(withMod('z'));
    await waitFor(() =>
      expect(historyButton('Redo')).toHaveAttribute('aria-disabled', 'false'),
    );
    await harness.user.keyboard(withMod('{Shift>}z{/Shift}'));
    await waitFor(() =>
      expect(historyButton('Redo')).toHaveAttribute('aria-disabled', 'true'),
    );

    expect(await savedRules(harness)).toEqual([HAS_NAME]);
  });

  it('is a step of its own among edits of the text', async () => {
    const harness = openPage();
    const editor = await pageEditor();
    await typeAtStart(harness, editor, 'Oh, ');
    await waitFor(() => expect(editor).toHaveTextContent(/^Oh, Hello/));
    await deleteSecondRule(harness, editor);

    // The rule first, then the text typed before it.
    await harness.user.click(historyButton('Undo'));
    expect(editor).toHaveTextContent(/^Oh, Hello/);
    await harness.user.click(historyButton('Undo'));
    await waitFor(() => expect(editor).toHaveTextContent(/^Hello/));

    expect(await savedRules(harness)).toEqual([HAS_NAME, HAS_NO_NAME]);
  });

  it('cannot be made again once the text is edited after it is taken back', async () => {
    const harness = openPage();
    const editor = await pageEditor();
    await deleteSecondRule(harness, editor);
    await harness.user.click(historyButton('Undo'));
    await waitFor(() =>
      expect(historyButton('Redo')).toHaveAttribute('aria-disabled', 'false'),
    );

    await typeAtStart(harness, editor, 'Oh, ');
    await waitFor(() => expect(editor).toHaveTextContent(/^Oh, Hello/));

    expect(historyButton('Redo')).toHaveAttribute('aria-disabled', 'true');
    const saved = await harness.submit();
    expect(saved?.stageDocument.conditions).toEqual({ [NAMED]: CONDITION });
    expect(saved?.stageDocument.content).toEqual({
      'en-US': `Oh, Hello {${NAMED_VALUE}, select, true {friend} other {stranger}} there`,
    });
  });

  it('is still taken back by the editor’s Undo after the stage is saved', async () => {
    const harness = openPage();
    const editor = await pageEditor();
    await deleteSecondRule(harness, editor);
    // A save disables each field while it runs, and enables it again.
    expect(await savedRules(harness)).toEqual([HAS_NAME]);
    await waitFor(() =>
      expect(historyButton('Undo')).toHaveAttribute('aria-disabled', 'false'),
    );

    await harness.user.click(historyButton('Undo'));

    expect(await savedRules(harness)).toEqual([HAS_NAME, HAS_NO_NAME]);
  });

  it('is taken back alone, keeping a rule that another text of the stage changed after it', async () => {
    const harness = openTwoTexts();
    const closing = await screen.findByRole('textbox', {
      name: 'Closing text',
    });
    const finished = await screen.findByRole('textbox', {
      name: 'Finished text',
    });
    await deleteSecondRule(harness, closing);
    await deleteSecondRule(harness, finished);

    await harness.user.click(historyButton('Undo', closing));

    expect(await savedConditionRules(harness)).toEqual({
      [NAMED]: [HAS_NAME, HAS_NO_NAME],
      [OTHER]: [OTHER_HAS_NAME],
    });
  });

  it('is kept apart from a rule changed in the dialog that a pill in the text opens', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const harness = openPageWithLabel();
    const editor = await pageEditor();

    // A rule of the Label, changed in the text of its dialog, is no step of
    // the page's history.
    const pill = await waitFor(() => {
      const found = editor.querySelector<HTMLElement>(
        `[data-inline-value="${NICKNAME_VALUE}"]`,
      );
      if (found === null) throw new Error('The page shows no pill.');
      return found;
    });
    await clickPill(harness, pill);
    const dialog = await screen.findByRole('dialog', {
      name: 'Label of person nodes',
    });
    await deleteSecondRule(
      harness,
      within(dialog).getByRole('textbox', { name: 'Label' }),
    );
    await harness.user.click(
      within(dialog).getByRole('button', { name: 'Save' }),
    );
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(labelRules(harness)).toEqual([PERSON_HAS_NAME]));
    expect(historyButton('Undo')).toHaveAttribute('aria-disabled', 'true');

    // The page's history still records a rule of its own once the dialog
    // has gone, and its Undo takes back that rule alone.
    laterPress();
    await deleteSecondRule(harness, editor);
    await waitFor(() =>
      expect(historyButton('Undo')).toHaveAttribute('aria-disabled', 'false'),
    );
    await harness.user.click(historyButton('Undo'));
    expect(await savedRules(harness)).toEqual([HAS_NAME, HAS_NO_NAME]);
    expect(labelRules(harness)).toEqual([PERSON_HAS_NAME]);
  });
});
