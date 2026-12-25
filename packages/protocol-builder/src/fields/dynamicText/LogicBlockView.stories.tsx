import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import {
  FIRST_STRONG_ISOLATE,
  POP_DIRECTIONAL_ISOLATE,
} from '@codaco/app-i18n/messages';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import {
  CONTENT_LABEL,
  INFORMATION_STAGE,
  pageContentField,
  seedPageWithLogic,
  SHOWN_WHEN_MET,
} from '../../testing/dynamicTextStories.tsx';
import { FieldStoryHost } from '../../testing/FieldStoryHost.tsx';
import type { InMemoryHost } from '../../testing/host/createInMemoryHost.ts';
import { chooseFromInsertMenu } from '../../testing/insertMenuStories.ts';

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Logic block',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Content of a page that is shown only in some cases. The frame names its logic and has a part for each case, labelled with the rules or the answer for which that part is shown; the last part is shown otherwise.',
      },
    },
  },
  args: {
    stageId: INFORMATION_STAGE,
    sectionTitle: 'Content',
    children: pageContentField,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Each part of the block is labelled with the case in which it is shown. */
export const ABlockOfThePage: Story = {
  args: { seedEdit: seedPageWithLogic },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await waitFor(async () => {
      await expect(
        editor.querySelectorAll('[data-logic-branch-view]'),
      ).toHaveLength(2);
    });
    const frame = editor.querySelector<HTMLElement>('[data-logic-block-view]');
    await expect(frame).toHaveTextContent(/If: .*ego_name/);
    await expect(frame).toHaveTextContent('Otherwise');
    await expect(frame).toHaveTextContent(SHOWN_WHEN_MET);
  },
};

const SETTINGS = sectionId({ kind: 'settings' });
const EGO_CODEBOOK = sectionId({ kind: 'codebookEgo' });

/** A number attribute of the participant, for a block with number forms. */
const CHILDREN = testId('story/ego/children');

/**
 * A protocol whose default language, and so the editing language, is
 * Arabic, with a page written in Arabic that contains a logic block with
 * content for each number form of the participant's number of children.
 */
const seedArabicPageWithNumberForms = (host: InMemoryHost) => {
  host.store.applyAsCollaborator(SETTINGS, {
    ...host.store.read(SETTINGS).document,
    localization: { defaultLocale: 'ar', locales: ['ar', 'en-US'] },
  });
  const ego = host.store.read(EGO_CODEBOOK).document;
  host.store.applyAsCollaborator(EGO_CODEBOOK, {
    ...ego,
    variables: {
      ...(ego.variables as Record<string, unknown>),
      [CHILDREN]: { name: 'children', type: 'number', component: 'Number' },
    },
  });
  const children = dynamicValueNameFor({
    kind: 'attribute',
    role: 'ego',
    variableId: CHILDREN,
  });
  const page = sectionId({ kind: 'stage', stageId: INFORMATION_STAGE });
  host.store.applyAsCollaborator(page, {
    ...host.store.read(page).document,
    content: {
      ar: [
        'مرحبا بكم في الدراسة.',
        '',
        `{${children}, select, missing {} other {{${children}, plural, one {لديك طفل واحد.} few {لديك بعض الأطفال.} other {لديك أطفال.}}}}`,
      ].join('\n'),
    },
  });
};

/**
 * Each character of `element`'s own text, outside its attribute pills, with
 * the text node and offset where it is.
 */
const charactersOf = (element: Element) => {
  const characters: { text: Text; offset: number; character: string }[] = [];
  const walker = element.ownerDocument.createTreeWalker(
    element,
    NodeFilter.SHOW_TEXT,
  );
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node as Text;
    if (text.parentElement?.closest('[data-variable-pill-size]')) continue;
    for (let offset = 0; offset < text.data.length; offset += 1) {
      characters.push({ text, offset, character: text.data.charAt(offset) });
    }
  }
  return characters;
};

/** Where the character at `offset` in `text` is drawn. */
const drawnAt = (text: Text, offset: number) => {
  const range = text.ownerDocument.createRange();
  range.setStart(text, offset);
  range.setEnd(text, offset + 1);
  return range.getBoundingClientRect();
};

