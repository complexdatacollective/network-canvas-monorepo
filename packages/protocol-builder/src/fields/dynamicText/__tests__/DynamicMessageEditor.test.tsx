import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useLayoutEffect, useState } from 'react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { withMod } from '@codaco/fresco-ui/testing/modKey';
import {
  dynamicValueNameFor,
  type ContextualBinding,
  type Functions,
  type LocaleTag,
  optionCaseKey,
} from '@codaco/protocol-validation';

import type { ProtocolLocalization } from '../../../localization/localizedText.ts';
import { conditionVersionKey } from '../../../localization/messageDocument.ts';
import { ProtocolLocalizationProvider } from '../../../localization/ProtocolLocalization.tsx';
import {
  CONDITIONAL_TEXT_SETTINGS,
  conditionalTextSettingsAreOpen,
  findConditionalTextSettings,
  insertConditionalText,
} from '../../../testing/conditionalText.ts';
import { chooseFromInsertMenu } from '../../../testing/insertMenu.ts';
import { selectBlock, writeInCase } from '../../../testing/selectBlock.ts';
import { testId, testVariableId } from '../../../testing/testId.ts';
import {
  type CodebookDefinitionSlot,
  CodebookDefinitionSlotContext,
  type ValueEditorProps,
} from '../codebookDefinitionSlot.ts';
import { DynamicMessageEditor } from '../DynamicMessageEditor.tsx';
import {
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from '../editorEnvironment.ts';
import { functionsOf } from '../functionCatalog.ts';
import type { DynamicMessageSite } from '../messageSite.ts';
import { type WordingSource, WordingSlot } from '../WordingPopover.tsx';

/**
 * Holds the clock still, so that each edit is undone on its own only where
 * the test moves it on (`separateInHistory`): the history groups edits made
 * within half a second of each other into one.
 */
const holdTheClock = () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
};
const separateInHistory = () => vi.setSystemTime(Date.now() + 1000);

const ENGLISH: ProtocolLocalization = { defaultLocale: 'en', locales: ['en'] };
const LOCALE: LocaleTag = 'en';

const MOOD_ID = testVariableId('mood');
const MOOD = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: MOOD_ID,
});
// The Insert menu's items are named by their label and what they do.
const LOGIC_ITEM = /^Conditional text/;
const CONDITIONAL_SECTION_ITEM = /^Conditional section/;
const HAPPY = testId('option/happy');
const HAPPY_KEY = optionCaseKey(HAPPY);
const SAD = testId('option/sad');
const SAD_KEY = optionCaseKey(SAD);
const MOOD_VARIABLE = {
  name: 'mood',
  type: 'categorical' as const,
  options: [
    { id: HAPPY, value: 'happy', label: { en: 'Happy' } },
    { id: SAD, value: 'sad', label: { en: 'Sad' } },
  ],
};

const AGE_ID = testVariableId('age');
const AGE = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: AGE_ID,
});
const AGE_VARIABLE = { name: 'age', type: 'number' as const };

const EGO_VARIABLES = { [MOOD_ID]: MOOD_VARIABLE, [AGE_ID]: AGE_VARIABLE };

/** A dynamic attribute that the codebook defines for the participant. */
const NICKNAME_ID = testId('dynamic/nickname');
const NICKNAME = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'ego',
  id: NICKNAME_ID,
});
const EGO_DYNAMIC_ATTRIBUTES = {
  [NICKNAME_ID]: { name: 'Nickname', type: 'text' },
} as const;

/** A dynamic attribute of the interview. */
const TOTAL_ID = testId('dynamic/total');
const TOTAL = dynamicValueNameFor({
  kind: 'interviewDynamicAttribute',
  id: TOTAL_ID,
});

/** The stage's use of Today's date. */
const TODAY_ID = testId('function/today');
const TODAY = dynamicValueNameFor({ kind: 'function', id: TODAY_ID });
const TODAY_USE = { [TODAY_ID]: { function: 'today' } } as const;
/** Text that shows Today's date, on the stage that declares it. */
const SHOWS_TODAY = {
  owner: { kind: 'stage' },
  functions: TODAY_USE,
} as const;

type Held = {
  message: string;
  conditions: Readonly<Record<string, unknown>>;
  /** Writes the stage's conditions, as a rule saved in the settings does. */
  setConditions: (conditions: Readonly<Record<string, unknown>>) => void;
};

type HostOptions = Readonly<{
  message: string;
  multiLine?: boolean;
  localization?: ProtocolLocalization;
  /** The language being edited. */
  locale?: LocaleTag;
  /** Whether the participant's codebook entry has dynamic attributes. */
  egoDynamicAttributes?: boolean;
  /** Whether rules about the participant can be written. */
  allowEgoRules?: boolean;
  /** What the codebook's editors give the text's editor. */
  slot?: CodebookDefinitionSlot;
  /**
   * An owner of the text that is not the stage: its definitions are held
   * here, and written through `writeDefinitions`.
   */
  owner?: EditorOwner['owner'];
  /** The uses of functions that this owner declares. */
  functions?: Functions;
  /** Whether that owner's definitions can only be read. */
  definitionsOnlyRead?: boolean;
  /** For built-in wording: its contextual attributes. */
  contextual?: ContextualBinding;
  /** What is drawn around the text's editor, such as another slot. */
  wrap?: (editor: ReactNode) => ReactNode;
}>;

/**
 * One text, and the conditions of its stage, held as a stage form holds
 * them. The participant's mood and age are the attributes it can show; no
 * rules can be written here, so the first logic offered is a version for
 * each answer.
 */
const renderHost = ({
  message,
  multiLine = false,
  localization = ENGLISH,
  locale = LOCALE,
  egoDynamicAttributes = false,
  allowEgoRules = false,
  slot = {},
  owner,
  functions = {},
  definitionsOnlyRead = false,
  contextual,
  wrap = (editor) => editor,
}: HostOptions) => {
  const held: { current: Held } = {
    current: {
      message,
      conditions: {},
      setConditions: () => undefined,
    },
  };
  const onMessageChange = vi.fn();
  const writeDefinitions = vi.fn();
  function Host() {
    const [text, setText] = useState(message);
    const [conditions, setConditions] = useState<
      Readonly<Record<string, unknown>>
    >({});
    const [definitions, setDefinitions] = useState<TextDefinitions>({
      conditions: {},
      functions,
    });
    // Handed to the test whole, as the stage's own conditions are written.
    const [writeConditions] = useState(
      () => (next: Readonly<Record<string, unknown>>) => setConditions(next),
    );
    useLayoutEffect(() => {
      held.current = {
        message: text,
        conditions: owner === undefined ? conditions : definitions.conditions,
        setConditions: writeConditions,
      };
    });
    const site: DynamicMessageSite = {
      context: {
        roles: new Set(['ego']),
        variablesFor: (role) => (role === 'ego' ? EGO_VARIABLES : undefined),
        ...(egoDynamicAttributes && {
          dynamicAttributesFor: (role) =>
            role === 'ego' ? EGO_DYNAMIC_ATTRIBUTES : undefined,
        }),
        ...(contextual !== undefined && { contextual }),
        interviewDynamicAttributes: {
          [TOTAL_ID]: { name: 'Total', type: 'number' },
        },
        functions: functionsOf(definitions.functions),
      },
      conditions: {
        values: conditions,
        set: setConditions,
        codebook: { ego: { variables: EGO_VARIABLES } },
        subject: undefined,
        allowEgoRules,
      },
    };
    const editor = wrap(
      <DynamicMessageEditor
        id="text"
        name="text"
        ariaDescribedBy=""
        readOnly={false}
        markdown={multiLine}
        singleLine={!multiLine}
        message={text}
        onMessageChange={(next) => {
          onMessageChange(next);
          setText(next ?? '');
        }}
        locale={locale}
        site={site}
      />,
    );
    return (
      <CodebookDefinitionSlotContext value={slot}>
        {owner === undefined ? (
          editor
        ) : (
          <EditorOwnerContext
            value={{
              owner,
              definitions,
              ...(!definitionsOnlyRead && {
                writeDefinitions: (update) => {
                  writeDefinitions(update);
                  setDefinitions(update);
                },
              }),
            }}
          >
            {editor}
          </EditorOwnerContext>
        )}
      </CodebookDefinitionSlotContext>
    );
  }
  const { unmount } = render(
    <ProtocolLocalizationProvider localization={localization}>
      <DialogProvider>
        <Host />
      </DialogProvider>
    </ProtocolLocalizationProvider>,
  );
  return {
    held,
    onMessageChange,
    writeDefinitions,
    unmount,
    user: userEvent.setup(),
  };
};

