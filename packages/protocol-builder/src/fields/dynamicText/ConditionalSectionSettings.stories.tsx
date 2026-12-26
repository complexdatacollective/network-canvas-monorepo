import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import {
  handleOfPointedSection,
  pickUpHandle,
  settledAt,
} from '@codaco/fresco-ui/storybook-support/blockChrome';
import { withMod } from '@codaco/fresco-ui/testing/modKey';
import { attributeName } from '@codaco/protocol-validation/testing';

import { chooseOption } from '../../testing/chooseOptionStories.ts';
import { selectConditionalSection } from '../../testing/dynamicTextStories.tsx';
import { chooseFromInsertMenu } from '../../testing/insertMenuStories.ts';
import {
  byAge,
  failsOnChangesInEffects,
  FILLER,
  LogicEditorHarness,
  NAME,
  pronounCases,
} from '../../testing/logicEditorStories.tsx';
import {
  expectNotClipped,
  pressBesideDialog,
} from '../../testing/logicStories.ts';

const ADULT_CONTENT = 'The next questions are about your friend.';
const BY_RULES = [
  'Thank you for telling us about the people in your life.',
  byAge(ADULT_CONTENT, ''),
  `We will now ask about {${attributeName('node', NAME)}}.`,
].join('\n\n');
const BY_ANSWER = [
  'Thank you for telling us about the people in your life.',
  pronounCases(
    'The next questions are about health checks for men.',
    'The next questions are about health checks for women.',
    'The next questions are about health checks in general.',
  ),
  'Your answers are private.',
].join('\n\n');
const NESTED = [
  'Thank you for telling us about the people in your life.',
  byAge(
    `${ADULT_CONTENT}\n\n${pronounCases('He is a man.', 'She is a woman.', '')}\n\nTake your time.`,
    'You can stop here.',
  ),
  'Your answers are private.',
].join('\n\n');

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Conditional section settings',
  component: LogicEditorHarness,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The settings of a conditional section, shown in place while the section is selected or the caret is in it: what its cases depend on, what selects each case over the content of that case, and the buttons that add a case and delete the section.',
      },
    },
  },
  args: { message: BY_RULES, multiLine: true },
  tags: ['autodocs'],
  ...failsOnChangesInEffects,
} satisfies Meta<typeof LogicEditorHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

const SETTINGS = { name: 'Conditional section settings' };
const DELETE = { name: 'Delete conditional section' };

const sectionsIn = (canvasElement: HTMLElement) =>
  Array.from(
    canvasElement.querySelectorAll<HTMLElement>(
      '[data-conditional-section-view]',
    ),
  );

const settingsIn = (canvasElement: HTMLElement) =>
  within(canvasElement).queryByRole('group', SETTINGS);

const select = async (canvasElement: HTMLElement) => {
  const section = await selectConditionalSection(canvasElement);
  await within(section).findByRole('group', SETTINGS);
  return section;
};

const messageIn = (canvasElement: HTMLElement) =>
  within(canvasElement).getByTestId('message').textContent;

const boxOf = (element: Element | null | undefined) => {
  if (element === null || element === undefined) throw new Error('Not drawn');
  return element.getBoundingClientRect();
};

/** The frame that is drawn round the section being worked in. */
const frameIn = (canvasElement: HTMLElement) =>
  waitFor(() => {
    const frame = canvasElement.querySelector(
      '[data-block-frame="selected"], [data-block-frame="around"]',
    );
    if (frame === null) throw new Error('No frame');
    return frame;
  });

/** At rest: a line that branches to the caption of each case, and no box. */
export const AtRest: Story = {
  play: async ({ canvasElement }) => {
    const [section] = await waitFor(() => {
      const found = sectionsIn(canvasElement);
      expect(found).toHaveLength(1);
      return found;
    });
    await expect(section).toHaveTextContent('If age is at least 18');
    await expect(section).toHaveTextContent('Otherwise');
    await expect(settingsIn(canvasElement)).toBeNull();
    // The case with no content takes the line of its caption.
    const empty = section?.querySelector('[data-empty]');
    const caption = boxOf(empty?.querySelector('[data-logic-caption] [lang]'));
    const line = boxOf(empty?.querySelector('p'));
    await expect(line.top).toBeLessThan(caption.bottom);
    await expect(empty?.querySelector('p')).toHaveAttribute(
      'data-placeholder',
      'Nothing is shown',
    );
  },
};

