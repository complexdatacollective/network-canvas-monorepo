import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { withMod } from '@codaco/fresco-ui/testing/modKey';
import { attributeName } from '@codaco/protocol-validation/testing';

import { chooseFromInsertMenu } from '../../testing/insertMenuStories.ts';
import {
  expectPillNotCutShort,
  IN_A_NARROW_WINDOW,
} from '../../testing/layoutStories.ts';
import {
  AGE,
  AGE_NEXT_YEAR_VALUE,
  byAge,
  COUNT,
  failsOnChangesInEffects,
  FILLER,
  FOUND_DEFINITIONS,
  FOUND_MESSAGE,
  LogicEditorHarness,
  NAME,
  pronounCases,
} from '../../testing/logicEditorStories.tsx';
import {
  expectNotClipped,
  pressBesideDialog,
  rulesIn,
} from '../../testing/logicStories.ts';
import { hostBarsStyle } from '../hostBars.ts';
import { functionValueName } from './functionDraft.ts';

/** How much of a page the bars of a host cover, such as Architect's. */
const COVERED = { top: 60, bottom: 100 } as const;

const FRIEND = `Is {${attributeName('node', NAME)}} ${byAge('your friend', 'someone you know')}?`;
const WITH_AGE = `Tell us about {${attributeName('node', NAME)}}${byAge(`, who is {${attributeName('node', AGE)}} years old`, '')}.`;
const NESTED = `Is {${attributeName('node', NAME)}} ${byAge(`your ${pronounCases('husband', 'wife', 'spouse')}`, 'someone you know')}?`;
const PRONOUN = `What is ${pronounCases('his', 'her', 'their')} name?`;
const PEOPLE = `You named {${functionValueName(COUNT)}} {${functionValueName(COUNT)}, select, missing {people} other {{${functionValueName(COUNT)}, plural, one {person} other {people}}}}.`;
const NEXT_YEAR = `They will be {${AGE_NEXT_YEAR_VALUE}, select, missing {an unknown age} other {{${AGE_NEXT_YEAR_VALUE}, plural, one {one year old} other {older than one}}}}.`;
const PARAGRAPHS = [
  'Thank you for telling us about the people in your life.',
  `The next questions are about ${byAge('your friend', 'someone you know')} {${attributeName('node', NAME)}}. You can skip any question that you do not want to answer.`,
  'Your answers are private, and nobody whom you name will see them.',
].join('\n\n');
const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Conditional text',
  component: LogicEditorHarness,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Conditional text: words in a sentence that change with the case. It is drawn as an element that shows the words of each case, and its settings open in the page, under the line that contains it.',
      },
    },
  },
  args: { message: FRIEND },
  tags: ['autodocs'],
  ...failsOnChangesInEffects,
} satisfies Meta<typeof LogicEditorHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

const SETTINGS = { name: 'Conditional text settings' };

const pillIn = (canvasElement: HTMLElement) =>
  waitFor(() => {
    const pill = canvasElement.querySelector<HTMLElement>(
      '[data-versions-pill]',
    );
    if (pill === null) throw new Error('No conditional text yet');
    return pill;
  });

const openSettings = async (canvasElement: HTMLElement) => {
  await userEvent.click(await pillIn(canvasElement));
  return within(await within(canvasElement).findByRole('group', SETTINGS));
};

/** Every slot of a function in the words of a case is inside its pill. */
const expectFunctionsInTheirPills = async (canvasElement: HTMLElement) => {
  const slots = Array.from(
    canvasElement.querySelectorAll(
      '[data-version-field] .variable-pill [data-inline-slot]',
    ),
  );
  await expect(slots.length).toBeGreaterThan(0);
  for (const slot of slots) {
    const pill = slot.closest('.variable-pill')?.getBoundingClientRect();
    const field = slot.closest('.tiptap')?.getBoundingClientRect();
    if (pill === undefined || field === undefined) throw new Error('No pill');
    await expect(slot.getBoundingClientRect().right).toBeLessThanOrEqual(
      pill.right,
    );
    // Not moved below an empty line.
    await expect(pill.top - field.top).toBeLessThan(20);
  }
};