/**
 * Clicks a value's pill. The editor finds what was clicked through
 * `elementFromPoint`, which jsdom does not implement, so the pill is what is
 * at every point while it is clicked.
 */
const clickPill = async (
  user: ReturnType<typeof userEvent.setup>,
  pill: HTMLElement,
) => {
  const original = document.elementFromPoint.bind(document);
  const target = pill.querySelector('data') ?? pill;
  document.elementFromPoint = () => target;
  try {
    await user.click(target);
  } finally {
    document.elementFromPoint = original;
  }
};

/** The part of the editor that the text's own commands are reached by. */
type TextCommands = Readonly<{
  commands: Readonly<{
    setTextSelection: (range: Readonly<{ from: number; to: number }>) => void;
  }>;
}>;

/** The Tiptap editor that draws the text `element`. */
const editorOf = (element: HTMLElement): TextCommands => {
  const drawn: unknown = Reflect.get(element, 'editor');
  if (typeof drawn !== 'object' || drawn === null || !('commands' in drawn)) {
    throw new Error('The text has no editor.');
  }
  return drawn as TextCommands;
};

/** The pill drawn for the value `name` in the text. */
const pillIn = (editor: HTMLElement, name: string) =>
  editor.querySelector<HTMLElement>(`[data-inline-value="${name}"]`);