/**
 * Selected with a click on a caption: its settings are in place, with one
 * frame round everything, and the content of each case stays where it is
 * written, under what selects the case.
 */
export const Selected: Story = {
  play: async ({ canvasElement }) => {
    const section = await select(canvasElement);
    const settings = within(section).getByRole('group', SETTINGS);
    await expect(
      within(settings).getByRole('combobox', { name: /Cases depend on/ }),
    ).toHaveTextContent('Rules');
    const rule = within(section).getByRole('button', {
      name: 'Edit rule: age (attribute type: Number) is at least 18',
    });
    await expect(boxOf(rule).bottom).toBeLessThanOrEqual(
      boxOf(within(section).getByText(ADULT_CONTENT)).top,
    );
    const frame = await settledAt(await frameIn(canvasElement));
    for (const row of section.querySelectorAll('[data-logic-settings]')) {
      const box = boxOf(row);
      // As wide as the inside of the frame, which is 2 pixels thick.
      await expect(Math.abs(box.left - frame.left - 2)).toBeLessThan(1);
      await expect(Math.abs(frame.right - box.right - 2)).toBeLessThan(1);
      await expect(box.top).toBeGreaterThanOrEqual(frame.top);
      await expect(box.bottom).toBeLessThanOrEqual(frame.bottom);
    }
    // The content is level with the text around the section.
    const [before] = canvasElement.querySelectorAll('[role="textbox"] > p');
    await expect(
      Math.abs(
        boxOf(within(section).getByText(ADULT_CONTENT)).left -
          boxOf(before).left,
      ),
    ).toBeLessThan(1);
    await expect(within(section).getByRole('button', DELETE)).toBeVisible();
    await expect(canvasElement.querySelector('[data-block-tab]')).toBeNull();
  },
};

/** The case that the caret is in has a stronger band than the others. */
export const CaretInACase: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByText(ADULT_CONTENT),
    );
    await within(canvasElement).findByRole('group', SETTINGS);
    const bands = Array.from(
      canvasElement.querySelectorAll('[data-logic-settings="case"]'),
      (band) => getComputedStyle(band).backgroundColor,
    );
    await expect(bands).toHaveLength(2);
    await expect(bands[0]).not.toBe(bands[1]);
    await userEvent.keyboard(' Take your time.');
    await expect(messageIn(canvasElement)).toContain('Take your time.');
  },
};

/** A section with a case for each answer, and its attribute beside its kind. */
export const ByAnswer: Story = {
  args: { message: BY_ANSWER },
  play: async ({ canvasElement }) => {
    const section = await select(canvasElement);
    await expect(
      within(section).getByRole('combobox', { name: /Attribute/ }),
    ).toHaveTextContent('gender');
    await expect(
      within(section).getByRole('button', { name: 'Remove the case: Man' }),
    ).toBeVisible();
  },
};

/**
 * What the cases depend on changes: the content of each case that finds a
 * place is kept, without a question, and one Undo puts everything back.
 */
export const ChangingTheKindKeepsContent: Story = {
  args: { message: BY_RULES.replace('other {}', 'other {You can stop here.}') },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const section = await select(canvasElement);
    const before = messageIn(canvasElement);
    const kind = within(section).getByRole('combobox', {
      name: /Cases depend on/,
    });
    await chooseOption(canvasElement, kind, /^A number/);
    await waitFor(() =>
      expect(messageIn(canvasElement)).toContain(', plural,'),
    );
    await expect(messageIn(canvasElement)).toContain(ADULT_CONTENT);
    await expect(messageIn(canvasElement)).toContain('You can stop here.');
    await expect(body.queryByRole('dialog')).toBeNull();

    await userEvent.keyboard('{Escape}');
    await userEvent.keyboard(withMod('z'));
    await waitFor(() => expect(messageIn(canvasElement)).toBe(before));
  },
};

/**
 * Of sections in each other, only the innermost that the caret is in shows
 * its settings.
 */