const settingsIn = (canvasElement: HTMLElement) =>
  within(canvasElement).queryByRole('group', SETTINGS);

/** Whether `control` has the focus, once whatever moves it has done so. */
const expectFocus = (control: HTMLElement) =>
  waitFor(() => expect(control).toHaveFocus());

const messageIn = (canvasElement: HTMLElement) =>
  within(canvasElement).getByTestId('message');

/** Not selected: the words of each case, separated by slashes. */
export const Rest: Story = {
  play: async ({ canvasElement }) => {
    const pill = await pillIn(canvasElement);
    await expect(pill).toHaveTextContent('your friend/someone you know');
    await expect(pill).toHaveAttribute('aria-expanded', 'false');
  },
};

/** A case that shows nothing is drawn as the word “nothing”. */
export const RestWithAnEmptyCase: Story = {
  args: { message: WITH_AGE },
  play: async ({ canvasElement }) => {
    await expect(await pillIn(canvasElement)).toHaveTextContent(/nothing$/);
  },
};

/**
 * Under the pointer, a tooltip has a line for each case: what selects it, and
 * the words that it shows. While the settings are open, they say so instead.
 */
export const Tooltip: Story = {
  args: { message: WITH_AGE },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const pill = await pillIn(canvasElement);
    await userEvent.hover(pill);
    const tooltip = await waitFor(() => {
      const lines = body
        .getAllByRole('listitem')
        .map((line) => line.textContent);
      expect(lines).toEqual([
        // The attribute says what it is to a screen reader.
        'If age is at least 18: , who is age (attribute type: Number) years old',
        'Otherwise: nothing',
      ]);
      return body.getAllByRole('listitem')[0];
    });
    if (tooltip === undefined) throw new Error('No tooltip');
    await waitFor(() => expect(tooltip).toBeVisible());

    await userEvent.click(pill);
    await within(canvasElement).findByRole('group', SETTINGS);
    await waitFor(() =>
      expect(body.queryAllByText(/^nothing$/)).toHaveLength(1),
    );
  },
};

/**
 * Selected, with cases that depend on rules. The settings are under the line,
 * inside the field, and nothing covers the text. Their first control has the
 * keyboard. Escape closes them, and the arrow keys then move from the
 * conditional text, which is still selected.
 */
export const Rules: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const line = await canvas.findByRole('textbox', { name: 'Prompt' });
    const settings = await openSettings(canvasElement);
    const pill = await pillIn(canvasElement);
    await expect(pill).toHaveAttribute('aria-expanded', 'true');
    await expect(
      within(canvasElement.ownerDocument.body).queryByRole('dialog'),
    ).toBeNull();
    await expect(
      settings.getByRole('button', {
        name: 'Edit rule: age (attribute type: Number) is at least 18',
      }),
    ).toBeVisible();
    await expect(
      settings.getByRole('textbox', { name: 'Show: Otherwise' }),
    ).toHaveTextContent('someone you know');
    await expectFocus(
      settings.getByRole('combobox', { name: /Cases depend on/ }),
    );
    const shelf = canvas.getByRole('group', SETTINGS);
    await expect(shelf.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      line.getBoundingClientRect().bottom - 0.5,
    );
    await expect(line.closest('[data-rich-text-field]')?.contains(shelf)).toBe(
      true,
    );
    await expectNotClipped(settings.getByRole('button', { name: 'Add case' }));

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(settingsIn(canvasElement)).toBeNull());
    await expectFocus(line);
    await expect(pill).toHaveAttribute('data-selected');
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(settingsIn(canvasElement)).not.toBeNull());
    await userEvent.keyboard('{Escape}');
    await expectFocus(line);
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(pill).not.toHaveAttribute('data-selected'));
    await expect(settingsIn(canvasElement)).toBeNull();
  },
};