describe('the values of a text', () => {
  it('keeps a value this place can no longer offer, saying that it was deleted', async () => {
    const gone = dynamicValueNameFor({
      kind: 'attribute',
      role: 'ego',
      variableId: testVariableId('deleted'),
    });
    const { onMessageChange } = renderHost({
      message: `Hello {${gone}}, welcome`,
    });
    const editor = await screen.findByRole('textbox');
    await waitFor(() =>
      expect(
        pillIn(editor, gone)?.querySelector('data[value="Deleted attribute"]'),
      ).toBeInTheDocument(),
    );
    expect(pillIn(editor, gone)?.querySelector('data')).toHaveAttribute(
      'data-attribute-missing',
    );
    expect(onMessageChange).not.toHaveBeenCalled();
  });

  it('reads a value named in the interface’s words in the interface’s language, and an attribute’s name in its own', async () => {
    renderHost({ message: `On {${TODAY}}, {${MOOD}}`, ...SHOWS_TODAY });
    const editor = await screen.findByRole('textbox');
    const nameOf = (value: string) =>
      pillIn(editor, value)?.querySelector('data [dir]') ?? null;
    await waitFor(() =>
      expect(nameOf(TODAY)).toHaveTextContent('Today’s date'),
    );
    expect(nameOf(TODAY)).toHaveAttribute('lang', 'en');
    expect(nameOf(MOOD)).toHaveTextContent('mood');
    expect(nameOf(MOOD)).not.toHaveAttribute('lang');
    expect(nameOf(MOOD)).toHaveAttribute('dir', 'auto');
  });

  it('opens nothing when the pill of a dynamic attribute of the codebook is clicked', async () => {
    const { user, onMessageChange } = renderHost({
      message: `Hello {${NICKNAME}}`,
      egoDynamicAttributes: true,
    });
    const editor = await screen.findByRole('textbox');
    const pill = await waitFor(() => {
      const found = pillIn(editor, NICKNAME);
      expect(found).toHaveTextContent('Nickname');
      return found;
    });
    if (pill === null) throw new Error('No pill for the dynamic attribute');
    await clickPill(user, pill);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onMessageChange).not.toHaveBeenCalled();
  });

  it('shows text that it cannot open as it is stored, rather than failing', async () => {
    renderHost({ message: 'Hi {not_a_value, select, a {A} other {B}}' });
    expect(
      await screen.findByText(/This wording cannot be edited here/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('the Attribute menu', () => {
  it('lists what the text can show under the heading of whose it is, and puts the chosen one in', async () => {
    const { user, held } = renderHost({ message: 'Hello ' });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await chooseFromInsertMenu(user, /^Attribute/);

    const menu = await screen.findByRole('dialog', {
      name: 'Insert an attribute',
    });
    expect(within(menu).getByText('Ego')).toBeInTheDocument();
    // The participant has no dynamic attributes to offer; the interview has.
    expect(
      within(menu).queryByRole('group', {
        name: 'Ego, Dynamic attributes',
      }),
    ).toBeNull();
    expect(
      within(menu).getByRole('group', {
        name: 'Interview, Dynamic attributes',
      }),
    ).toBeInTheDocument();

    await user.click(within(menu).getByRole('option', { name: /^mood/ }));
    await waitFor(() => expect(held.current.message).toContain(`{${MOOD}}`));
  });

  it('describes a dynamic attribute, of an entity or of the interview, as one', async () => {
    const { user } = renderHost({
      message: 'Hello ',
      egoDynamicAttributes: true,
    });
    await user.click(await screen.findByRole('textbox'));
    await chooseFromInsertMenu(user, /^Attribute/);

    const menu = within(
      await screen.findByRole('dialog', { name: 'Insert an attribute' }),
    );
    expect(
      menu.getByRole('option', { name: /^Nickname/ }),
    ).toHaveAccessibleDescription('Dynamic attribute, type: Text');
    expect(
      menu.getByRole('option', { name: /^Total/ }),
    ).toHaveAccessibleDescription('Dynamic attribute, type: Number');
    expect(
      menu.getByRole('option', { name: /^age/ }),
    ).toHaveAccessibleDescription('Attribute type: Number');
  });
});

describe('the Attribute menu of built-in wording', () => {
  // A name generator's notice: it must show the smallest number of nodes.
  const NOTICE = {
    count: { value: 'minimumNodes', required: [{}] },
    subject: { value: 'nodeType' },
  } as const satisfies ContextualBinding;

  it('lists the contextual attributes, and marks the one the wording must show until it shows it', async () => {
    const { user, held } = renderHost({
      message: 'Add more people',
      contextual: NOTICE,
    });
    await user.click(await screen.findByRole('textbox'));
    const button = screen.getByRole('button', { name: 'Insert' });
    expect(button).toHaveAccessibleDescription(
      'This wording is missing something that it requires.',
    );
    await chooseFromInsertMenu(user, /^Attribute/);

    const menu = await screen.findByRole('dialog', {
      name: 'Insert an attribute',
    });
    expect(within(menu).getByText('Contextual attributes')).toBeVisible();
    const minimum = within(menu).getByRole('option', {
      name: /^Minimum number of nodes/,
    });
    expect(minimum).toHaveTextContent('Required in this wording');
    expect(
      within(menu).getByRole('option', { name: /^Node type/ }),
    ).not.toHaveTextContent('Required in this wording');

    await user.click(minimum);
    await waitFor(() => expect(held.current.message).toContain('{count}'));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Insert' }),
      ).not.toHaveAccessibleDescription(),
    );
  });

  it('marks nothing in wording that shows what it must', async () => {
    const { user } = renderHost({
      message: 'Add {count} more',
      contextual: NOTICE,
    });
    await user.click(await screen.findByRole('textbox'));
    expect(
      screen.getByRole('button', { name: 'Insert' }),
    ).not.toHaveAccessibleDescription();
  });
});

const ANSWERS_BLOCK = [
  'Before',
  '',
  `{${MOOD}, select, missing {} ${HAPPY_KEY} {Glad to hear it.} other {Thanks.}}`,
  '',
  'After',
].join('\n');

describe('a conditional section', () => {
  it('labels each case with when it is shown', async () => {
    renderHost({ message: ANSWERS_BLOCK, multiLine: true });
    const editor = await screen.findByRole('textbox');
    await waitFor(() =>
      expect(editor.querySelectorAll('[data-section-case-view]')).toHaveLength(
        3,
      ),
    );
    const labels = [...editor.querySelectorAll('[data-section-case-view]')].map(
      (sectionCase) => sectionCase.getAttribute('data-key'),
    );
    expect(labels).toEqual([HAPPY_KEY, 'otherwise', 'missing']);
    expect(editor).toHaveTextContent('Not known');
    expect(editor).toHaveTextContent('If mood is Happy');
    expect(editor).toHaveTextContent('Any other answer');
    expect(editor).toHaveTextContent('Glad to hear it.');
  });

  const SETTINGS = { name: 'Conditional section settings' };
  const DELETE = { name: 'Delete conditional section' };
  const QUESTION = { name: 'Delete conditional section?' };

  it('asks before a change to its settings deletes a case with content, and can be deleted', async () => {
    const { user, held } = renderHost({
      message: ANSWERS_BLOCK,
      multiLine: true,
    });
    expect(screen.queryByRole('group', SETTINGS)).toBeNull();
    // The selected section shows its settings.
    await selectBlock(await screen.findByRole('textbox'), 'conditionalSection');
    await screen.findByRole('group', SETTINGS);
    await user.click(
      screen.getByRole('button', { name: 'Remove the case: Happy' }),
    );

    const confirm = await screen.findByRole('dialog', {
      name: 'Delete content?',
    });
    // They stay behind the question, and after it.
    expect(
      screen.getByRole('group', { ...SETTINGS, hidden: true }),
    ).toBeInTheDocument();
    await user.click(
      within(confirm).getByRole('button', { name: 'Delete content' }),
    );
    await waitFor(() =>
      expect(held.current.message).not.toContain('Glad to hear it.'),
    );
    expect(held.current.message).toContain('Thanks.');
    expect(screen.getByRole('group', SETTINGS)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Remove the case: Happy' }),
    ).toBeNull();

    // It still contains content, so deleting it asks first.
    await user.click(screen.getByRole('button', DELETE));
    const cancelled = await screen.findByRole('dialog', QUESTION);
    await user.click(within(cancelled).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', QUESTION)).not.toBeInTheDocument(),
    );
    expect(held.current.message).toContain(MOOD);

    await user.click(screen.getByRole('button', DELETE));
    const confirmDelete = await screen.findByRole('dialog', QUESTION);
    await user.click(within(confirmDelete).getByRole('button', DELETE));
    await waitFor(() => expect(held.current.message).not.toContain(MOOD));
    expect(held.current.message).toContain('Before');
    expect(held.current.message).toContain('After');
  });

  it('is deleted without a question when none of its cases contains anything, and undo puts it back', async () => {
    const { user, held } = renderHost({
      message: [
        'Before',
        '',
        `{${MOOD}, select, missing {} ${HAPPY_KEY} {} other {}}`,
        '',
        'After',
      ].join('\n'),
      multiLine: true,
    });
    const editor = await screen.findByRole('textbox');
    await selectBlock(editor, 'conditionalSection');
    const remove = await screen.findByRole('button', DELETE);
    remove.focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(held.current.message).not.toContain(MOOD));
    expect(held.current.message).toContain('Before');
    expect(held.current.message).toContain('After');
    expect(screen.queryByRole('dialog', QUESTION)).not.toBeInTheDocument();
    await waitFor(() => expect(editor).toHaveFocus());

    await user.keyboard(withMod('z'));
    await waitFor(() => expect(held.current.message).toContain(MOOD));
  });

  it('gives the keyboard to the case before a case that is removed', async () => {
    const { user, held } = renderHost({
      message: [
        `{${MOOD}, select, missing {} ${HAPPY_KEY} {} ${SAD_KEY} {} other {}}`,
        '',
        'After',
      ].join('\n'),
      multiLine: true,
    });
    await selectBlock(await screen.findByRole('textbox'), 'conditionalSection');
    const remove = await screen.findByRole('button', {
      name: 'Remove the case: Sad',
    });
    remove.focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(held.current.message).not.toContain(SAD_KEY));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Remove the case: Happy' }),
      ).toHaveFocus(),
    );
  });

  describe('whose cases come to depend on something else', () => {
    /** What the section shows in each of its cases, by the case's key. */
    const contentByCase = (editor: HTMLElement) =>
      Object.fromEntries(
        [...editor.querySelectorAll('[data-section-case-view]')].map(
          (sectionCase) => [
            sectionCase.getAttribute('data-key'),
            sectionCase.querySelector('[data-section-case-content]')
              ?.textContent,
          ],
        ),
      );
    const dependOn = async (
      user: ReturnType<typeof userEvent.setup>,
      kind: RegExp,
    ) => {
      await user.click(
        await screen.findByRole('combobox', { name: /Cases depend on/ }),
      );
      await user.click(await screen.findByRole('option', { name: kind }));
    };

    it('keeps the content of every case that finds a place, without a question, and one Undo puts it all back', async () => {
      const message = [
        'Before',
        '',
        `{${MOOD}, select, missing {} ${HAPPY_KEY} {Glad to hear it.} other {Thanks.}}`,
        '',
        'After',
      ].join('\n');
      const { user, held } = renderHost({ message, multiLine: true });
      const editor = await screen.findByRole('textbox');
      await selectBlock(editor, 'conditionalSection');
      await dependOn(user, /^A number/);

      await waitFor(() => expect(held.current.message).toContain('plural,'));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(contentByCase(editor)).toEqual({
        one: 'Glad to hear it.',
        other: 'Thanks.',
        missing: '',
      });
      expect(held.current.message).toContain('Glad to hear it.');
      expect(held.current.message).toContain('Thanks.');

      act(() => editor.focus());
      await user.keyboard(withMod('z'));
      await waitFor(() => expect(held.current.message).toBe(message));
    });

    it('asks, with their number, about cases that find no place, and Cancel changes nothing', async () => {
      const message = `{${MOOD}, select, missing {Unknown.} ${HAPPY_KEY} {Glad.} ${SAD_KEY} {Sorry.} other {Thanks.}}`;
      const { user, held } = renderHost({
        message,
        multiLine: true,
        allowEgoRules: true,
      });
      const editor = await screen.findByRole('textbox');
      await selectBlock(editor, 'conditionalSection');
      await dependOn(user, /^Rules/);

      const question = await screen.findByRole('dialog', {
        name: 'Delete content?',
      });
      expect(question).toHaveTextContent('2 cases that contain content');
      await user.click(
        within(question).getByRole('button', { name: 'Cancel' }),
      );
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(held.current.message).toBe(message);
      expect(contentByCase(editor)).toMatchObject({ [SAD_KEY]: 'Sorry.' });
    });
  });

  describe('just put in', () => {
    const putIn = async (message = 'Intro') => {
      const host = renderHost({
        message,
        multiLine: true,
        allowEgoRules: true,
      });
      const editor = await screen.findByRole('textbox');
      await host.user.click(editor);
      await chooseFromInsertMenu(host.user, CONDITIONAL_SECTION_ITEM);
      const settings = await screen.findByRole('group', SETTINGS);
      return { ...host, editor, settings };
    };

    it('offers the choice of what its cases depend on, and nothing else, and the keyboard reaches each choice', async () => {
      const { user, held, editor, settings } = await putIn();
      const choices = within(settings).getAllByRole('option');
      expect(choices).toHaveLength(3);
      await waitFor(() =>
        expect(settings).toContainElement(
          document.activeElement as HTMLElement | null,
        ),
      );
      expect(screen.queryByRole('button', DELETE)).toBeNull();
      expect(editor.querySelector('[data-section-cases]')).not.toBeVisible();

      await user.keyboard('{ArrowDown}{ArrowDown}');
      expect(choices[2]).toHaveFocus();
      await user.keyboard(' ');

      await waitFor(() => expect(held.current.message).toContain('plural,'));
      const kind = await screen.findByRole('combobox', {
        name: /Cases depend on/,
      });
      expect(kind).toHaveTextContent('A number');
      await waitFor(() => expect(kind).toHaveFocus());
      expect(editor.querySelector('[data-section-cases]')).toBeVisible();
      expect(screen.getByRole('button', DELETE)).toBeVisible();
    });

    it('is taken back by Escape before anything is chosen', async () => {
      const { user, held, editor } = await putIn();
      await waitFor(() => expect(held.current.message).not.toBe('Intro'));

      await user.keyboard('{Escape}');
      await waitFor(() => expect(held.current.message).toBe('Intro'));
      expect(editor.querySelector('[data-conditional-section]')).toBeNull();
      await waitFor(() => expect(editor).toHaveFocus());
    });

    it('is taken back as the researcher leaves it before it has a rule, and Undo does not bring it back', async () => {
      const { user, held, editor, settings } = await putIn();
      await user.click(
        within(settings).getByRole('option', { name: /^Rules/ }),
      );
      await screen.findByRole('combobox', { name: /Cases depend on/ });
      // Not a problem yet: nothing has been written wrongly.
      expect(screen.getByText('Add at least one rule.')).not.toHaveClass(
        'text-destructive-ink',
      );
      await waitFor(() => expect(held.current.message).toContain('condition_'));

      // Out of the settings to the section, and then out of the section.
      await user.keyboard('{Escape}');
      expect(editor.querySelector('[data-conditional-section]')).not.toBeNull();
      await waitFor(() => expect(editor).toHaveFocus());
      await user.keyboard('{Escape}');
      await waitFor(() => expect(held.current.message).toBe('Intro'));

      await user.keyboard(withMod('z'));
      expect(editor.querySelector('[data-conditional-section]')).toBeNull();
      expect(held.current.message).toBe('Intro');
    });

    it('is kept without a rule when something was written in it', async () => {
      const { user, held, editor, settings } = await putIn();
      await user.click(
        within(settings).getByRole('option', { name: /^Rules/ }),
      );
      await screen.findByRole('combobox', { name: /Cases depend on/ });
      writeInCase(editor, 'otherwise', 'Written');
      await waitFor(() => expect(held.current.message).toContain('Written'));

      const elsewhere = document.createElement('input');
      document.body.append(elsewhere);
      try {
        await user.click(elsewhere);
        await waitFor(() =>
          expect(screen.queryByRole('group', SETTINGS)).toBeNull(),
        );
        expect(held.current.message).toContain('Written');
        expect(
          editor.querySelector('[data-conditional-section]'),
        ).not.toBeNull();
      } finally {
        elsewhere.remove();
      }
    });

    it('is taken back before what was pressed elsewhere acts, such as the button that saves', async () => {
      const { user, held, onMessageChange } = await putIn();
      await waitFor(() => expect(held.current.message).not.toBe('Intro'));
      const save = document.createElement('button');
      const saved: unknown[] = [];
      save.addEventListener('click', () =>
        saved.push(onMessageChange.mock.lastCall?.[0]),
      );
      document.body.append(save);
      try {
        await user.click(save);
        expect(saved).toEqual(['Intro']);
      } finally {
        save.remove();
      }
    });
  });

  // Closed by a press on another control on the page, such as the stage's
  // name, the logic is taken out and the keyboard stays in that control:
  // what is typed next goes there, not into the text.
  it.each([
    {
      insert: 'Conditional section',
      item: CONDITIONAL_SECTION_ITEM,
      settings: 'Conditional section settings',
      role: 'group',
      multiLine: true,
    },
    {
      insert: 'Conditional text',
      item: LOGIC_ITEM,
      settings: CONDITIONAL_TEXT_SETTINGS.name,
      role: 'group',
      multiLine: false,
    },
  ])(
    'taken out as a press on another control closes its settings ($insert), leaves the keyboard there',
    async ({ item, settings, role, multiLine }) => {
      const { user, held } = renderHost({
        message: 'Intro',
        multiLine,
        allowEgoRules: true,
      });
      const editor = await screen.findByRole('textbox');
      const stageName = document.createElement('input');
      stageName.setAttribute('aria-label', 'Stage name');
      document.body.append(stageName);
      try {
        await user.click(editor);
        await chooseFromInsertMenu(user, item);
        await screen.findByRole(role, { name: settings });
        await waitFor(() => expect(held.current.message).not.toBe('Intro'));

        await user.click(stageName);
        await waitFor(() =>
          expect(screen.queryByRole(role, { name: settings })).toBeNull(),
        );
        await waitFor(() => expect(held.current.message).toBe('Intro'));
        await user.keyboard('QQ');

        expect(stageName).toHaveFocus();
        expect(stageName).toHaveValue('QQ');
        expect(held.current.message).toBe('Intro');
      } finally {
        stageName.remove();
      }
    },
  );

  it('taken out again is not brought back by Undo or Redo, which step through the edits made before it', async () => {
    const { user, held } = renderHost({
      message: 'Intro',
      multiLine: true,
      allowEgoRules: true,
    });
    holdTheClock();
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await user.keyboard('Oh! ');
    const typed = await waitFor(() => {
      expect(held.current.message).toContain('Oh!');
      return held.current.message;
    });
    separateInHistory();
    await chooseFromInsertMenu(user, CONDITIONAL_SECTION_ITEM);
    await screen.findByRole('group', SETTINGS);
    await waitFor(() =>
      expect(held.current.message).toMatch(/\{condition_\w+, select,/),
    );
    separateInHistory();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(held.current.message).toBe(typed));

    await user.click(editor);
    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(held.current.message).toBe('Intro'));
    expect(editor.querySelector('[data-conditional-section]')).toBeNull();
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    await waitFor(() => expect(held.current.message).toBe(typed));
    expect(editor.querySelector('[data-conditional-section]')).toBeNull();
  });

  it('is put in from the Insert menu with its settings open', async () => {
    const { user, held } = renderHost({ message: 'Intro', multiLine: true });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await chooseFromInsertMenu(user, CONDITIONAL_SECTION_ITEM);

    expect(await screen.findByRole('group', SETTINGS)).toBeInTheDocument();
    await waitFor(() =>
      expect(held.current.message).toContain(`{${MOOD}, select,`),
    );
    expect(held.current.message).toContain('Intro');
  });
});