export const Nested: Story = {
  args: { message: NESTED },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByText('She is a woman.'));
    await waitFor(() => expect(settingsIn(canvasElement)).not.toBeNull());
    const [outer, inner] = sectionsIn(canvasElement);
    await expect(inner).toContainElement(settingsIn(canvasElement));
    // The frame of the inner section stands inside the outer case.
    const frame = await settledAt(await frameIn(canvasElement));
    const around = boxOf(outer);
    await expect(frame.left).toBeGreaterThan(around.left);
    await expect(frame.right).toBeLessThanOrEqual(around.right + 1);

    await userEvent.click(canvas.getByText(ADULT_CONTENT));
    await waitFor(() =>
      expect(
        settingsIn(canvasElement)?.closest('[data-conditional-section-view]'),
      ).toBe(outer),
    );
  },
};

/**
 * Escape goes one level outwards: from a control of the settings to the
 * section, from the section to after it, and from text in a case to its
 * paragraph and then the section.
 */
export const EscapeGoesOutwards: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Page content' });
    const section = await select(canvasElement);
    await userEvent.tab();
    const kind = within(section).getByRole('combobox', {
      name: /Cases depend on/,
    });
    await expect(kind).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await expect(editor).toHaveFocus();
    await expect(section).toHaveAttribute('data-selected');
    await expect(settingsIn(canvasElement)).toBeVisible();

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(settingsIn(canvasElement)).toBeNull());
    await userEvent.keyboard('Now. ');
    await expect(messageIn(canvasElement)).toContain('Now. We will now ask');

    await userEvent.click(canvas.getByText(ADULT_CONTENT));
    await canvas.findByRole('group', SETTINGS);
    await userEvent.keyboard('{Escape}');
    await expect(section).not.toHaveAttribute('data-selected');
    await userEvent.keyboard('{Escape}');
    await expect(section).toHaveAttribute('data-selected');
  },
};

/**
 * Just put in, it offers only the choice of what its cases depend on, with
 * the keyboard on it. The settings take the place of the choice.
 */
export const JustPutIn: Story = {
  args: { message: 'Thank you for taking part.' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('textbox'));
    await chooseFromInsertMenu(canvasElement, /^Conditional section/);
    const settings = await canvas.findByRole('group', SETTINGS);
    await expect(within(settings).getAllByRole('option')).toHaveLength(3);
    await waitFor(() =>
      expect(settings).toContainElement(
        canvasElement.ownerDocument.activeElement as HTMLElement | null,
      ),
    );
    await expect(canvas.queryByRole('button', DELETE)).toBeNull();
    await expect(
      canvasElement.querySelector('[data-section-cases]'),
    ).not.toBeVisible();
  },
};