/**
 * Whether `mark` (a colon, an ellipsis) in `element`'s text is drawn to the
 * right of the character before it, as English text draws it, and not at
 * the other end of the line.
 */
const expectDrawnAfterThePrecedingCharacter = async (
  element: Element,
  mark: string,
) => {
  const characters = charactersOf(element);
  const at = characters.findIndex(({ character }) => character === mark);
  await expect(at).toBeGreaterThan(0);
  const before = characters
    .slice(0, at)
    .findLast(({ character }) => character.trim() !== '');
  if (before === undefined) throw new Error(`Nothing before "${mark}"`);
  const marked = characters[at];
  if (marked === undefined) throw new Error(`No "${mark}"`);
  await expect(drawnAt(marked.text, marked.offset).left).toBeGreaterThanOrEqual(
    drawnAt(before.text, before.offset).right - 1,
  );
};

/**
 * Arabic text is edited right to left, while the logic block's heading, the
 * labels of its versions and its button are in the interface's language,
 * English. They are drawn left to right, so that the colon after the name
 * of the logic, and the ellipsis at the end of a list of numbers, stay at
 * the end of the English words.
 */
export const HeadingInTheInterfaceLanguage: Story = {
  args: { seedEdit: seedArabicPageWithNumberForms },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await expect(editor.closest('[dir]')).toHaveAttribute('dir', 'rtl');
    const heading = await waitFor(() => {
      const found = editor.querySelector('[data-logic-block-heading]');
      if (found?.querySelector('[data-variable-pill-size]') == null) {
        throw new Error('No heading with its attribute yet');
      }
      return found;
    });
    await expect(heading).toHaveTextContent(
      /Content for singular or plural numbers: ?children/,
    );
    await expectDrawnAfterThePrecedingCharacter(heading, ':');

    const labels = Array.from(
      editor.querySelectorAll('[data-logic-branch-view]'),
      (branch) => branch.querySelector('[contenteditable="false"]'),
    );
    const listed = labels.find((label) => label?.textContent?.endsWith('…'));
    if (listed == null) throw new Error('No version for a list of numbers');
    await expectDrawnAfterThePrecedingCharacter(listed, '…');

    const addForms = canvas.getByRole('button', {
      name: /^Add a version for each number form of/,
    });
    await expect(addForms.closest('[dir]')).toHaveAttribute('dir', 'ltr');
  },
};

/** A categorical attribute of the participant, for a block with rules. */
const CONTACT = testId('story/ego/contact');
const CONTACT_DAILY = 'daily';
/** The label of one of its options, in Arabic, ending in a full stop. */
const IN_PERSON_DAILY = 'شخصيا، كل يوم.';
const SEEN_DAILY = testId('story/condition/seen-daily');

/**
 * A protocol in Arabic, as above, whose page contains a logic block with
 * one version for when the participant's contact includes the option above,
 * and one for otherwise.
 */
const seedArabicPageWithRules = (host: InMemoryHost) => {
  host.store.applyAsCollaborator(SETTINGS, {
    ...host.store.read(SETTINGS).document,
    localization: { defaultLocale: 'ar', locales: ['ar', 'en-US'] },
  });
  const ego = host.store.read(EGO_CODEBOOK).document;
  host.store.applyAsCollaborator(EGO_CODEBOOK, {
    ...ego,
    variables: {
      ...(ego.variables as Record<string, unknown>),
      [CONTACT]: {
        name: 'contact',
        type: 'categorical',
        component: 'CheckboxGroup',
        options: [
          {
            id: testId('story/option/contact/daily'),
            label: { ar: IN_PERSON_DAILY },
            value: CONTACT_DAILY,
          },
          {
            id: testId('story/option/contact/sometimes'),
            label: { ar: 'أحيانا' },
            value: 'sometimes',
          },
        ],
      },
    },
  });
  const seenDaily = dynamicValueNameFor({
    kind: 'condition',
    conditionId: SEEN_DAILY,
  });
  const page = sectionId({ kind: 'stage', stageId: INFORMATION_STAGE });
  host.store.applyAsCollaborator(page, {
    ...host.store.read(page).document,
    content: {
      ar: `{${seenDaily}, select, true {نراك كل يوم.} other {شكرا لك.}}`,
    },
    conditions: {
      [SEEN_DAILY]: {
        rules: [
          {
            id: testId('story/rule/seen-daily'),
            type: 'ego',
            options: {
              attribute: CONTACT,
              operator: 'INCLUDES',
              value: [CONTACT_DAILY],
            },
          },
        ],
      },
    },
  });
};