/** What is written for a case is written in the string. */
export const WritingACase: Story = {
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    const show = settings.getByRole('textbox', { name: 'Show: Otherwise' });
    await userEvent.click(show);
    await expectFocus(show);
    await userEvent.keyboard(withMod('a'));
    await userEvent.keyboard('a colleague');
    await waitFor(() =>
      expect(messageIn(canvasElement)).toHaveTextContent(
        'other {a colleague}}?',
      ),
    );
    await expect(await pillIn(canvasElement)).toHaveTextContent(
      'your friend/a colleague',
    );
  },
};

/** Selected, with a case for each answer to one question. */
export const AnAnswer: Story = {
  args: { message: PRONOUN },
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    await expect(settings.getByText('Any other answer')).toBeVisible();
    await expect(settings.getByText('Not known')).toBeVisible();
    await expect(
      settings.getByRole('button', { name: 'Add case' }),
    ).toBeVisible();
  },
};

/** Selected, with singular and plural words for a number. */
export const ANumber: Story = {
  args: { message: PEOPLE },
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    await expect(settings.getByText('Any other number')).toBeVisible();
    // The function has the same pill in the settings as in the line.
    const attribute = settings.getByRole('combobox', { name: /^Attribute/ });
    await expect(attribute).toHaveTextContent('Number of nodes (Person)');
    await expect(
      attribute.querySelector('[data-variable-pill-size]'),
    ).toHaveAttribute('data-attribute-type', 'function');
    await expectPillNotCutShort(attribute);
  },
};

/** The name of the function is also drawn whole in a narrow window. */
export const ANumberInANarrowWindow: Story = {
  ...ANumber,
  ...IN_A_NARROW_WINDOW,
};

/**
 * Selected, with words that depend on a dynamic attribute: in the settings and
 * in their list, its pill has the mark of a dynamic attribute.
 */
export const ADynamicAttribute: Story = {
  args: { message: NEXT_YEAR },
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    const attribute = settings.getByRole('combobox', { name: /^Attribute/ });
    const pill = attribute.querySelector('[data-variable-pill-size]');
    await expect(pill).toHaveTextContent('age next year');
    await expect(pill).toHaveAttribute('data-attribute-type', 'number');
    await expect(pill).toHaveAttribute('data-attribute-dynamic');
    await expect(attribute).toHaveAccessibleDescription(
      /Dynamic attribute, type: Number/,
    );

    await userEvent.click(attribute);
    const list = within(
      await within(canvasElement.ownerDocument.body).findByRole('listbox'),
    );
    const pillOf = (name: RegExp) =>
      list
        .getByRole('option', { name })
        .querySelector('[data-variable-pill-size]');
    await expect(pillOf(/^age next year/)).toHaveAttribute(
      'data-attribute-dynamic',
    );
    await expect(pillOf(/^age(?! next)/)).not.toHaveAttribute(
      'data-attribute-dynamic',
    );
    await expect(pillOf(/^Number of nodes/)).toHaveAttribute(
      'data-attribute-type',
      'function',
    );
    await userEvent.keyboard('{Escape}');
  },
};

/** Opens the choice of what the cases of new conditional text depend on. */
const insertConditionalText = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const line = await canvas.findByRole('textbox', { name: 'Prompt' });
  await userEvent.click(line);
  await waitFor(() => expect(line).toHaveFocus());
  await chooseFromInsertMenu(canvasElement, /^Conditional text/);
  return within(await canvas.findByRole('group', SETTINGS));
};

/**
 * Just put in: what the cases depend on is chosen first. The words of the
 * line are the first case, whichever is chosen.
 */
export const InsertChoice: Story = {
  args: { message: 'Is this person your friend?' },
  play: async ({ canvasElement }) => {
    const settings = await insertConditionalText(canvasElement);
    const [first, ...others] = await settings.findAllByRole('option');
    await expect(others).toHaveLength(2);
    if (first === undefined) throw new Error('No choices');
    await expectFocus(first);
  },
};