/** The rules of a section just put in, written in the dialog over it. */
export const ItsFirstRule: Story = {
  ...JustPutIn,
  play: async (context) => {
    await JustPutIn.play?.(context);
    const { canvasElement } = context;
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('option', { name: /^Rules/ }));
    const kind = await canvas.findByRole('combobox', {
      name: /Cases depend on/,
    });
    await waitFor(() => expect(kind).toHaveFocus());
    // It has no rules yet, which is not said as a problem.
    await expect(canvas.getByText('Add at least one rule.')).not.toHaveClass(
      'text-destructive-ink',
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Add a rule' }));
    const dialog = await body.findByRole('dialog', {
      name: 'Construct a Rule',
    });
    // The section and its settings stay behind the dialog.
    await expect(sectionsIn(canvasElement)).toHaveLength(1);
    await expect(
      canvas.getByRole('group', { ...SETTINGS, hidden: true }),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
    await expect(sectionsIn(canvasElement)).toHaveLength(1);
  },
};

/** Opens the dialog that writes a rule, from the button called `opener`. */
const openRuleDialog = async (canvasElement: HTMLElement, opener: string) => {
  await userEvent.click(
    await within(canvasElement).findByRole('button', { name: opener }),
  );
  return within(canvasElement.ownerDocument.body).findByRole('dialog', {
    name: 'Construct a Rule',
  });
};

/**
 * Goes round the controls of the dialog twice, forwards and then backwards,
 * and past the guards at its ends that keep the keyboard in it. The section,
 * its settings and the dialog stay.
 */
const expectKeptRoundDialog = async (
  canvasElement: HTMLElement,
  dialog: HTMLElement,
) => {
  const { ownerDocument } = canvasElement;
  const sections = sectionsIn(canvasElement).length;
  for (const shift of [false, true]) {
    const [start] = await waitFor(() => {
      const { activeElement } = ownerDocument;
      if (activeElement === null || !dialog.contains(activeElement)) {
        throw new Error('The keyboard is not in the dialog');
      }
      return [activeElement];
    });
    let rounds = 0;
    for (let presses = 0; rounds < 2 && presses < 80; presses += 1) {
      await userEvent.tab({ shift });
      await waitFor(() =>
        expect(dialog.contains(ownerDocument.activeElement)).toBe(true),
      );
      if (ownerDocument.activeElement === start) rounds += 1;
    }
    await expect(rounds).toBe(2);
  }
  await expect(dialog).toBeInTheDocument();
  await expect(sectionsIn(canvasElement)).toHaveLength(sections);
  await expect(
    within(canvasElement).getByRole('group', { ...SETTINGS, hidden: true }),
  ).toBeInTheDocument();
};

/** The keyboard goes round the rule dialog, and the settings stay behind it. */
export const TabbingRoundTheRuleDialog: Story = {
  play: async ({ canvasElement }) => {
    await select(canvasElement);
    await expectKeptRoundDialog(
      canvasElement,
      await openRuleDialog(
        canvasElement,
        'Edit rule: age (attribute type: Number) is at least 18',
      ),
    );
  },
};

/** The same for a section just put in, which has no rule yet. */
export const TabbingRoundTheDialogOfItsFirstRule: Story = {
  ...JustPutIn,
  play: async (context) => {
    await JustPutIn.play?.(context);
    const { canvasElement } = context;
    await userEvent.click(
      within(canvasElement).getByRole('option', { name: /^Rules/ }),
    );
    await expectKeptRoundDialog(
      canvasElement,
      await openRuleDialog(canvasElement, 'Add a rule'),
    );
  },
};

/**
 * A press on the page beside the rule dialog closes only the dialog: a
 * section just put in is not taken back.
 */
export const PressBesideTheRuleDialog: Story = {
  ...JustPutIn,
  play: async (context) => {
    await JustPutIn.play?.(context);
    const { canvasElement } = context;
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('option', { name: /^Rules/ }));
    await openRuleDialog(canvasElement, 'Add a rule');
    await pressBesideDialog(canvasElement.ownerDocument);
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
    await expect(sectionsIn(canvasElement)).toHaveLength(1);
    await expect(settingsIn(canvasElement)).toBeVisible();
  },
};

/** Tab in an open list goes to the next control of the settings. */
export const TabInAnOpenList: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const section = await select(canvasElement);
    const kind = within(section).getByRole('combobox', {
      name: /Cases depend on/,
    });
    kind.focus();
    await userEvent.keyboard('{Enter}');
    const list = await body.findByRole('listbox');
    await waitFor(() =>
      expect(list).toContainElement(
        canvasElement.ownerDocument.activeElement as HTMLElement | null,
      ),
    );
    // What Tab does in a browser, which the simulated key does not: the
    // keyboard goes to the guard at the end of the list, which sends it on.
    const guard = Array.from(
      list
        .closest('[data-base-ui-portal]')
        ?.querySelectorAll<HTMLElement>('[data-base-ui-focus-guard]') ?? [],
    ).at(-1);
    if (guard === undefined) throw new Error('No guard after the list');
    // Held on the guard first, as a browser lets the page draw itself between
    // the two moves, and a script does not.
    const { ownerDocument } = canvasElement;
    const option = ownerDocument.activeElement;
    const hold = (event: FocusEvent) => event.stopPropagation();
    ownerDocument.addEventListener('focusin', hold, true);
    guard.focus();
    ownerDocument.removeEventListener('focusin', hold, true);
    await expect(guard).toHaveFocus();
    await awaitPassiveEffects();
    await expect(settingsIn(canvasElement)).toBeInTheDocument();

    if (!(option instanceof HTMLElement)) throw new Error('No option');
    option.focus();
    guard.focus();
    await waitFor(() => expect(body.queryByRole('listbox')).toBeNull());
    await waitFor(() =>
      expect(
        within(section).getByRole('combobox', { name: 'When case 1 is shown' }),
      ).toHaveFocus(),
    );
    await expect(settingsIn(canvasElement)).toBeVisible();
  },
};

