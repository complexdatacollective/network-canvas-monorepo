import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { fieldBlockMarkdown } from '@codaco/protocol-validation';

import { alterFormStageEditor } from '../../editors/alter-form/AlterFormStageEditor.ts';
import {
  hostBarsStyle,
  SETTINGS_MARGIN,
} from '../../fields/assetBlocks/settingsPlacement.ts';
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
// A field whose attribute was deleted from the codebook: its pill opens the
// attribute list, to choose another.
const DELETED_FIELD = testId('story/field-block/deleted');

const LONG_PARAGRAPH =
  'Before the questions about this person, a few words about how the answers are used: they stay with the study, and nobody outside it sees them. Take as long as you need over each one.';

/** Paragraphs numbered from `from`, to make the form long. */
const paragraphs = (from: number, count: number) =>
  Array.from(
    { length: count },
    (_, index) => `Paragraph ${from + index}. ${LONG_PARAGRAPH}`,
  );

/**
 * A long alter form: many paragraphs, then two fields, then more paragraphs
 * with a field whose attribute was deleted among them, so that a field put
 * in near its end can still stand in the middle of the page.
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
          ...paragraphs(5, 8),
          fieldBlockMarkdown(DELETED_FIELD),
          ...paragraphs(13, 16),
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
        {
          id: DELETED_FIELD,
          variable: testId('story/field-block/deleted-attribute'),
          prompt: { 'en-US': 'Where does this person live?' },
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
          'A field of a form, drawn in a grey box. At the top of the box are the attribute’s pill, which opens the field’s settings, and the settings and delete buttons, which show while the pointer is over the field or the field is selected. A selected field has a ring outside its box. A field put in from the toolbar is scrolled to the middle of the page, and its list of attributes opens under its own pill. If the list does not fit under the field, the page scrolls further and moves the field up, until the list fits or the field reaches the top of the visible part of the page.',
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
        bottom: Math.min(top + height, window.innerHeight),
        scrollBy: (by: number) =>
          ancestor.scrollBy({ top: by, behavior: 'instant' }),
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
    bottom: view.innerHeight,
    scrollBy: (by: number) => view.scrollBy({ top: by, behavior: 'instant' }),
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
 * (or as far as the page goes), and its list of attributes, opened from its
 * own "Choose an attribute" pill, opens under the field, aligned to the
 * pill's start, where it stays while the page scrolls. It never covers the
 * field. The list's search box takes focus without cutting the scroll
 * short.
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
    // Every frame while the page scrolls: the list is never above the
    // field, and never over it.
    let watching = true;
    let notUnderTheField = 0;
    const watch = () => {
      if (!watching) return;
      if (
        list.getBoundingClientRect().top < block.getBoundingClientRect().bottom
      ) {
        notUnderTheField += 1;
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);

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
        // Under the field, from the start of its pill.
        const anchor = pill.getBoundingClientRect();
        const drawn = list.getBoundingClientRect();
        expect(drawn.top).toBeGreaterThan(box.bottom);
        expect(Math.abs(drawn.left - anchor.left)).toBeLessThanOrEqual(4);
        // Made to fit the room there, not cut off by the window.
        expect(drawn.bottom).toBeLessThanOrEqual(window.innerHeight);
      },
      { timeout: 5000 },
    );
    watching = false;
    await expect(notUnderTheField).toBe(0);
    // The search box has the keyboard.
    await expect(within(list).getByRole('combobox')).toHaveFocus();
  },
};

/** How tall the bar above the page is in `PutInUnderABanner`. */
const BANNER_HEIGHT = 95;

/**
 * As `PutInNearTheEnd`, in an app that draws a banner above the page, which
 * scrolls in a box of its own under it, as Architect's stage editor does.
 * While the page scrolls, a strip of buttons in the banner scrolls along
 * its own line, and its scroll ends first. The list stays under the field
 * throughout, and once the page has stopped it is still under the field,
 * inside the box the page scrolls in: never over the banner, however much
 * more room there is above the field in the window.
 */