/** The choice, and then the settings of what is chosen, from the keyboard. */
export const InsertChoiceByKeyboard: Story = {
  args: { message: 'Is this person your friend?' },
  play: async ({ canvasElement }) => {
    const settings = await insertConditionalText(canvasElement);
    const [first, , last] = await settings.findAllByRole('option');
    if (first === undefined || last === undefined) throw new Error('None');
    await expectFocus(first);
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    await expectFocus(last);
    await userEvent.keyboard('{Enter}');
    const kind = await settings.findByRole('combobox', {
      name: /Cases depend on/,
    });
    await expect(kind).toHaveTextContent('A number');
    await expectFocus(kind);
    await expect(messageIn(canvasElement)).toHaveTextContent(
      'one {Is this person your friend?}',
    );
  },
};

/** Left with no choice made, it is as if it had not been put in. */
export const LeftWithoutChoosing: Story = {
  args: { message: 'Is this person your friend?' },
  play: async ({ canvasElement }) => {
    const settings = await insertConditionalText(canvasElement);
    const [first] = await settings.findAllByRole('option');
    if (first === undefined) throw new Error('No choices');
    await expectFocus(first);
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(messageIn(canvasElement).textContent).toBe(
        'Is this person your friend?',
      ),
    );
    await expect(settingsIn(canvasElement)).toBeNull();
    const line = within(canvasElement).getByRole('textbox', { name: 'Prompt' });
    await expectFocus(line);
    await userEvent.keyboard(withMod('z'));
    await expect(line.querySelector('[data-versions-pill]')).toBeNull();
  },
};

/**
 * A press on the page beside the rule dialog closes only the dialog:
 * conditional text just put in is not taken back.
 */
export const PressBesideTheRuleDialog: Story = {
  args: { message: 'Is this person your friend?' },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const settings = await insertConditionalText(canvasElement);
    await userEvent.click(
      await settings.findByRole('option', { name: /^Rules/ }),
    );
    await userEvent.click(
      await settings.findByRole('button', { name: 'Add a rule' }),
    );
    await body.findByRole('dialog', { name: 'Construct a Rule' });
    await pressBesideDialog(canvasElement.ownerDocument);
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
    await expect(settingsIn(canvasElement)).toBeVisible();
    await expect(
      canvasElement.querySelector('[data-versions-pill]'),
    ).toBeVisible();
  },
};

/** In a paragraph of a page, not selected. */
export const ParagraphRest: Story = {
  args: { message: PARAGRAPHS, multiLine: true },
  play: async ({ canvasElement }) => {
    await expect(await pillIn(canvasElement)).toBeVisible();
  },
};

/**
 * In a paragraph of a page, selected: the settings are between its paragraph
 * and the next, as wide as the editor.
 */
export const ParagraphSelected: Story = {
  args: { message: PARAGRAPHS, multiLine: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const settings = await openSettings(canvasElement);
    await expect(
      settings.getByRole('textbox', { name: 'Show: Otherwise' }),
    ).toHaveTextContent('someone you know');
    await expectFocus(
      settings.getByRole('combobox', { name: /Cases depend on/ }),
    );
    const shelf = canvas.getByRole('group', SETTINGS).getBoundingClientRect();
    const own = (await pillIn(canvasElement)).closest('p');
    const next = canvas.getByText(/^Your answers are private/);
    if (own === null) throw new Error('No paragraph');
    await expect(shelf.top).toBeGreaterThanOrEqual(
      own.getBoundingClientRect().bottom - 0.5,
    );
    await expect(shelf.bottom).toBeLessThanOrEqual(
      next.getBoundingClientRect().top + 0.5,
    );
    const field = own.closest('[data-rich-text-field]');
    if (field === null) throw new Error('No field');
    const box = field.getBoundingClientRect();
    await expect(Math.abs(shelf.left - box.left)).toBeLessThanOrEqual(3);
    await expect(Math.abs(shelf.right - box.right)).toBeLessThanOrEqual(3);

    // Escape closes them from the words of a case too.
    const show = settings.getByRole('textbox', { name: 'Show: Otherwise' });
    await userEvent.click(show);
    await expectFocus(show);
    await userEvent.keyboard('Not ');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(settingsIn(canvasElement)).toBeNull());
    await expectFocus(canvas.getByRole('textbox', { name: 'Page content' }));
  },
};