/**
 * Each row of settings, and each control in it, says which case it is of to
 * a screen reader.
 */
export const NamesOfItsCases: Story = {
  play: async ({ canvasElement }) => {
    const section = await select(canvasElement);
    const addCase = within(section).getByRole('button', { name: 'Add case' });
    await userEvent.click(addCase);
    await userEvent.click(addCase);
    const names = [
      ['group', 'Case 1 settings'],
      ['group', 'Case 2 settings'],
      ['group', 'Case 3 settings'],
      ['group', 'Case 4 settings'],
      ['combobox', 'When case 1 is shown'],
      ['combobox', 'When case 2 is shown'],
      ['combobox', 'When case 3 is shown'],
      ['button', 'Remove case 2'],
      ['button', 'Remove case 3'],
    ] as const;
    for (const [role, name] of names) {
      // Finds one, and fails where more than one has the name.
      await within(section).findByRole(role, { name });
    }
  },
};

/**
 * A press on the toolbar, or on the handle of the section, does not leave the
 * section: one just put in, with no rule and nothing written in it yet, is
 * not taken back while its first content is put in or it is selected.
 */
export const KeptAsItsContentIsPutIn: Story = {
  ...JustPutIn,
  play: async (context) => {
    await JustPutIn.play?.(context);
    const { canvasElement } = context;
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('option', { name: /^Rules/ }));
    await canvas.findByRole('combobox', { name: /Cases depend on/ });

    const [section] = sectionsIn(canvasElement);
    if (section === undefined) throw new Error('No section');
    const editor = canvas.getByRole('textbox', { name: 'Page content' });
    await userEvent.click(await handleOfPointedSection(editor, section));
    await waitFor(() =>
      expect(sectionsIn(canvasElement)[0]).toHaveAttribute('data-selected'),
    );

    const line = section.querySelector('[data-key="otherwise"] p');
    if (line === null) throw new Error('No line to write in');
    await userEvent.click(line);
    await userEvent.click(canvas.getByRole('button', { name: 'Bold' }));
    await userEvent.keyboard('Take your time.');
    await expect(messageIn(canvasElement)).toContain('**Take your time.**');
    await expect(sectionsIn(canvasElement)).toHaveLength(1);
  },
};

/**
 * A case that had no rules as the settings opened is shown as a problem. One
 * that is added while they are open is not, until its rules are changed.
 */
export const ProblemsOfItsCases: Story = {
  ...JustPutIn,
  play: async (context) => {
    await KeptAsItsContentIsPutIn.play?.(context);
    const { canvasElement } = context;
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByText('Thank you for taking part.'));
    await waitFor(() => expect(settingsIn(canvasElement)).toBeNull());
    const section = await select(canvasElement);
    await waitFor(() =>
      expect(within(section).getByText('Add at least one rule.')).toHaveClass(
        'text-destructive-ink',
      ),
    );
    await userEvent.click(
      within(section).getByRole('button', { name: 'Add case' }),
    );
    const [before, added] = await waitFor(() => {
      const found = within(section).getAllByText('Add at least one rule.');
      expect(found).toHaveLength(2);
      return found;
    });
    await expect(before).toHaveClass('text-destructive-ink');
    await expect(added).not.toHaveClass('text-destructive-ink');
  },
};

/** Left before anything is chosen, by a press elsewhere, it is taken back. */
export const LeftWithoutChoosing: Story = {
  ...JustPutIn,
  play: async (context) => {
    await JustPutIn.play?.(context);
    const { canvasElement } = context;
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByText('Page content'));
    await waitFor(() => expect(sectionsIn(canvasElement)).toHaveLength(0));
    await expect(messageIn(canvasElement)).toBe('Thank you for taking part.');
    // Undo does not bring it back.
    await userEvent.click(canvas.getByRole('textbox'));
    await userEvent.keyboard(withMod('z'));
    await expect(sectionsIn(canvasElement)).toHaveLength(0);
  },
};

