import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useRef } from 'react';
import { expect } from 'storybook/test';

import {
  arrowStep,
  createSlottedContent,
  type InlineValueSlot,
} from './inlineValueSlots';

const textSlot = (key: string, value: string): InlineValueSlot => ({
  key,
  label: key,
  entry: { kind: 'text', value, placeholder: 'نص' },
  menu: false,
});

const chipSlot = (key: string, name: string): InlineValueSlot => ({
  key,
  label: key,
  entry: { kind: 'chip', display: ['span', name], placeholder: 'السمة' },
  menu: true,
  menuLabel: 'Choose an attribute',
});

type Line = Readonly<{ dir: 'ltr' | 'rtl'; slots: InlineValueSlot[] }>;

const LINES: readonly Line[] = [
  // Latin values and an empty slot in an Arabic sentence.
  {
    dir: 'rtl',
    slots: [
      textSlot('rtl-latin', 'Team!'),
      textSlot('rtl-empty', ''),
      chipSlot('rtl-chip', 'Nickname'),
    ],
  },
  // An Arabic value and an Arabic name in an English sentence.
  {
    dir: 'ltr',
    slots: [
      textSlot('ltr-arabic', 'سارة'),
      chipSlot('ltr-chip', 'الاسم'),
      textSlot('ltr-number', '3'),
    ],
  },
];

/** Each line as a value with slots draws it, in its own direction. */
function Slots() {
  const lines = useRef<(HTMLParagraphElement | null)[]>([]);
  useEffect(() => {
    LINES.forEach((line, index) => {
      const element = lines.current[index];
      if (element === null || element === undefined) return;
      createSlottedContent(element).draw(
        [
          '(',
          ...line.slots.flatMap((slot, at) =>
            at === 0
              ? [{ slot: slot.key }]
              : [line.dir === 'rtl' ? '، ' : ', ', { slot: slot.key }],
          ),
          ')',
        ],
        line.slots,
      );
    });
  }, []);
  return (
    <div className="flex flex-col gap-4 p-4">
      {LINES.map((line, index) => (
        <p
          key={line.dir}
          dir={line.dir}
          data-testid={`line-${line.dir}`}
          ref={(element) => {
            lines.current[index] = element;
          }}
        />
      ))}
    </div>
  );
}

const meta = {
  title: 'Systems/Form/Fields/RichTextEditor/Inline value slots',
  component: Slots,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Slots>;

export default meta;
type Story = StoryObj<typeof meta>;

const press = (key: 'ArrowLeft' | 'ArrowRight') =>
  new KeyboardEvent('keydown', { key });

/**
 * An arrow key moves the keyboard to the slot that is on that side of the
 * slot on the screen, whatever direction the slot shows its own words in:
 * from the end of a value that the key moves the caret towards, or from a
 * chip at once.
 */
export const ArrowKeysFollowTheLine: Story = {
  play: async ({ canvasElement }) => {
    /** The caret of `input` at its end on the `side` of the screen. */
    const caretAt = (input: HTMLInputElement, side: 'left' | 'right') => {
      const rightToLeft = getComputedStyle(input).direction === 'rtl';
      const atRight = rightToLeft ? 0 : input.value.length;
      const at = side === 'right' ? atRight : input.value.length - atRight;
      input.setSelectionRange(at, at);
    };
    const steps: string[] = [];
    const expected: string[] = [];
    for (const line of LINES) {
      const paragraph = canvasElement.querySelector(
        `[data-testid="line-${line.dir}"]`,
      );
      if (!(paragraph instanceof HTMLElement)) throw new Error('No line');
      const controls = line.slots.map((slot) => {
        const control = paragraph.querySelector(
          `[data-inline-slot-control="${slot.key}"]`,
        );
        if (!(control instanceof HTMLElement)) {
          throw new Error(`No ${slot.key}`);
        }
        return control;
      });
      controls.forEach((control, index) => {
        const next = controls[index + 1];
        if (next === undefined) return;
        const name = `${line.slots[index]?.key} to ${line.slots[index + 1]?.key}`;
        // The side of the screen that the next slot is on.
        const side =
          next.getBoundingClientRect().left <
          control.getBoundingClientRect().left
            ? 'left'
            : 'right';
        const other = side === 'left' ? 'right' : 'left';
        if (control instanceof HTMLInputElement) caretAt(control, side);
        steps.push(
          `${name}: ${arrowStep(press(side === 'left' ? 'ArrowLeft' : 'ArrowRight'), control)}`,
        );
        expected.push(`${name}: forward`);
        if (next instanceof HTMLInputElement) caretAt(next, other);
        steps.push(
          `${name} and back: ${arrowStep(press(other === 'left' ? 'ArrowLeft' : 'ArrowRight'), next)}`,
        );
        expected.push(`${name} and back: back`);
      });
    }
    await expect(steps).toEqual(expected);
  },
};
