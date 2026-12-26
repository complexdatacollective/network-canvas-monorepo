import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';

import {
  FIRST_STRONG_ISOLATE,
  POP_DIRECTIONAL_ISOLATE,
} from '@codaco/app-i18n/messages';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { buttonPaint, TRANSPARENT } from '../../testing/buttonPaint.ts';
import {
  CONTENT_LABEL,
  INFORMATION_STAGE,
  pageContentField,
  seedPageWithLogic,
  selectConditionalSection,
  SHOWN_WHEN_MET,
} from '../../testing/dynamicTextStories.tsx';
import { FieldStoryHost } from '../../testing/FieldStoryHost.tsx';
import type { InMemoryHost } from '../../testing/host/createInMemoryHost.ts';

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Conditional section',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A conditional section: content of a page that is shown only in some cases. At rest it is a line that branches to each case, with a caption that says when the case applies. While it is selected, or the caret is in it, it shows its settings in place.',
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

/** At rest, each case has a caption that says when it is shown. */
export const ABlockOfThePage: Story = {
  args: { seedEdit: seedPageWithLogic },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await waitFor(async () => {
      await expect(
        editor.querySelectorAll('[data-section-case-view]'),
      ).toHaveLength(2);
    });
    const frame = editor.querySelector<HTMLElement>(
      '[data-conditional-section-view]',
    );
    await expect(frame).toHaveTextContent('If ego_name has an answer');
    await expect(frame).toHaveTextContent('Otherwise');
    await expect(frame).toHaveTextContent(SHOWN_WHEN_MET);
    await expect(
      canvas.queryByRole('group', { name: 'Conditional section settings' }),
    ).toBeNull();
  },
};

const SETTINGS = sectionId({ kind: 'settings' });
const EGO_CODEBOOK = sectionId({ kind: 'codebookEgo' });

/** A number attribute of the participant, for a section with a case for each number form. */
const CHILDREN = testId('story/ego/children');

/**
 * A protocol whose default language, and so the editing language, is
 * Arabic, with a page written in Arabic that contains a conditional
 * section with content for each number form of the participant's number of children.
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
 * Whether `mark` (an ellipsis) in `element`'s text is drawn to the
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
 * Arabic text is edited right to left, while the captions of a section and
 * its settings are in the interface's language, English. They are drawn left
 * to right, so that the ellipsis at the end of a list of numbers stays at the
 * end of the English words.
 */
export const CaptionsInTheInterfaceLanguage: Story = {
  args: { seedEdit: seedArabicPageWithNumberForms },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await expect(editor.closest('[dir]')).toHaveAttribute('dir', 'rtl');
    const listed = await waitFor(() => {
      const found = Array.from(
        editor.querySelectorAll('[data-logic-caption]'),
      ).find((caption) => caption.textContent?.endsWith('…'));
      if (found === undefined) throw new Error('No case for a list of numbers');
      return found;
    });
    await expectDrawnAfterThePrecedingCharacter(listed, '…');

    await selectConditionalSection(canvasElement);
    const addForms = await canvas.findByRole('button', {
      name: /^Add a case for each number form of/,
    });
    await expect(addForms.closest('[dir]')).toHaveAttribute('dir', 'ltr');
    // It is drawn as “Add case” is, at the start of the row, with the button
    // that deletes the section at the end, though that is on a line of its own.
    const paint = buttonPaint(addForms);
    await expect(paint.colour).toBe(paint.token('primary'));
    await expect(paint.background).not.toBe(TRANSPARENT);
    const footer = addForms
      .closest('[data-logic-footer]')
      ?.getBoundingClientRect();
    const remove = canvas
      .getByRole('button', { name: 'Delete conditional section' })
      .getBoundingClientRect();
    const add = addForms.getBoundingClientRect();
    await expect(add.left).toBe(footer?.left);
    await expect(remove.top).toBeGreaterThanOrEqual(add.bottom);
    await expect(remove.right).toBeCloseTo(footer?.right ?? 0, 0);
  },
};

/** A categorical attribute of the participant, for a section with rules. */
const CONTACT = testId('story/ego/contact');
const CONTACT_DAILY = 'daily';
/** The label of one of its options, in Arabic, ending in a full stop. */
const IN_PERSON_DAILY = 'شخصيا، كل يوم.';
const SEEN_DAILY = testId('story/condition/seen-daily');

/**
 * A protocol in Arabic, as above, whose page contains a conditional section with
 * one case for when the participant's contact includes the option above,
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
 * The label of a case with rules is in the interface's language,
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
        editor.querySelectorAll('[data-section-case-view]'),
        (sectionCase) => sectionCase.querySelector('[contenteditable="false"]'),
      ).find((candidate) => candidate?.textContent?.startsWith('If '));
      // Until the protocol is read, the rule names the attribute by its id.
      if (found?.textContent?.includes('contact') !== true) {
        throw new Error('No case with its rules yet');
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