const BETWEEN_LINES = 'Thank you for taking part.\n\nTake your time.';

/**
 * Puts a section in between the two lines, whose cases depend on rules, and
 * resolves with its handle.
 */
const putInBetweenLines = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await userEvent.click(await canvas.findByText('Thank you for taking part.'));
  await chooseFromInsertMenu(canvasElement, /^Conditional section/);
  await userEvent.click(await canvas.findByRole('option', { name: /^Rules/ }));
  const kind = await canvas.findByRole('combobox', {
    name: /Cases depend on/,
  });
  await waitFor(() => expect(kind).toHaveFocus());
  const [section] = sectionsIn(canvasElement);
  if (section === undefined) throw new Error('No section');
  return handleOfPointedSection(
    canvas.getByRole('textbox', { name: 'Page content' }),
    section,
  );
};

/** Whether the section is drawn after the last line, with its settings. */
const expectMovedToTheEnd = (canvasElement: HTMLElement) =>
  waitFor(() => {
    const [section, ...others] = sectionsIn(canvasElement);
    expect(others).toHaveLength(0);
    if (section === undefined) throw new Error('No section');
    expect(
      within(canvasElement)
        .getByText('Take your time.')
        .compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
    expect(settingsIn(canvasElement)).toBeInTheDocument();
  });

const moveDown = () =>
  userEvent.keyboard(withMod('{Shift>}{ArrowDown}{/Shift}'));

const leave = (canvasElement: HTMLElement) =>
  userEvent.click(within(canvasElement).getByText('Page content'));

/**
 * One just put in that is moved before it has a rule is still taken back as
 * it is left. The keyboard stays with the section as it moves, so that it can
 * be moved again.
 */
export const MovedByTheKeyboardAndLeft: Story = {
  args: { message: BETWEEN_LINES },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await putInBetweenLines(canvasElement));
    await waitFor(() =>
      expect(sectionsIn(canvasElement)[0]).toHaveAttribute('data-selected'),
    );
    await moveDown();
    await expectMovedToTheEnd(canvasElement);
    await expect(
      canvas.getByRole('textbox', { name: 'Page content' }),
    ).toHaveFocus();
    await leave(canvasElement);
    await waitFor(() => expect(sectionsIn(canvasElement)).toHaveLength(0));
    await expect(messageIn(canvasElement)).toBe(BETWEEN_LINES);
  },
};

export const MovedByItsHandleAndLeft: Story = {
  args: { message: BETWEEN_LINES },
  play: async ({ canvasElement }) => {
    const handle = await putInBetweenLines(canvasElement);
    const last = within(canvasElement)
      .getByText('Take your time.')
      .getBoundingClientRect();
    pickUpHandle(handle, { x: last.left + 2, y: last.bottom - 2 })();
    await expectMovedToTheEnd(canvasElement);
    await leave(canvasElement);
    await waitFor(() => expect(sectionsIn(canvasElement)).toHaveLength(0));
    await expect(messageIn(canvasElement)).toBe(BETWEEN_LINES);
  },
};

/**
 * Gives the keyboard back to the text from the choice of a section just put
 * in, which stays selected.
 */
const backToTheText = async (canvasElement: HTMLElement) => {
  within(canvasElement).getByRole('textbox', { name: 'Page content' }).focus();
  await waitFor(() =>
    expect(
      canvasElement.querySelector(
        '[data-conditional-section-view][data-selected]',
      ),
    ).toBeInTheDocument(),
  );
};

const expectChoiceShown = (canvasElement: HTMLElement) =>
  waitFor(() => {
    const settings = settingsIn(canvasElement);
    if (settings === null) throw new Error('No settings');
    expect(within(settings).getAllByRole('option')).toHaveLength(3);
  });

/**
 * Moved while what its cases depend on is still to be chosen, it still shows
 * the choice, and is taken back as it is left.
 */