export const PutInUnderABanner: Story = {
  decorators: [
    (Story) => (
      <div className="flex h-dvh flex-col">
        <div
          className="bg-primary flex shrink-0 items-center overflow-x-auto"
          style={{ height: BANNER_HEIGHT }}
          data-story-banner=""
        >
          <div className="w-[300vw] shrink-0" />
        </div>
        <div className="relative min-h-0 flex-1 overflow-y-auto">
          <Story />
        </div>
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const page = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);
    const banner = canvasElement.ownerDocument.querySelector<HTMLElement>(
      '[data-story-banner]',
    );
    if (banner === null) throw new Error('No banner');
    const lines = editor.querySelectorAll<HTMLElement>(':scope > p');
    const target = lines[lines.length - 12];
    if (target === undefined) throw new Error('No paragraph');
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
    // Every frame while the page scrolls: the list is under the field, and
    // below the banner.
    let watching = true;
    let misplaced = 0;
    const startedAt = pill.getBoundingClientRect().top;
    let stripScrolled = false;
    const watch = () => {
      if (!watching) return;
      const drawn = list.getBoundingClientRect();
      if (
        drawn.top < block.getBoundingClientRect().bottom ||
        drawn.top < BANNER_HEIGHT
      ) {
        misplaced += 1;
      }
      // Once the page has begun to scroll, the strip in the banner scrolls
      // too, and its scroll ends at once.
      if (
        !stripScrolled &&
        Math.abs(pill.getBoundingClientRect().top - startedAt) >= 1
      ) {
        stripScrolled = true;
        banner.scrollBy({ left: 60, behavior: 'instant' });
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);

    let lastTop: number | undefined;
    await waitFor(
      () => {
        const now = scroller.top();
        const still = lastTop === now;
        lastTop = now;
        expect(still).toBe(true);
        const box = block.getBoundingClientRect();
        const centred =
          Math.abs(box.top + box.height / 2 - scroller.middle) <= 2;
        expect(centred || scroller.atEnd()).toBe(true);
        const drawn = list.getBoundingClientRect();
        expect(drawn.top).toBeGreaterThan(box.bottom);
        expect(drawn.bottom).toBeLessThanOrEqual(window.innerHeight);
      },
      { timeout: 5000 },
    );
    // A little longer: nothing moves it once the page has stopped.
    await new Promise((settled) => {
      requestAnimationFrame(() => requestAnimationFrame(settled));
    });
    watching = false;
    await expect(stripScrolled).toBe(true);
    await expect(banner.scrollLeft).toBeGreaterThan(0);
    await expect(misplaced).toBe(0);
  },
};

/** How tall the bar over the bottom of the page is in `PutInAboveABar`. */
const BOTTOM_BAR_HEIGHT = 76;

/** Whether `row` is drawn whole, inside every box in `list` that clips it. */
const drawnWhole = (row: Element, list: Element) => {
  const box = row.getBoundingClientRect();
  for (
    let around = row.parentElement;
    around !== null && around !== list.parentElement;
    around = around.parentElement
  ) {
    if (getComputedStyle(around).overflowY === 'visible') continue;
    const clip = around.getBoundingClientRect();
    if (box.top < clip.top - 1 || box.bottom > clip.bottom + 1) return false;
  }
  return box.height > 0;
};

/**
 * As `PutInNearTheEnd`, in a short page with a bar of the host's over its
 * bottom (as Architect's action bar is), where the room under a field shown
 * in the middle of the page is too small for its list of attributes. Once
 * the field is shown, the page scrolls on so that the list fits under it,
 * as far as the field's top stays in sight: its attributes can be seen, and
 * the list still never covers the field.
 */
export const PutInAboveABar: Story = {
  decorators: [
    (Story) => (
      <div
        className="relative overflow-y-auto"
        style={{
          height: 640,
          ...hostBarsStyle({ top: '0px', bottom: `${BOTTOM_BAR_HEIGHT}px` }),
        }}
      >
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const page = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);
    const lines = editor.querySelectorAll<HTMLElement>(':scope > p');
    const target = lines[lines.length - 12];
    if (target === undefined) throw new Error('No paragraph');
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

    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Field' }),
    );
    const list = await page.findByRole('dialog', {
      name: 'Attribute of the new field',
    });
    const block = fieldBlock(
      editor,
      list.getAttribute('data-field-insert-picker') ?? '',
    );
    const room = scroller.bottom - BOTTOM_BAR_HEIGHT;

    let lastTop: number | undefined;
    await waitFor(
      () => {
        const now = scroller.top();
        const still = lastTop === now;
        lastTop = now;
        expect(still).toBe(true);
        const box = block.getBoundingClientRect();
        const drawn = list.getBoundingClientRect();
        // Under the field, never over it, and clear of the bar.
        expect(drawn.top).toBeGreaterThan(box.bottom);
        expect(drawn.bottom).toBeLessThanOrEqual(room);
        // The whole field is still in sight.
        expect(box.top).toBeGreaterThanOrEqual(0);
        // Its attributes are drawn, and not only its search box: all of
        // them, or as many as fit with the field moved up to the top of the
        // page (`SETTINGS_MARGIN` in from it).
        const options = within(list).getAllByRole('option');
        const shown = options.filter((option) => drawnWhole(option, list));
        expect(shown.length).toBeGreaterThanOrEqual(2);
        expect(
          shown.length === options.length ||
            Math.abs(box.top - SETTINGS_MARGIN) <= 1,
        ).toBe(true);
      },
      { timeout: 5000 },
    );
  },
};

/**
 * The list of attributes opened from the pill of a field that is not
 * scrolled anywhere first (here, a field whose attribute was deleted), with
 * the pill near the bottom of the window: the list opens above the field,
 * where there is room for it, and its attributes can be seen and chosen.
 */