/**
 * A press on the text below the settings closes them, and what was pressed
 * stays where it is, under the pointer. The page is scrolled by the height
 * that the settings had.
 */
export const APressBelowStaysInPlace: Story = {
  args: {
    message: [...FILLER, PARAGRAPHS, ...FILLER].join('\n\n'),
    multiLine: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openSettings(canvasElement);
    const { defaultView } = canvasElement.ownerDocument;
    if (defaultView === null) throw new Error('No window');
    const next = canvas.getByText(/^Your answers are private/);
    next.scrollIntoView({ block: 'center' });
    // The settings scroll smoothly into sight as they open, and what is left of
    // that moves the page in the next frame. Only a frame that has been drawn
    // tells whether the page is still, and a slow machine draws none for a while.
    const frame = () =>
      new Promise((resolve) => {
        defaultView.requestAnimationFrame(resolve);
      });
    const settled = async () => {
      let top = Number.NaN;
      await waitFor(async () => {
        const was = top;
        await frame();
        await frame();
        top = next.getBoundingClientRect().top;
        expect(top).toBe(was);
      });
      return top;
    };
    const before = await settled();
    await userEvent.click(next);
    await waitFor(() => expect(settingsIn(canvasElement)).toBeNull());
    await expect(
      Math.abs(next.getBoundingClientRect().top - before),
    ).toBeLessThanOrEqual(1);
  },
};

/** Conditional text inside a case of other conditional text. */
export const Nested: Story = {
  args: { message: NESTED },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const outer = await openSettings(canvasElement);
    const show = outer.getByRole('textbox', { name: 'Show: If' });
    await userEvent.click(await pillIn(show));
    const both = await waitFor(() => {
      const found = canvas.getAllByRole('group', SETTINGS);
      expect(found).toHaveLength(2);
      return found;
    });
    const [first, second] = both;
    if (first === undefined || second === undefined) throw new Error('None');
    // Under the case that contains it, and as wide as the case.
    await expect(first.contains(second)).toBe(true);
    await expect(second.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      show.getBoundingClientRect().bottom - 0.5,
    );
    const kind = within(second).getByRole('combobox', {
      name: /Cases depend on/,
    });
    await expect(kind).toHaveTextContent('An answer');
    await expectFocus(kind);

    // Escape closes the inner settings alone, and goes back to their line.
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(canvas.getAllByRole('group', SETTINGS)).toHaveLength(1),
    );
    await expectFocus(show);
    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(canvas.getAllByRole('group', SETTINGS)).toHaveLength(2),
    );
  },
};

/** In a string that is written from right to left. */
export const RightToLeft: Story = {
  args: {
    dir: 'rtl',
    message: `هل {${attributeName('node', NAME)}} ${byAge('صديقك', 'شخص تعرفه')}؟`,
  },
  play: async ({ canvasElement }) => {
    await openSettings(canvasElement);
  },
};

/** In a narrow column, the words of each case go under what selects it. */
export const Narrow: Story = {
  args: { width: 420 },
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    const show = settings.getByRole('textbox', { name: 'Show: If' });
    const [rule] = rulesIn(canvasElement);
    if (rule === undefined) throw new Error('No rule');
    await expect(show.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      rule.getBoundingClientRect().bottom - 0.5,
    );
    const field = within(canvasElement)
      .getByRole('textbox', { name: 'Prompt' })
      .closest('[data-rich-text-field]');
    if (field === null) throw new Error('No field');
    await expect(field.scrollWidth).toBeLessThanOrEqual(field.clientWidth);
  },
};

/**
 * In a section, the settings are the next surface above it. The rules of each
 * case and its words start at the same place in every row, and a function in
 * the words stays inside its pill, on the first line of its field.
 */
