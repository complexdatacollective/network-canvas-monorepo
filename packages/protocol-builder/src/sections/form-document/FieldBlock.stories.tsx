import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { fieldBlockMarkdown } from '@codaco/protocol-validation';

import { alterFormStageEditor } from '../../editors/alter-form/AlterFormStageEditor.ts';
import StageEditor from '../../StageEditor.tsx';
import {
  fixtureVariableId,
  loadFixtureStage,
} from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';
import { testId } from '../../testing/testId.ts';

const RELATIONSHIP = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'relationship_to_ego',
);
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');
const RELATIONSHIP_FIELD = testId('story/field-block/relationship');
const AGE_FIELD = testId('story/field-block/age');

const LONG_PARAGRAPH =
  'Before the questions about this person, a few words about how the answers are used: they stay with the study, and nobody outside it sees them. Take as long as you need over each one.';

/** Paragraphs numbered from `from`, to make the form long. */
const paragraphs = (from: number, count: number) =>
  Array.from(
    { length: count },
    (_, index) => `Paragraph ${from + index}. ${LONG_PARAGRAPH}`,
  );

/**
 * A long alter form: many paragraphs, then the two fields, then more
 * paragraphs, so that a field put in near its end can still stand in the
 * middle of the page.
 */
const LONG_FORM = {
  type: 'AlterForm' as const,
  fields: {
    ...loadFixtureStage('alter-form-1').fields,
    form: {
      content: {
        'en-US': [
          ...paragraphs(1, 4),
          fieldBlockMarkdown(RELATIONSHIP_FIELD),
          fieldBlockMarkdown(AGE_FIELD),
          ...paragraphs(5, 24),
        ].join('\n\n'),
      },
      fields: [
        {
          id: RELATIONSHIP_FIELD,
          variable: RELATIONSHIP,
          prompt: { 'en-US': 'How do you know this person?' },
        },
        {
          id: AGE_FIELD,
          variable: AGE,
          prompt: { 'en-US': 'How old is this person?' },
        },
      ],
    },
  },
};

const meta = {
  title: 'Protocol Builder/Sections/Form/Field block',
  component: StageEditorStoryHost,
  args: {
    stageId: testId('story/field-block-form'),
    stage: LONG_FORM,
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={alterFormStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A field of a form, drawn in a grey box. At the top of the box are the attribute’s pill, which opens the field’s settings, and the settings and delete buttons, which show while the pointer is over the field or the field is selected. A selected field has a ring outside its box. A field put in from the toolbar is scrolled to the middle of the page, and its list of attributes opens under its own pill.',
      },
    },
  },
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

const formEditor = (canvasElement: HTMLElement) =>
  within(canvasElement).findByRole('textbox', { name: 'Form content' });

/** The block of the field `fieldId`. */
const fieldBlock = (editor: HTMLElement, fieldId: string): HTMLElement => {
  const block = editor.querySelector<HTMLElement>(
    `[data-field-id="${fieldId}"]`,
  );
  if (block === null) throw new Error(`No field "${fieldId}"`);
  return block;
};

/**
 * What scrolls `element` vertically, and the part of the window it shows:
 * the nearest ancestor that scrolls, or else the window.
 */
const scrollerOf = (element: Element) => {
  for (
    let ancestor = element.parentElement;
    ancestor !== null;
    ancestor = ancestor.parentElement
  ) {
    const { overflowY } = getComputedStyle(ancestor);
    if (
      /(auto|scroll)/.test(overflowY) &&
      ancestor.scrollHeight > ancestor.clientHeight
    ) {
      const { top, height } = ancestor.getBoundingClientRect();
      return {
        top: () => ancestor.scrollTop,
        atEnd: () =>
          ancestor.scrollTop + ancestor.clientHeight >=
          ancestor.scrollHeight - 1,
        middle: top + height / 2,
        scrollToTop: () => ancestor.scrollTo({ top: 0, behavior: 'instant' }),
      };
    }
  }
  const page = element.ownerDocument.scrollingElement;
  const view = element.ownerDocument.defaultView;
  if (page === null || view === null) throw new Error('Nothing scrolls');
  return {
    top: () => page.scrollTop,
    atEnd: () => page.scrollTop + view.innerHeight >= page.scrollHeight - 1,
    middle: view.innerHeight / 2,
    scrollToTop: () => view.scrollTo({ top: 0, behavior: 'instant' }),
  };
};

/** Moves the pointer over `element`, as the editor hears a mouse. */
const pointAt = (element: Element) => {
  const box = element.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const target = element.ownerDocument.elementFromPoint(x, y) ?? element;
  target.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      clientX: x,
      clientY: y,
      pointerType: 'mouse',
    }),
  );
};

/**
 * The settings and delete buttons of a field, after its attribute's pill in
 * its actions row. Found by place: while they are not shown, their names
 * (drawn as text that is not shown) are empty.
 */