export const MovedWhileChoosingAndLeft: Story = {
  args: { message: BETWEEN_LINES },
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByText('Thank you for taking part.'),
    );
    await chooseFromInsertMenu(canvasElement, /^Conditional section/);
    await expectChoiceShown(canvasElement);
    await backToTheText(canvasElement);
    await moveDown();
    await expectMovedToTheEnd(canvasElement);
    await expectChoiceShown(canvasElement);
    await leave(canvasElement);
    await waitFor(() => expect(sectionsIn(canvasElement)).toHaveLength(0));
    await expect(messageIn(canvasElement)).toBe(BETWEEN_LINES);
  },
};

/**
 * Moved into a case of the section below it while choosing, it is the one
 * that is taken back as it is left: the other section, and what is in it,
 * stay.
 */
export const MovedIntoASectionAndLeft: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByText(
        'Thank you for telling us about the people in your life.',
      ),
    );
    await chooseFromInsertMenu(canvasElement, /^Conditional section/);
    await expectChoiceShown(canvasElement);
    await expect(sectionsIn(canvasElement)).toHaveLength(2);
    await backToTheText(canvasElement);
    await moveDown();
    await waitFor(() => {
      const [outer, inner] = sectionsIn(canvasElement);
      if (inner === undefined) throw new Error('One section');
      expect(outer).toContainElement(inner);
      expect(inner).toContainElement(settingsIn(canvasElement));
    });
    await expectChoiceShown(canvasElement);
    await expect(messageIn(canvasElement)).toContain(ADULT_CONTENT);
    await leave(canvasElement);
    await waitFor(() => expect(sectionsIn(canvasElement)).toHaveLength(1));
    await expect(messageIn(canvasElement)).toBe(BY_RULES);
  },
};

/** Moved once it has a rule, it stays as it is left. */
export const MovedWithARule: Story = {
  args: { message: BETWEEN_LINES },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await putInBetweenLines(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Add a rule' }));
    const dialog = await body.findByRole('dialog', {
      name: 'Construct a Rule',
    });
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Node/ }));
    await userEvent.click(
      await within(dialog).findByRole('option', { name: /^Attribute/ }),
    );
    await userEvent.click(
      await within(dialog).findByRole('combobox', { name: /^Node attribute/ }),
    );
    // Found by its marker, as the dialog under it is still in the
    // accessibility tree.
    const attributes = await waitFor(() => {
      const opened = body
        .getAllByRole('listbox')
        .find((list) => list.closest('[data-attribute-picker-popup]'));
      if (opened === undefined) throw new Error('No list of attributes');
      return opened;
    });
    await userEvent.click(
      within(attributes).getByRole('option', { name: 'age' }),
    );
    await userEvent.selectOptions(
      await within(dialog).findByRole('combobox', { name: /Operator/ }),
      'EXISTS',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Finish and Close' }),
    );
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
    const [section] = sectionsIn(canvasElement);
    if (section === undefined) throw new Error('No section');
    await userEvent.click(
      await handleOfPointedSection(
        canvas.getByRole('textbox', { name: 'Page content' }),
        section,
      ),
    );
    await waitFor(() => expect(section).toHaveAttribute('data-selected'));
    await moveDown();
    await expectMovedToTheEnd(canvasElement);
    await leave(canvasElement);
    await waitFor(() => expect(settingsIn(canvasElement)).toBeNull());
    await expect(sectionsIn(canvasElement)).toHaveLength(1);
    await expect(messageIn(canvasElement)).toMatch(
      /^Thank you for taking part\.\n\nTake your time\.\n\n\{/,
    );
  },
};

/** Deleting a section with content asks first. */
export const DeletingTheSection: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const section = await select(canvasElement);
    await userEvent.click(within(section).getByRole('button', DELETE));
    const question = await body.findByRole('dialog', {
      name: 'Delete conditional section?',
    });
    // The settings stay behind the question.
    await expect(
      within(section).getByRole('group', { ...SETTINGS, hidden: true }),
    ).toBeInTheDocument();
    await userEvent.click(within(question).getByRole('button', DELETE));
    await waitFor(() => expect(sectionsIn(canvasElement)).toHaveLength(0));
  },
};

/**
 * Nothing moves under the pointer as the settings show and go: what was
 * pressed stays where it was in the window.
 */