export const InASection: Story = {
  args: {
    message: FOUND_MESSAGE,
    definitions: FOUND_DEFINITIONS,
    inSection: true,
    width: 880,
  },
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    await expect(within(canvasElement).getByTestId('section')).toHaveClass(
      'bg-surface-1',
    );
    await expect(canvasElement.querySelector('[data-block-shelf]')).toHaveClass(
      'bg-surface-2',
    );

    const startOf = (element: Element | null) =>
      element?.getBoundingClientRect().left ?? Number.NaN;
    const [show, ...others] = settings
      .getAllByRole('textbox', { name: /^Show: / })
      .map((each) => each.closest('[data-version-field]'));
    if (show === undefined) throw new Error('No case has words');
    await expect(others).toHaveLength(2);
    for (const other of others) {
      await expect(startOf(other)).toBeCloseTo(startOf(show), 0);
    }
    const [rule] = rulesIn(canvasElement);
    await expect(rule).toHaveTextContent('Find attribute (name) has an answer');
    await expect(startOf(rule ?? null)).toBeCloseTo(startOf(show), 0);
    await expectFunctionsInTheirPills(canvasElement);
  },
};

/** The same in a narrow column, where the parts of a case are stacked. */
export const InANarrowSection: Story = {
  args: { ...InASection.args, width: 420 },
  play: async ({ canvasElement }) => {
    await openSettings(canvasElement);
    await expectFunctionsInTheirPills(canvasElement);
  },
};

/**
 * Where the string can only be read, its settings show its cases and their
 * rules, and nothing in them can be changed.
 */
export const ReadOnly: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    await expect(rulesIn(canvasElement)[0]).toHaveTextContent(
      'age is at least 18',
    );
    await expect(
      settings.queryByRole('button', { name: /^Edit rule:/ }),
    ).toBeNull();
    const shows = settings.getAllByRole('textbox', { name: /^Show: / });
    await expect(shows).toHaveLength(2);
    for (const show of shows) {
      await expect(show).toHaveAttribute('contenteditable', 'false');
    }
    await expect(
      settings.queryByRole('button', { name: 'Add case' }),
    ).toBeNull();
    await expect(
      settings.queryByRole('button', { name: 'Delete conditional text' }),
    ).toBeNull();
  },
};

/** Where only the words can be changed, the rules are shown. */
export const WordsOnly: Story = {
  args: { wordsOnly: true },
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    await expect(
      settings.queryByRole('button', { name: 'Delete conditional text' }),
    ).toBeNull();
    await expect(
      settings.queryByRole('button', { name: 'Add case' }),
    ).toBeNull();
    await expect(
      settings.getByText('Only the words of each case can be changed here.'),
    ).toBeVisible();
  },
};

/**
 * In a host whose own bars cover the top and bottom of the window, the page
 * is scrolled to the button at the end of the settings, which is then clear of
 * both bars.
 */
export const BetweenTheHostsBars: Story = {
  args: { message: PARAGRAPHS, multiLine: true },
  render: (args) => (
    <div
      data-testid="page"
      style={{
        ...hostBarsStyle({
          top: `${COVERED.top}px`,
          bottom: `${COVERED.bottom}px`,
        }),
        height: 420,
        overflowY: 'auto',
        paddingTop: COVERED.top,
        paddingBottom: COVERED.bottom,
      }}
    >
      <LogicEditorHarness {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    const page = within(canvasElement).getByTestId('page');
    const remove = settings.getByRole('button', {
      name: 'Delete conditional text',
    });
    page.scrollTo({
      top:
        page.scrollTop +
        remove.getBoundingClientRect().top -
        page.getBoundingClientRect().top -
        200,
      behavior: 'instant',
    });
    await waitFor(() => {
      const shown = page.getBoundingClientRect();
      const at = remove.getBoundingClientRect();
      expect(at.top).toBeGreaterThanOrEqual(shown.top + COVERED.top);
      expect(at.bottom).toBeLessThanOrEqual(shown.bottom - COVERED.bottom);
    });
    await expectNotClipped(remove);
    await expectNotClipped(settings.getByRole('button', { name: 'Add case' }));
  },
};