describe('a conditional section for singular or plural numbers', () => {
  const ENGLISH_AND_ARABIC: ProtocolLocalization = {
    defaultLocale: 'en',
    locales: ['en', 'ar'],
  };
  // Written in English, with English's number forms, and pasted into the
  // Arabic text.
  const ENGLISH_BLOCK = [
    'Before',
    '',
    `{${AGE}, select, missing {} other {{${AGE}, plural, one {One year} other {Many years}}}}`,
  ].join('\n');

  it('offers the number forms of the language being edited that it has no version for, and keeps its content', async () => {
    const { user, held } = renderHost({
      message: ENGLISH_BLOCK,
      multiLine: true,
      localization: ENGLISH_AND_ARABIC,
      locale: 'ar',
    });
    const editor = await screen.findByRole('textbox');
    await selectBlock(editor, 'conditionalSection');
    const add = await screen.findByRole('button', {
      name: /^Add a case for each number form of /,
    });
    await user.click(add);

    await waitFor(() =>
      expect(
        [...editor.querySelectorAll('[data-section-case-view]')].map(
          (sectionCase) => sectionCase.getAttribute('data-key'),
        ),
      ).toEqual(['zero', 'one', 'two', 'few', 'many', 'other', 'missing']),
    );
    expect(held.current.message).toContain('One year');
    expect(held.current.message).toContain('Many years');
    expect(
      screen.queryByRole('button', {
        name: /^Add a case for each number form of /,
      }),
    ).not.toBeInTheDocument();
  });

  it('offers nothing when it has a version for each number form', async () => {
    renderHost({ message: ENGLISH_BLOCK, multiLine: true });
    await selectBlock(await screen.findByRole('textbox'), 'conditionalSection');
    await screen.findByRole('button', { name: 'Delete conditional section' });
    await waitFor(() =>
      expect(
        document.querySelectorAll('[data-section-case-view]'),
      ).toHaveLength(3),
    );
    expect(
      screen.queryByRole('button', {
        name: /^Add a case for each number form of /,
      }),
    ).not.toBeInTheDocument();
  });
});