export const PillNearTheBottom: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const page = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);
    const block = fieldBlock(editor, DELETED_FIELD);
    const pill = await within(block).findByRole('button', {
      name: 'Deleted attribute',
    });
    // The pill 140 pixels above the bottom of what the page shows.
    const scroller = scrollerOf(editor);
    scroller.scrollBy(
      pill.getBoundingClientRect().bottom - (scroller.bottom - 140),
    );
    await waitFor(() =>
      expect(
        Math.abs(pill.getBoundingClientRect().bottom - (scroller.bottom - 140)),
      ).toBeLessThanOrEqual(1),
    );

    await userEvent.click(pill);
    const list = await page.findByRole('dialog', {
      name: 'Attribute of the field',
    });
    await waitFor(() => {
      const drawn = list.getBoundingClientRect();
      // Above the field, from the start of its pill, inside the window.
      expect(drawn.bottom).toBeLessThanOrEqual(
        block.getBoundingClientRect().top,
      );
      expect(
        Math.abs(drawn.left - pill.getBoundingClientRect().left),
      ).toBeLessThanOrEqual(4);
      expect(drawn.top).toBeGreaterThanOrEqual(0);
      // Its attributes are drawn whole inside it, and not only its search box.
      const shown = within(list)
        .getAllByRole('option')
        .filter((option) => {
          const row = option.getBoundingClientRect();
          return row.top >= drawn.top && row.bottom <= drawn.bottom;
        });
      expect(shown.length).toBeGreaterThanOrEqual(3);
    });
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

const DRAFT_FIELD = testId('story/field-block/draft');

/** Whether `element` lays out its children side by side, as a flex row. */
const isRow = (element: Element) => {
  const style = getComputedStyle(element);
  return style.display.includes('flex') && style.flexDirection === 'row';
};

/**
 * The column of the field block that contains its question, and the column
 * beside it, read from the layout: the question's ancestor whose parent lays
 * out its children in a row. Undefined while the question is above the
 * control.
 */
const columnsOf = (block: HTMLElement) => {
  for (
    let column = block.querySelector('[data-field-label]')?.parentElement;
    column !== null && column !== undefined && column !== block;
    column = column.parentElement
  ) {
    const parent = column.parentElement;
    if (parent !== null && isRow(parent)) {
      const control = column.nextElementSibling;
      return control instanceof HTMLElement
        ? { question: column, control }
        : undefined;
    }
  }
  return undefined;
};

/**
 * Fields whose question is beside the answer (`inline`) are drawn as the
 * interview draws them: the question in one half of the field, the control
 * in the other, whether the field has an attribute or not. A field whose
 * question is above the answer is drawn as before.
 */
export const QuestionBesideTheAnswer: Story = {
  args: {
    stage: {
      ...LONG_FORM,
      fields: {
        ...LONG_FORM.fields,
        form: {
          content: {
            'en-US': [
              LONG_PARAGRAPH,
              fieldBlockMarkdown(RELATIONSHIP_FIELD),
              fieldBlockMarkdown(DRAFT_FIELD),
              fieldBlockMarkdown(AGE_FIELD),
            ].join('\n\n'),
          },
          fields: [
            {
              id: RELATIONSHIP_FIELD,
              variable: RELATIONSHIP,
              prompt: { 'en-US': 'How do you know this person?' },
              inline: true,
            },
            {
              id: DRAFT_FIELD,
              variable: '',
              prompt: { 'en-US': 'Where did you meet?' },
              inline: true,
            },
            {
              id: AGE_FIELD,
              variable: AGE,
              prompt: { 'en-US': 'How old is this person?' },
            },
          ],
        },
      },
    },
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const relationship = fieldBlock(editor, RELATIONSHIP_FIELD);
    const textBox = await waitFor(() => {
      const found = relationship.querySelector('input');
      if (found === null) throw new Error('No text box');
      return found;
    });

    for (const fieldId of [RELATIONSHIP_FIELD, DRAFT_FIELD]) {
      const block = fieldBlock(editor, fieldId);
      const columns = columnsOf(block);
      await expect(columns, `${fieldId}: beside the control`).toBeDefined();
      if (columns === undefined) continue;
      const row = columns.control.parentElement?.getBoundingClientRect();
      if (row === undefined) throw new Error('No row');
      await expect(
        columns.control.getBoundingClientRect().width,
      ).toBeGreaterThanOrEqual(row.width / 3);
      await expect(
        columns.question.getBoundingClientRect().width,
      ).toBeGreaterThanOrEqual(row.width / 3);
    }
    // The text box is drawn across its half of the field.
    const row = columnsOf(relationship)?.control.parentElement;
    if (row === null || row === undefined) throw new Error('No row');
    await expect(textBox.getBoundingClientRect().width).toBeGreaterThanOrEqual(
      row.getBoundingClientRect().width / 4,
    );
    await expect(columnsOf(fieldBlock(editor, AGE_FIELD))).toBeUndefined();
  },
};