/**
 * The label of a version with rules is in the interface's language,
 * English, and the option label in it is in the protocol's language,
 * Arabic. The option label is isolated from the English words, so its full
 * stop is drawn at the end of the Arabic words, on their left, and not
 * after them on the right.
 */
export const RulesInTheInterfaceLanguage: Story = {
  args: { seedEdit: seedArabicPageWithRules },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await expect(editor.closest('[dir]')).toHaveAttribute('dir', 'rtl');
    const label = await waitFor(() => {
      const found = Array.from(
        editor.querySelectorAll('[data-logic-branch-view]'),
        (branch) => branch.querySelector('[contenteditable="false"]'),
      ).find((candidate) => candidate?.textContent?.startsWith('If:'));
      // Until the protocol is read, the rule names the attribute by its id.
      if (found?.textContent?.includes('contact') !== true) {
        throw new Error('No version with its rules yet');
      }
      return found;
    });
    // The label says its own language and direction.
    await expect(label.querySelector('[dir]')).toHaveAttribute('dir', 'ltr');
    await expect(label.textContent).toContain(
      `${FIRST_STRONG_ISOLATE}${IN_PERSON_DAILY}${POP_DIRECTIONAL_ISOLATE}`,
    );

    const characters = charactersOf(label);
    const stop = characters.findLastIndex(({ character }) => character === '.');
    const stopAt = characters[stop];
    const before = characters[stop - 1];
    if (stopAt === undefined || before === undefined) {
      throw new Error('No full stop after the option label');
    }
    await expect(before.character).toBe('م');
    await expect(drawnAt(stopAt.text, stopAt.offset).right).toBeLessThanOrEqual(
      drawnAt(before.text, before.offset).left + 1,
    );
  },
};

/**
 * A logic block put in from the Insert menu opens its settings at once, with one
 * part for when its rules are met and one for otherwise. "Add new rule" in
 * the settings opens the rule editor over them, whether it is pressed with
 * Enter or with a click: the settings stay open behind it, the new block
 * stays in the text, and the editor is the same editor throughout.
 *
 * (After the play function, the mirror check draws the story afresh in each
 * direction, which puts a new editor in place of this one. That is the check,
 * not the editor.)
 */
export const PutInFromTheToolbar: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await userEvent.click(editor);
    await chooseFromInsertMenu(canvasElement, /^Logic block/);

    const settings = await body.findByRole('group', {
      name: 'Logic block settings',
    });
    await expect(within(settings).getByText('Logic')).toBeVisible();
    await waitFor(async () => {
      await expect(editor).toHaveTextContent('Otherwise');
    });
    await expect(
      editor.querySelectorAll('[data-logic-branch-view]').length,
    ).toBeGreaterThanOrEqual(2);

    const addRule = within(settings).getByRole('button', {
      name: 'Add new rule',
    });
    const pressings = [
      async () => {
        addRule.focus();
        await userEvent.keyboard('{Enter}');
      },
      () => userEvent.click(addRule),
    ];
    for (const press of pressings) {
      await press();
      const rules = await body.findByRole('dialog', {
        name: 'Construct a Rule',
      });
      await expect(rules).toBeVisible();
      await expect(
        body.getByRole('group', { name: 'Logic block settings' }),
      ).toBe(settings);
      await expect(
        // Hidden from assistive technology while the rule editor is open.
        await canvas.findByRole('textbox', {
          name: CONTENT_LABEL,
          hidden: true,
        }),
      ).toBe(editor);
      await expect(
        editor.querySelectorAll('[data-logic-block-view]'),
      ).toHaveLength(1);

      await userEvent.click(
        within(rules).getByRole('button', { name: 'Cancel' }),
      );
      await waitFor(() =>
        expect(
          body.queryByRole('dialog', { name: 'Construct a Rule' }),
        ).toBeNull(),
      );
      await expect(settings).toBeInTheDocument();
    }
  },
};