describe('logic in the Insert menu', () => {
  const openMenu = async (user: ReturnType<typeof userEvent.setup>) => {
    await screen.findByRole('textbox');
    await user.click(screen.getByRole('button', { name: 'Insert' }));
    return screen.findByRole('menu');
  };

  it('offers Conditional text and Conditional section', async () => {
    const { user } = renderHost({ message: 'Intro', multiLine: true });
    const menu = await openMenu(user);
    expect(
      within(menu).getByRole('menuitem', { name: LOGIC_ITEM }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole('menuitem', { name: CONDITIONAL_SECTION_ITEM }),
    ).toBeInTheDocument();
  });

  it('offers Conditional text but not Conditional section in a one-line string', async () => {
    const { user } = renderHost({ message: 'Hello' });
    const menu = await openMenu(user);
    expect(
      within(menu).getByRole('menuitem', { name: LOGIC_ITEM }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: CONDITIONAL_SECTION_ITEM }),
    ).not.toBeInTheDocument();
  });

  it.each([
    { length: 'one line', multiLine: false, items: [LOGIC_ITEM] },
    {
      length: 'several lines',
      multiLine: true,
      items: [LOGIC_ITEM, CONDITIONAL_SECTION_ITEM],
    },
  ])(
    'says that logic cannot be added where it cannot be changed, in a string of $length',
    async ({ multiLine, items }) => {
      const { user } = renderHost({
        message: 'Hello',
        multiLine,
        owner: { kind: 'codebook', entity: 'ego' },
        definitionsOnlyRead: true,
      });
      await openMenu(user);
      for (const name of items) {
        const item = screen.getByRole('menuitem', { name });
        expect(item).toHaveAttribute('aria-disabled', 'true');
        expect(item).toHaveTextContent(
          'Conditional text and conditional sections cannot be added here.',
        );
      }
    },
  );
});

describe('undo', () => {
  it('takes back a value put in from the Attribute menu', async () => {
    const { user, held } = renderHost({ message: 'Hello' });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await chooseFromInsertMenu(user, /^Attribute/);
    await user.click(await screen.findByRole('option', { name: /^mood/ }));
    await waitFor(() => expect(held.current.message).toContain(MOOD));

    await user.click(editor);
    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(held.current.message).not.toContain(MOOD));
  });
});