const actionsOf = (block: HTMLElement) => {
  const buttons = [
    ...block.querySelectorAll<HTMLElement>(
      '[data-block-actions] > :last-child button',
    ),
  ];
  const [settings, remove] = buttons;
  if (buttons.length !== 2 || settings === undefined || remove === undefined)
    throw new Error(`${buttons.length} buttons after the pill`);
  return { settings, remove };
};

const isVisible = (element: Element) =>
  getComputedStyle(element).visibility === 'visible';

/**
 * The Field button, pressed with the caret near the end of a long form, below
 * what the page shows: the new field is scrolled to the middle of the page
 * (or as far as the page goes), and its list of attributes opens under its
 * own "Choose an attribute" pill, aligned to the pill's start. The list's
 * search box takes focus without cutting the scroll short.
 */
export const PutInNearTheEnd: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const page = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);
    const lines = editor.querySelectorAll<HTMLElement>(':scope > p');
    const target = lines[lines.length - 12];
    if (target === undefined) throw new Error('No paragraph');
    // The caret at the end of a paragraph near the end of the form.
    await userEvent.click(target);
    const range = target.ownerDocument.createRange();
    range.selectNodeContents(target);
    range.collapse(false);
    const selection = target.ownerDocument.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    await userEvent.keyboard('!');
    await waitFor(() => expect(target.textContent?.endsWith('!')).toBe(true));
    const scroller = scrollerOf(editor);
    scroller.scrollToTop();
    await expect(target.getBoundingClientRect().top).toBeGreaterThan(
      scroller.middle * 2,
    );

    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Field' }),
    );
    const list = await page.findByRole('dialog', {
      name: 'Attribute of the new field',
    });
    const fieldId = list.getAttribute('data-field-insert-picker') ?? '';
    const block = fieldBlock(editor, fieldId);
    const pill = within(block).getByRole('button', {
      name: 'Choose an attribute',
    });
    await expect(pill).toHaveAttribute('aria-expanded', 'true');

    let lastTop: number | undefined;
    await waitFor(
      () => {
        // Still: the scroll has stopped.
        const now = scroller.top();
        const still = lastTop === now;
        lastTop = now;
        expect(still).toBe(true);
        const box = block.getBoundingClientRect();
        const centred =
          Math.abs(box.top + box.height / 2 - scroller.middle) <= 2;
        expect(centred || scroller.atEnd()).toBe(true);
        // Under the pill, from its start.
        const anchor = pill.getBoundingClientRect();
        const drawn = list.getBoundingClientRect();
        expect(drawn.top).toBeGreaterThan(anchor.bottom);
        expect(Math.abs(drawn.left - anchor.left)).toBeLessThanOrEqual(4);
        // Made to fit the room there, not cut off by the window.
        expect(drawn.bottom).toBeLessThanOrEqual(window.innerHeight);
      },
      { timeout: 5000 },
    );
    // The search box has the keyboard.
    await expect(within(list).getByRole('combobox')).toHaveFocus();
  },
};

/**
 * The settings and delete buttons of a field are not shown until the pointer
 * is over the field, and are shown while it is selected. The field's box
 * stays as it is under the pointer. The attribute's pill opens the field's
 * settings.
 */
export const ActionsOfAField: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const page = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);
    const block = fieldBlock(editor, RELATIONSHIP_FIELD);
    block.scrollIntoView({ block: 'center' });
    const { settings, remove } = actionsOf(block);
    const border = getComputedStyle(block).borderTopColor;
    await expect(isVisible(settings)).toBe(false);
    await expect(isVisible(remove)).toBe(false);

    pointAt(block);
    await waitFor(() => expect(isVisible(settings)).toBe(true));
    await expect(isVisible(remove)).toBe(true);
    await expect(settings).toHaveAccessibleName('Field settings');
    await expect(remove).toHaveAccessibleName('Delete field');
    await expect(getComputedStyle(block).borderTopColor).toBe(border);

    // Selected (Escape from its question), with the pointer elsewhere.
    const question = block.querySelector('[data-field-label]');
    if (question === null) throw new Error('No question');
    await userEvent.click(question);
    await userEvent.keyboard('{Escape}');
    const elsewhere = editor.querySelector(':scope > p');
    if (elsewhere === null) throw new Error('No paragraph');
    pointAt(elsewhere);
    await waitFor(() =>
      expect(getComputedStyle(block).outlineStyle).toBe('solid'),
    );
    await expect(isVisible(settings)).toBe(true);

    // The attribute's pill opens the settings.
    const attributePill = block.querySelector('[data-attribute-pill]');
    if (attributePill === null) throw new Error('No attribute pill');
    await userEvent.click(attributePill);
    await page.findByRole('dialog', { name: 'Field settings' });
  },
};
