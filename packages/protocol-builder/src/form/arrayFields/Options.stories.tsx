import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import { FieldStoryHost } from '../../testing/FieldStoryHost.tsx';
import { fixtureStageId } from '../../testing/protocolFixture.ts';
import type { OptionsRowChoice, OptionValue } from './Option.tsx';
import Options from './Options.tsx';

const LIST = 'Options';

const STORED: OptionValue[] = [
  { id: testId('option/woman'), label: { en: 'Woman' }, value: 'woman' },
  { id: testId('option/man'), label: { en: 'Man' }, value: 'man' },
];

const WORDS = [
  { value: 'feminine', label: 'Feminine words (mother, sister)' },
  { value: 'masculine', label: 'Masculine words (father, brother)' },
  { value: 'neutral', label: 'Neutral words (parent, sibling)' },
];

/** The list in a box of a given width, which is what its rows are laid out by. */
function OptionList({
  width,
  withChoice = false,
  choices = WORDS,
}: Readonly<{
  width: string;
  withChoice?: boolean;
  choices?: OptionsRowChoice['choices'];
}>) {
  const [options, setOptions] = useState(STORED);
  const [words, setWords] = useState<Record<string, string>>({});
  const rowChoice: OptionsRowChoice = {
    label: 'Kinship words',
    choices,
    chosenFor: ({ id }) => words[id ?? ''] ?? 'neutral',
    choose: ({ id }, choice) =>
      setWords((current) => ({ ...current, [id ?? '']: choice })),
  };
  return (
    <div data-testid="list-box" style={{ width }}>
      <UnconnectedField
        name="options"
        label={LIST}
        component={Options}
        addButtonLabel="Create new option"
        value={options}
        onChange={(next: OptionValue[] | undefined) => setOptions(next ?? [])}
        {...(withChoice ? { rowChoice } : {})}
      />
    </div>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Options',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The options of a categorical or ordinal attribute, each edited in its own row. An open row is laid out by its own width: its fields and buttons are on one line, aligned at the top, wherever they fit, and are stacked in a narrower row.',
      },
    },
  },
  args: {
    stageId: fixtureStageId('categorical-bin-1'),
    sectionTitle: 'Answer options',
    children: <OptionList width="42rem" />,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

const boxOf = (element: Element) => element.getBoundingClientRect();

const partOf = (control: HTMLElement) => {
  const field = control.closest<HTMLElement>('[data-field-name]');
  if (field === null) throw new Error('the control is not in a field');
  return field;
};

/** The parts of the open row, in the order that Tab goes through them. */
const openRow = async (canvasElement: HTMLElement, withChoice: boolean) => {
  const canvas = within(canvasElement);
  await awaitPassiveEffects();
  await userEvent.click(
    await canvas.findByRole('button', { name: 'Edit option 1' }),
  );
  const label = await canvas.findByRole('textbox', { name: 'Label' });
  const value = canvas.getByRole('textbox', { name: 'Value' });
  const cancel = canvas.getByRole('button', { name: 'Cancel editing option' });
  const finish = canvas.getByRole('button', { name: 'Finish editing option' });
  const parts = [
    partOf(label),
    partOf(value),
    ...(withChoice
      ? [partOf(canvas.getByRole('combobox', { name: 'Kinship words' }))]
      : []),
    cancel,
    finish,
  ];
  for (const [index, part] of parts.entries()) {
    const next = parts[index + 1];
    if (next === undefined) continue;
    await expect(
      part.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  }
  return { label, value, finish, parts };
};

/** Every part starts at the same height, each after the one before it. */
const expectOneLine = async (parts: readonly HTMLElement[]) => {
  const boxes = parts.map(boxOf);
  const first = boxes[0];
  for (const [index, box] of boxes.entries()) {
    await expect(Math.abs(box.top - (first?.top ?? 0))).toBeLessThan(2);
    const previous = boxes[index - 1];
    if (previous === undefined) continue;
    await expect(box.left).toBeGreaterThanOrEqual(previous.right - 1);
  }
};

/** Every field is under the one before it, and the buttons are under them. */
const expectStacked = async (parts: readonly HTMLElement[]) => {
  const boxes = parts.map(boxOf);
  const cancelIndex = boxes.length - 2;
  for (const [index, box] of boxes.slice(0, cancelIndex + 1).entries()) {
    const previous = boxes[index - 1];
    if (previous === undefined) continue;
    await expect(box.top).toBeGreaterThanOrEqual(previous.bottom - 1);
  }
};

/** The label's toolbar keeps its controls on one line. */
const expectToolbarOnOneLine = async (label: HTMLElement) => {
  const toolbar = within(partOf(label)).getByRole('toolbar');
  const tops = within(toolbar)
    .getAllByRole('button')
    .map((button) => boxOf(button).top);
  await expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(2);
};

/** The menu is wide enough to show the longest of its choices in full. */
const expectChoiceInFull = async (canvasElement: HTMLElement) => {
  const menu = within(canvasElement).getByRole<HTMLSelectElement>('combobox', {
    name: 'Kinship words',
  });
  const style = getComputedStyle(menu);
  const context = document.createElement('canvas').getContext('2d');
  if (context === null) throw new Error('text cannot be measured');
  context.font = style.font;
  const longest = Math.max(
    ...[...menu.options].map(({ text }) => context.measureText(text).width),
  );
  const room =
    menu.clientWidth -
    Number.parseFloat(style.paddingInlineStart) -
    Number.parseFloat(style.paddingInlineEnd);
  await expect(room).toBeGreaterThanOrEqual(longest);
};

const resizeList = async (canvasElement: HTMLElement, width: string) => {
  const box = within(canvasElement).getByTestId('list-box');
  box.style.width = width;
  await waitFor(() =>
    expect(box.style.width === width && box.offsetWidth > 0).toBe(true),
  );
};

/**
 * An open option on one line. It starts at 36rem here, which leaves the row
 * the 34rem that its fields and buttons need.
 */
export const OneLine: Story = {
  args: { children: <OptionList width="36rem" /> },
  play: async ({ canvasElement }) => {
    const { label, value, finish, parts } = await openRow(canvasElement, false);
    await expectOneLine(parts);
    await expectToolbarOnOneLine(label);

    // An error is under its own field, and moves nothing beside it.
    const before = [boxOf(label).top, boxOf(finish).top];
    await userEvent.clear(value);
    await userEvent.click(finish);
    await within(partOf(value)).findByText('Required');
    await expect([boxOf(label).top, boxOf(finish).top]).toEqual(before);
    await expectOneLine(parts);
  },
};

/** An open option in a list too narrow for one line. */
export const Stacked: Story = {
  args: { children: <OptionList width="26rem" /> },
  play: async ({ canvasElement }) => {
    const { label, parts } = await openRow(canvasElement, false);
    await expectStacked(parts);
    await expectToolbarOnOneLine(label);
  },
};

/** With one more choice on each row, the line needs a wider list. */
export const OneLineWithAChoice: Story = {
  args: { children: <OptionList width="60rem" withChoice /> },
  play: async ({ canvasElement }) => {
    const { label, parts } = await openRow(canvasElement, true);
    await expectOneLine(parts);
    await expectToolbarOnOneLine(label);
    await expectChoiceInFull(canvasElement);
  },
};

/**
 * With one more choice, between the two layouts: the label is on a line of
 * its own, above the value and the choice, and the buttons are in a column of
 * their own beside both lines, with nothing under them.
 */
export const TwoLinesWithAChoice: Story = {
  args: { children: <OptionList width="40rem" withChoice /> },
  play: async ({ canvasElement }) => {
    const { parts } = await openRow(canvasElement, true);
    const [label, value, choice, cancel, finish] = parts;
    if (!label || !value || !choice || !cancel || !finish) {
      throw new Error('the row has not all of its parts');
    }
    await expectOneLine([label, cancel, finish]);
    await expectOneLine([value, choice]);
    await expect(boxOf(value).top).toBeGreaterThanOrEqual(
      boxOf(label).bottom - 1,
    );
    await expect(boxOf(choice).right).toBeLessThanOrEqual(boxOf(cancel).left);
    // The label is as wide as the two fields under it.
    await expect(
      Math.abs(boxOf(label).right - boxOf(choice).right),
    ).toBeLessThan(2);
  },
};

/**
 * The menu shows its longest choice in full at every width, from a list on a
 * phone to the widest dialog, and nothing reaches past the row.
 */
export const ChoiceInFullAtEveryWidth: Story = {
  args: { children: <OptionList width="22rem" withChoice /> },
  play: async ({ canvasElement }) => {
    const { parts } = await openRow(canvasElement, true);
    for (let width = 22; width <= 64; width += 1) {
      await resizeList(canvasElement, `${width}rem`);
      await expectChoiceInFull(canvasElement);
      const list = boxOf(within(canvasElement).getByTestId('list-box'));
      for (const part of parts) {
        await expect(boxOf(part).right).toBeLessThanOrEqual(list.right);
      }
    }
  },
};

/** The same with longer answers, as other languages have. */
export const LongerChoiceInFullAtEveryWidth: Story = {
  args: {
    children: (
      <OptionList
        width="28rem"
        withChoice
        choices={[
          ...WORDS,
          {
            value: 'long',
            label: 'Words with no gender (parent, brother or sister)',
          },
        ]}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    await openRow(canvasElement, true);
    for (let width = 28; width <= 64; width += 1) {
      await resizeList(canvasElement, `${width}rem`);
      await expectChoiceInFull(canvasElement);
    }
  },
};

/**
 * The layout follows the list as it changes width, without drawing the fields
 * again: what is being typed, and focus, stay.
 */
export const ChangesWidthWhileOpen: Story = {
  args: { children: <OptionList width="42rem" /> },
  play: async ({ canvasElement }) => {
    const { value, parts } = await openRow(canvasElement, false);
    await userEvent.type(value, '_edited');
    await expectOneLine(parts);

    await resizeList(canvasElement, '24rem');
    await expectStacked(parts);
    await expect(value).toHaveFocus();
    await expect(value).toHaveValue('woman_edited');

    await resizeList(canvasElement, '42rem');
    await expectOneLine(parts);
    await expect(value).toHaveFocus();
    await expect(value).toHaveValue('woman_edited');
  },
};