describe('a line that the stored text cannot contain', () => {
  it('stays in the text when the editor loses focus', async () => {
    const { user, onMessageChange } = renderHost({
      message: 'Hello',
      multiLine: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await user.type(editor, ' there');
    await waitFor(() =>
      expect(onMessageChange).toHaveBeenLastCalledWith('Hello there'),
    );

    // An empty paragraph after the last one writes nothing new.
    await user.keyboard('{Enter}');
    expect(editor.querySelectorAll('p')).toHaveLength(2);
    const writes = onMessageChange.mock.calls.length;

    await user.click(document.body);
    await waitFor(() => expect(editor).not.toHaveFocus());
    expect(editor.querySelectorAll('p')).toHaveLength(2);
    expect(onMessageChange).toHaveBeenCalledTimes(writes);
  });

  it('is saved as a blank line once there is text after it', async () => {
    const { user, onMessageChange } = renderHost({
      message: 'Hello',
      multiLine: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await user.type(editor, ' there');
    await user.keyboard('{Enter}{Enter}Friend');
    await waitFor(() =>
      expect(onMessageChange).toHaveBeenLastCalledWith(
        'Hello there\n\n&nbsp;\n\nFriend',
      ),
    );
  });
});

/** The pill of the conditional text in the text. */
const logicPill = (editor: HTMLElement) =>
  waitFor(() => {
    const pill = editor.querySelector<HTMLElement>('[data-versions-pill]');
    expect(pill).not.toBeNull();
    return pill as HTMLElement;
  });

const COND = testId('condition/a');
const CONDITION = dynamicValueNameFor({ kind: 'condition', conditionId: COND });
const IF_ELSE = `{${CONDITION}, select, true {Are you happy?} other {Is this person happy?}}`;

describe('conditional text', () => {
  it('is shown as a pill of its versions, which opens its settings with a Show field for each case', async () => {
    const { user } = renderHost({ message: IF_ELSE, allowEgoRules: true });
    const editor = await screen.findByRole('textbox');
    const pill = await logicPill(editor);
    expect(pill).toHaveTextContent('Are you happy?/Is this person happy?');
    expect(pill).toHaveAccessibleName(
      'Conditional text: Are you happy? / Is this person happy?',
    );

    await user.click(pill);
    const settings = await findConditionalTextSettings();
    expect(within(settings).getByText('If')).toBeInTheDocument();
    expect(within(settings).getByText('Otherwise')).toBeInTheDocument();
    expect(
      within(settings).getByRole('textbox', { name: 'Show: If' }),
    ).toHaveTextContent('Are you happy?');
    expect(
      within(settings).getByRole('textbox', { name: 'Show: Otherwise' }),
    ).toHaveTextContent('Is this person happy?');
    // No note on languages: the settings say only what can be changed.
    expect(
      within(settings).queryByText(/The rules are the same in every language/),
    ).toBeNull();
  });

  it('writes what is typed in a Show field into the text, and undo in the text takes it back', async () => {
    const { user, held } = renderHost({
      message: IF_ELSE,
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(await logicPill(editor));
    const settings = await findConditionalTextSettings();
    const show = within(settings).getByRole('textbox', {
      name: 'Show: Otherwise',
    });
    await user.click(show);
    await user.keyboard('Really? ');
    await waitFor(() =>
      expect(held.current.message).toBe(
        `{${CONDITION}, select, true {Are you happy?} other {Really? Is this person happy?}}`,
      ),
    );

    await user.keyboard('{Escape}');
    await waitFor(() => expect(conditionalTextSettingsAreOpen()).toBe(false));
    await user.click(editor);
    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(held.current.message).toBe(IF_ELSE));
  });

  it('is put in from the Insert menu around the line, as an “If” whose first version is the line, with its settings open', async () => {
    const { user, held } = renderHost({
      message: 'Hello there',
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    const settings = await insertConditionalText(user);
    await waitFor(() =>
      expect(held.current.message).toMatch(
        /^\{condition_\w+, select, true \{Hello there\} other \{\}\}$/,
      ),
    );
    // Its condition is written beside the text, with no rules yet.
    const [conditionId] = Object.keys(held.current.conditions);
    expect(held.current.message).toContain(
      `{${dynamicValueNameFor({ kind: 'condition', conditionId: conditionId ?? '' })}, select,`,
    );
    expect(
      within(settings).getByRole('textbox', { name: 'Show: If' }),
    ).toHaveTextContent('Hello there');
  });

  it('is taken out again, with the words that it wrapped put back, when its settings close before it has a rule', async () => {
    const { user, held } = renderHost({
      message: 'Hello there',
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await insertConditionalText(user);
    await waitFor(() =>
      expect(held.current.message).toMatch(/^\{condition_\w+, select,/),
    );

    await user.keyboard('{Escape}');
    await waitFor(() => expect(conditionalTextSettingsAreOpen()).toBe(false));
    await waitFor(() => expect(held.current.message).toBe('Hello there'));
    expect(editor).toHaveTextContent('Hello there');
    expect(editor.querySelector('[data-versions-pill]')).toBeNull();
  });

  it('taken out again is not brought back by Undo or Redo, which step through the edits made before it', async () => {
    const { user, held } = renderHost({
      message: 'Hello there',
      allowEgoRules: true,
    });
    holdTheClock();
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await user.keyboard('Oh! ');
    const typed = await waitFor(() => {
      expect(held.current.message).toContain('Oh!');
      return held.current.message;
    });
    separateInHistory();
    await insertConditionalText(user);
    await waitFor(() =>
      expect(held.current.message).toMatch(/^\{condition_\w+, select,/),
    );
    separateInHistory();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(held.current.message).toBe(typed));

    await user.click(editor);
    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(held.current.message).toBe('Hello there'));
    expect(editor.querySelector('[data-versions-pill]')).toBeNull();
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    await waitFor(() => expect(held.current.message).toBe(typed));
    expect(editor.querySelector('[data-versions-pill]')).toBeNull();
  });

  it('stays when its settings close once it has a rule', async () => {
    const { user, held } = renderHost({
      message: 'Hello there',
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await insertConditionalText(user);
    const conditionId = await waitFor(() => {
      const [written] = Object.keys(held.current.conditions);
      expect(written).toBeDefined();
      return written ?? '';
    });
    // Its first rule is saved.
    act(() => {
      held.current.setConditions({
        [conditionId]: {
          rules: [
            {
              id: 'rule-1',
              type: 'ego',
              options: { attribute: MOOD_ID, operator: 'EXISTS' },
            },
          ],
        },
      });
    });

    await user.keyboard('{Escape}');
    await waitFor(() => expect(conditionalTextSettingsAreOpen()).toBe(false));
    expect(held.current.message).toMatch(
      /^\{condition_\w+, select, true \{Hello there\} other \{\}\}$/,
    );
  });

  it('that the text already had stays when its settings close without rules, whose lack they show as a problem', async () => {
    const { user, held } = renderHost({
      message: IF_ELSE,
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(await logicPill(editor));
    const settings = await findConditionalTextSettings();
    expect(within(settings).getByText('Add at least one rule.')).toHaveClass(
      'text-destructive-ink',
    );

    await user.keyboard('{Escape}');
    await waitFor(() => expect(conditionalTextSettingsAreOpen()).toBe(false));
    expect(held.current.message).toBe(IF_ELSE);
  });

  it('just put in says that it needs a rule, but not as a problem', async () => {
    const { user } = renderHost({
      message: 'Hello there',
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    const settings = await insertConditionalText(user);
    expect(
      within(settings).getByText('Add at least one rule.'),
    ).not.toHaveClass('text-destructive-ink');
  });

  it('wraps only what is selected, which becomes its first version', async () => {
    const { user, held } = renderHost({
      message: 'Hello there',
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    // Selects “there”, the last word of the line (positions 7 to 12), as
    // jsdom cannot extend a selection from the keyboard.
    act(() => {
      editorOf(editor).commands.setTextSelection({ from: 7, to: 12 });
    });
    const settings = await insertConditionalText(user);
    await waitFor(() =>
      expect(held.current.message).toMatch(
        /^Hello \{condition_\w+, select, true \{there\} other \{\}\}$/,
      ),
    );
    expect(
      within(settings).getByRole('textbox', { name: 'Show: If' }),
    ).toHaveTextContent('there');
  });

  it('chooses by an answer where no rules can be written, wrapping the line into the first answer', async () => {
    const { user, held } = renderHost({ message: 'Hello' });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await chooseFromInsertMenu(user, LOGIC_ITEM);
    const settings = await findConditionalTextSettings();
    expect(
      within(settings).getByRole('option', { name: /^Rules/ }),
    ).toBeDisabled();
    await user.click(
      within(settings).getByRole('option', { name: /^An answer/ }),
    );
    await waitFor(() =>
      expect(held.current.message).toBe(
        `{${MOOD}, select, missing {} ${HAPPY_KEY} {Hello} ${SAD_KEY} {} other {}}`,
      ),
    );
  });

  it('writes the conditions that it creates to a codebook owner of the text', async () => {
    const { user, held, writeDefinitions } = renderHost({
      message: 'Hello',
      allowEgoRules: true,
      owner: { kind: 'codebook', entity: 'ego' },
    });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await insertConditionalText(user);
    await waitFor(() => expect(writeDefinitions).toHaveBeenCalled());
    const [conditionId] = Object.keys(held.current.conditions);
    expect(conditionId).toBeDefined();
    expect(held.current.message).toContain(
      dynamicValueNameFor({
        kind: 'condition',
        conditionId: conditionId ?? '',
      }),
    );
  });

  it('adds an “Else if” case, whose wording starts empty', async () => {
    const { user, held } = renderHost({
      message: IF_ELSE,
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(await logicPill(editor));
    const settings = await findConditionalTextSettings();
    await user.click(
      within(settings).getByRole('button', { name: 'Add case' }),
    );
    const show = await within(settings).findByRole('textbox', {
      name: 'Show: Else if',
    });
    await user.click(show);
    await user.keyboard('Is it you?');
    const added = Object.keys(held.current.conditions).find(
      (id) => id !== COND,
    );
    expect(added).toBeDefined();
    await waitFor(() =>
      expect(held.current.message).toBe(
        `{${CONDITION}, select, true {Are you happy?} other {{${dynamicValueNameFor({ kind: 'condition', conditionId: added ?? '' })}, select, true {Is it you?} other {Is this person happy?}}}}`,
      ),
    );
    expect(conditionVersionKey(added ?? '')).toBe(
      show.closest('[data-version-field]')?.getAttribute('data-version-field'),
    );
  });

  it('keeps the words of its cases, without a question, when what they depend on changes', async () => {
    const { user, held } = renderHost({
      message: IF_ELSE,
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(await logicPill(editor));
    const settings = await findConditionalTextSettings();
    const changeTo = async (kind: RegExp) => {
      await user.click(
        within(settings).getByRole('combobox', { name: /Cases depend on/ }),
      );
      await user.click(await screen.findByRole('option', { name: kind }));
    };

    await changeTo(/^An answer/);
    await waitFor(() =>
      expect(held.current.message).toBe(
        `{${MOOD}, select, missing {} ${HAPPY_KEY} {Are you happy?} ${SAD_KEY} {} other {Is this person happy?}}`,
      ),
    );
    await changeTo(/^A number/);
    await waitFor(() =>
      expect(held.current.message).toBe(
        `{${AGE}, select, missing {} other {{${AGE}, plural, one {Are you happy?} other {Is this person happy?}}}}`,
      ),
    );
    expect(screen.queryByRole('dialog', { name: 'Delete words?' })).toBeNull();
  });

  it('asks before a change to its settings deletes a case with wording', async () => {
    const { user, held } = renderHost({
      message: `{${MOOD}, select, missing {} ${HAPPY_KEY} {Glad to hear it.} other {Thanks.}}`,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(await logicPill(editor));
    const settings = await findConditionalTextSettings();
    await user.click(
      within(settings).getByRole('button', { name: 'Remove the case: Happy' }),
    );

    const confirm = await screen.findByRole('dialog', {
      name: 'Delete words?',
    });
    expect(confirm).toHaveTextContent(
      'This change removes a case that contains words. The words are deleted with it.',
    );
    await user.click(
      within(confirm).getByRole('button', { name: 'Delete words' }),
    );
    await waitFor(() =>
      expect(held.current.message).toBe(
        `{${MOOD}, select, missing {} other {Thanks.}}`,
      ),
    );
  });

  it('is deleted from its settings, asking first because it contains wording', async () => {
    const { user, held } = renderHost({
      message: `Hi ${IF_ELSE}`,
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(await logicPill(editor));
    const settings = await findConditionalTextSettings();
    await user.click(
      within(settings).getByRole('button', { name: 'Delete conditional text' }),
    );
    const confirm = await screen.findByRole('dialog', {
      name: 'Delete conditional text?',
    });
    await user.click(
      within(confirm).getByRole('button', { name: 'Delete conditional text' }),
    );
    await waitFor(() => expect(held.current.message).toBe('Hi '));
  });

  it('asks what the cases depend on as it is put in, and shows the settings of what is chosen', async () => {
    const { user, held } = renderHost({
      message: 'Hello there',
      allowEgoRules: true,
    });
    await user.click(await screen.findByRole('textbox'));
    await chooseFromInsertMenu(user, LOGIC_ITEM);

    const settings = await findConditionalTextSettings();
    const choices = within(settings).getAllByRole('option');
    expect(choices.map((choice) => choice.textContent)).toEqual([
      expect.stringMatching(/^Rules/),
      expect.stringMatching(/^An answer/),
      expect.stringMatching(/^A number/),
    ]);
    // Nothing but the question: no case can be written yet.
    expect(within(settings).queryByRole('textbox')).toBeNull();

    // The keyboard is on the first, and reaches the last.
    await waitFor(() => expect(choices[0]).toHaveFocus());
    await user.keyboard('{ArrowDown}{ArrowDown} ');
    await waitFor(() =>
      expect(held.current.message).toBe(
        `{${AGE}, select, missing {} other {{${AGE}, plural, one {Hello there} other {}}}}`,
      ),
    );
    const kind = await within(settings).findByRole('combobox', {
      name: /Cases depend on/,
    });
    expect(kind).toHaveTextContent('A number');
    await waitFor(() => expect(kind).toHaveFocus());
    // The condition of the rules that were not chosen is not kept in use.
    expect(held.current.message).not.toContain('condition_');
  });

  it.each([
    [
      'Escape',
      (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}'),
    ],
    [
      'a press elsewhere on the page',
      (user: ReturnType<typeof userEvent.setup>) => user.click(document.body),
    ],
  ])(
    'is taken out again when its settings are closed by %s before what its cases depend on is chosen',
    async (_how, close) => {
      const { user, held } = renderHost({
        message: 'Hello there',
        allowEgoRules: true,
      });
      const editor = await screen.findByRole('textbox');
      await user.click(editor);
      await chooseFromInsertMenu(user, LOGIC_ITEM);
      await findConditionalTextSettings();
      await waitFor(() =>
        expect(held.current.message).toMatch(/^\{condition_\w+, select,/),
      );

      await close(user);
      await waitFor(() => expect(held.current.message).toBe('Hello there'));
      expect(conditionalTextSettingsAreOpen()).toBe(false);

      // As if it had never been put in: Undo does not bring it back.
      await user.click(editor);
      await user.keyboard('{Control>}z{/Control}');
      expect(held.current.message).toBe('Hello there');
      expect(editor.querySelector('[data-versions-pill]')).toBeNull();
    },
  );

  it('keeps the words written in it when its settings close before it has a rule', async () => {
    const { user, held } = renderHost({
      message: 'Hello there',
      allowEgoRules: true,
    });
    await user.click(await screen.findByRole('textbox'));
    const settings = await insertConditionalText(user);
    await user.click(
      within(settings).getByRole('textbox', { name: 'Show: Otherwise' }),
    );
    await user.keyboard('Welcome');
    await waitFor(() =>
      expect(held.current.message).toContain('other {Welcome}'),
    );

    await user.keyboard('{Escape}');
    await waitFor(() => expect(conditionalTextSettingsAreOpen()).toBe(false));
    expect(held.current.message).toMatch(
      /^\{condition_\w+, select, true \{Hello there\} other \{Welcome\}\}$/,
    );
  });

  it('closes its settings when the caret is put elsewhere in the text', async () => {
    const { user, held } = renderHost({
      message: `Hi ${IF_ELSE}`,
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    const pill = await logicPill(editor);
    expect(pill).toHaveAttribute('aria-expanded', 'false');
    await user.click(pill);
    await findConditionalTextSettings();
    expect(pill).toHaveAttribute('aria-expanded', 'true');

    act(() => {
      editorOf(editor).commands.setTextSelection({ from: 2, to: 2 });
    });
    await waitFor(() => expect(conditionalTextSettingsAreOpen()).toBe(false));
    expect(pill).toHaveAttribute('aria-expanded', 'false');
    expect(held.current.message).toBe(`Hi ${IF_ELSE}`);
  });

  it('keeps its settings open, and its words, when the question about a change is cancelled', async () => {
    const message = `{${MOOD}, select, missing {} ${HAPPY_KEY} {Glad to hear it.} other {Thanks.}}`;
    const { user, held } = renderHost({ message });
    const editor = await screen.findByRole('textbox');
    await user.click(await logicPill(editor));
    const settings = await findConditionalTextSettings();
    await user.click(
      within(settings).getByRole('button', { name: 'Remove the case: Happy' }),
    );
    const confirm = await screen.findByRole('dialog', {
      name: 'Delete words?',
    });
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Delete words?' }),
      ).toBeNull(),
    );
    expect(settings).toBeInTheDocument();
    expect(held.current.message).toBe(message);
  });

  it('inside a case of other conditional text opens its settings under that case, and leaves the outer ones open', async () => {
    const nested = `{${MOOD}, select, missing {} ${HAPPY_KEY} {Glad} other {Fine}}`;
    const { user, held } = renderHost({
      message: `{${CONDITION}, select, true {Are you happy?} other {Now ${nested}}}`,
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(await logicPill(editor));
    const outer = await findConditionalTextSettings();
    const otherwise = within(outer).getByRole('textbox', {
      name: 'Show: Otherwise',
    });
    await user.click(await logicPill(otherwise));

    const all = await waitFor(() => {
      const found = screen.getAllByRole('group', CONDITIONAL_TEXT_SETTINGS);
      expect(found).toHaveLength(2);
      return found;
    });
    const [first, second] = all;
    if (first === undefined || second === undefined) throw new Error('None');
    expect(first).toContainElement(second);
    expect(otherwise.closest('[data-version-field]')?.contains(second)).toBe(
      true,
    );

    // What is written in the inner one is in the case of the outer one.
    await user.click(
      within(second).getByRole('textbox', { name: 'Show: Happy' }),
    );
    await user.keyboard('Very ');
    await waitFor(() => expect(held.current.message).toContain('{Very Glad}'));

    // Escape closes one at a time, from the inside.
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.getAllByRole('group', CONDITIONAL_TEXT_SETTINGS),
      ).toHaveLength(1),
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(conditionalTextSettingsAreOpen()).toBe(false));
  });
});

/** Today's date in the text, and in both versions of its conditional text. */
const TODAY_TWICE = `Hi {${TODAY}} {${CONDITION}, select, true {On {${TODAY}}} other {Off {${TODAY}}}}`;

describe('a pill that opens settings of its own', () => {
  it('opens the parameters of a function', async () => {
    const { user } = renderHost({
      message: `On {${TODAY}}`,
      ...SHOWS_TODAY,
    });
    const editor = await screen.findByRole('textbox');
    const pill = await waitFor(() => {
      const found = pillIn(editor, TODAY);
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    await clickPill(user, pill);
    expect(
      await screen.findByRole('dialog', { name: 'Today’s date' }),
    ).toBeInTheDocument();
  });

  it('removes a value whose pill is in the text from the text only, not from its conditional text', async () => {
    const { user, held } = renderHost({
      message: TODAY_TWICE,
      ...SHOWS_TODAY,
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    const pill = await waitFor(() => {
      const found = pillIn(editor, TODAY);
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    await clickPill(user, pill);
    const popover = await screen.findByRole('dialog', { name: 'Today’s date' });
    const remove = within(popover).getByRole('button', {
      name: 'Remove from this wording',
    });
    // It takes the pill out and deletes nothing, so it is drawn as the
    // other popovers draw it: an X, not a destructive delete button.
    expect(remove).not.toHaveAttribute('data-block-button', 'delete');
    expect(remove.querySelector('svg.lucide-x')).not.toBeNull();
    await user.click(remove);
    await waitFor(() =>
      expect(held.current.message).toBe(
        `Hi  {${CONDITION}, select, true {On {${TODAY}}} other {Off {${TODAY}}}}`,
      ),
    );
  });

  it('removes a value whose pill is in a Show field from that version only', async () => {
    const { user, held } = renderHost({
      message: TODAY_TWICE,
      ...SHOWS_TODAY,
      allowEgoRules: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(await logicPill(editor));
    const settings = await findConditionalTextSettings();
    const show = within(settings).getByRole('textbox', { name: 'Show: If' });
    const pill = await waitFor(() => {
      const found = pillIn(show, TODAY);
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    await clickPill(user, pill);
    const popover = await screen.findByRole('dialog', { name: 'Today’s date' });
    await user.click(
      within(popover).getByRole('button', { name: 'Remove from this wording' }),
    );
    // The text's own use and the other version's stay.
    await waitFor(() =>
      expect(held.current.message).toBe(
        `Hi {${TODAY}} {${CONDITION}, select, true {On } other {Off {${TODAY}}}}`,
      ),
    );
    // Found again: the field may have been drawn anew since it was opened.
    const open = screen.getByRole('group', CONDITIONAL_TEXT_SETTINGS);
    await waitFor(() =>
      expect(
        pillIn(within(open).getByRole('textbox', { name: 'Show: If' }), TODAY),
      ).toBeNull(),
    );
  });

  it.each([
    ['of the participant', NICKNAME],
    ['of the interview', TOTAL],
  ])(
    'opens the editor that the slot has for a dynamic attribute %s, and closes it',
    async (_owner, value) => {
      holdTheClock();
      const DynamicAttributeEditor = ({
        valueName,
        open,
        onOpenChange,
      }: ValueEditorProps) =>
        open && (
          <div role="dialog" aria-label="Dynamic attribute">
            {valueName}
            <button type="button" onClick={() => onOpenChange(false)}>
              Cancel
            </button>
          </div>
        );
      const { user } = renderHost({
        message: `Hello {${value}}`,
        egoDynamicAttributes: true,
        slot: { DynamicAttributeEditor },
      });
      const editor = await screen.findByRole('textbox');
      const pill = await waitFor(() => {
        const found = pillIn(editor, value);
        expect(found).not.toBeNull();
        return found as HTMLElement;
      });
      await clickPill(user, pill);
      expect(
        await screen.findByRole('dialog', { name: 'Dynamic attribute' }),
      ).toHaveTextContent(value);

      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      // The same pill opens it again. Two clicks close together are one
      // double click, which opens nothing.
      separateInHistory();
      await clickPill(user, pill);
      expect(
        await screen.findByRole('dialog', { name: 'Dynamic attribute' }),
      ).toBeInTheDocument();
    },
  );

  it('opens nothing for a dynamic attribute in a cell of the translation table', async () => {
    const source = vi.fn<WordingSource>(() => undefined);
    const { user } = renderHost({
      message: `Hello {${NICKNAME}}, {${TOTAL}}`,
      egoDynamicAttributes: true,
      ...SHOWS_TODAY,
      wrap: (editor) => (
        <WordingSlot
          source={source}
          nodeTypes={{ codebook: undefined, stages: [], stageName: () => '' }}
        >
          {editor}
        </WordingSlot>
      ),
    });
    const editor = await screen.findByRole('textbox');
    for (const value of [NICKNAME, TOTAL]) {
      const pill = await waitFor(() => {
        const found = pillIn(editor, value);
        expect(found).not.toBeNull();
        return found as HTMLElement;
      });
      await clickPill(user, pill);
      expect(screen.queryByRole('dialog')).toBeNull();
    }
    expect(source).not.toHaveBeenCalled();
  });
});