export const StaysInPlace: Story = {
  args: { message: [...FILLER, BY_RULES, ...FILLER].join('\n\n') },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const content = await canvas.findByText(ADULT_CONTENT);
    content.scrollIntoView({ block: 'center' });
    const before = await settledAt(content);
    await userEvent.click(content);
    await waitFor(() => expect(settingsIn(canvasElement)).not.toBeNull());
    await expect(
      Math.abs((await settledAt(content)).top - before.top),
    ).toBeLessThanOrEqual(2);

    const below = await canvas.findByText(/^We will now ask about/);
    const shown = await settledAt(below);
    await userEvent.click(below);
    await waitFor(() => expect(settingsIn(canvasElement)).toBeNull());
    await expect(
      Math.abs((await settledAt(below)).top - shown.top),
    ).toBeLessThanOrEqual(2);
  },
};

/**
 * The settings are shown once a press has ended, not as it begins, so that
 * nothing moves between the press and its click, or as text is selected.
 */
export const ShownOnceThePressHasEnded: Story = {
  play: async ({ canvasElement }) => {
    const target = await within(canvasElement).findByText(ADULT_CONTENT);
    // One user, who still has the button down when it is released.
    const user = userEvent.setup();
    await user.pointer({ keys: '[MouseLeft>]', target });
    // The caret is in the section, which its frame shows.
    await frameIn(canvasElement);
    await expect(settingsIn(canvasElement)).toBeNull();
    await user.pointer({ keys: '[/MouseLeft]', target });
    await waitFor(() => expect(settingsIn(canvasElement)).not.toBeNull());
  },
};

/** In a narrow column nothing is cut off: the words of the buttons wrap. */
export const Narrow: Story = {
  args: { message: BY_ANSWER, width: 420 },
  play: async ({ canvasElement }) => {
    const section = await select(canvasElement);
    for (const control of within(section).getAllByRole('button')) {
      await expectNotClipped(control);
    }
    const frame = await settledAt(await frameIn(canvasElement));
    await expect(
      boxOf(within(section).getByRole('button', DELETE)).right,
    ).toBeLessThanOrEqual(frame.right);
  },
};

/** At rest in a narrow column, a long caption wraps. */
export const NarrowAtRest: Story = {
  args: { message: BY_ANSWER, width: 420 },
};

/** Text in a language that is written from right to left. */
export const RightToLeft: Story = {
  args: {
    dir: 'rtl',
    message: [
      'شكرا لك.',
      byAge('الأسئلة التالية عن صديقك.', ''),
      'مع السلامة.',
    ].join('\n\n'),
  },
  play: async ({ canvasElement }) => {
    const caption = await waitFor(() =>
      boxOf(
        canvasElement.querySelector(
          '[data-conditional-section-heading] [lang]',
        ),
      ),
    );
    const mark = boxOf(
      canvasElement.querySelector(
        '[data-conditional-section-heading] [aria-hidden]',
      ),
    );
    await expect(mark.left).toBeGreaterThanOrEqual(caption.right);
  },
};

export const RightToLeftSelected: Story = {
  ...RightToLeft,
  play: async ({ canvasElement }) => {
    const section = await select(canvasElement);
    const frame = await settledAt(await frameIn(canvasElement));
    for (const row of section.querySelectorAll('[data-logic-settings]')) {
      await expect(Math.abs(boxOf(row).left - frame.left - 2)).toBeLessThan(1);
      await expect(Math.abs(frame.right - boxOf(row).right - 2)).toBeLessThan(
        1,
      );
    }
  },
};

/** Text that can only be read: a click selects nothing to change. */
export const ReadOnly: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByText(ADULT_CONTENT),
    );
    await expect(settingsIn(canvasElement)).toBeNull();
    await expect(sectionsIn(canvasElement)[0]).toHaveTextContent('Otherwise');
  },
};

/** Where only the words can be changed, the settings are shown and say so. */
export const WordsOnly: Story = {
  args: { wordsOnly: true },
  play: async ({ canvasElement }) => {
    const section = await select(canvasElement);
    await expect(
      within(section).getByText(/^Only the words of each case can be changed/),
    ).toBeVisible();
    await expect(within(section).queryByRole('button', DELETE)).toBeNull();
    await expect(
      within(section).queryByRole('button', { name: 'Add case' }),
    ).toBeNull();
  },
};
