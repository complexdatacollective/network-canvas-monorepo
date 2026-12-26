import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import type { Variable, VariableType } from '@codaco/protocol-validation';

import { InputControlPreview } from './InputControlPreview.tsx';

const LOCALIZATION = { defaultLocale: 'en-US', locales: ['en-US'] };

/** An attribute of each type, with the options and settings it draws. */
const ATTRIBUTES = {
  text: { name: 'nickname', type: 'text' },
  number: { name: 'age', type: 'number' },
  boolean: {
    name: 'smoker',
    type: 'boolean',
    options: [
      { label: { 'en-US': 'Smokes' }, value: true },
      { label: { 'en-US': 'Does not smoke' }, value: false },
    ],
  },
  ordinal: {
    name: 'frequency',
    type: 'ordinal',
    options: [
      { id: testId('option/1'), label: { 'en-US': 'Weekly' }, value: 1 },
      { id: testId('option/2'), label: { 'en-US': 'Monthly' }, value: 2 },
      { id: testId('option/3'), label: { 'en-US': 'Rarely' }, value: 3 },
    ],
  },
  categorical: {
    name: 'contact',
    type: 'categorical',
    options: [
      {
        id: testId('option/person'),
        label: { 'en-US': 'In person' },
        value: 'person',
      },
      {
        id: testId('option/phone'),
        label: { 'en-US': 'By phone' },
        value: 'phone',
      },
      {
        id: testId('option/online'),
        label: { 'en-US': 'Online' },
        value: 'online',
      },
    ],
  },
  scalar: {
    name: 'closeness',
    type: 'scalar',
    parameters: {
      minLabel: { 'en-US': 'Not close' },
      maxLabel: { 'en-US': 'Very close' },
    },
  },
  datetime: { name: 'met', type: 'datetime', parameters: { type: 'full' } },
} satisfies Partial<Record<VariableType, Readonly<Variable>>>;

type PreviewArgs = Readonly<{
  control: string;
  type: keyof typeof ATTRIBUTES;
}>;

/** The control drawn for an attribute, and for a field without one. */
function PreviewPair({ control, type }: PreviewArgs) {
  return (
    <div className="flex items-start gap-8">
      {(['attribute', 'none'] as const).map((kind) => (
        <figure key={kind} className="flex flex-col gap-2" data-kind={kind}>
          <InputControlPreview
            control={control}
            type={type}
            variable={kind === 'attribute' ? ATTRIBUTES[type] : undefined}
            localization={LOCALIZATION}
            locale="en-US"
            interfaceText={undefined}
          />
          <figcaption className="text-sm">
            {kind === 'attribute' ? 'With an attribute' : 'Without one'}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

const meta = {
  title: 'Protocol Builder/Sections/Form/Input control preview',
  component: PreviewPair,
  parameters: {
    docs: {
      description: {
        component:
          'A picture of an input control, drawn at half its size, or smaller where the whole control would not fit, by the code that draws the participant’s control. The list of input controls in a field’s input control popup shows one beside each control’s name: with the attribute’s options and settings, or, for a field without an attribute, with the options 1, 2 and 3.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const previews = canvasElement.querySelectorAll<HTMLElement>(
      '[data-input-control-preview]',
    );
    await expect(previews).toHaveLength(2);
    for (const preview of previews) {
      // A picture: drawn, but out of reach of the keyboard, the pointer and
      // assistive technology.
      await expect(preview.childElementCount).toBeGreaterThan(1);
      await expect(preview).toHaveAttribute('inert');
      await expect(preview).toHaveAttribute('aria-hidden', 'true');
      await expect(getComputedStyle(preview).pointerEvents).toBe('none');
      // Whole: every part of the control drawn is inside the box, however
      // tall or wide the control is.
      await waitFor(() => {
        const box = preview.getBoundingClientRect();
        const parts = [...preview.querySelectorAll('*')]
          .map((part) => part.getBoundingClientRect())
          .filter(({ width, height }) => width > 0 && height > 0);
        expect(parts.length).toBeGreaterThan(0);
        for (const part of parts) {
          expect(part.top).toBeGreaterThanOrEqual(box.top - 0.5);
          expect(part.bottom).toBeLessThanOrEqual(box.bottom + 0.5);
          expect(part.left).toBeGreaterThanOrEqual(box.left - 0.5);
          expect(part.right).toBeLessThanOrEqual(box.right + 0.5);
        }
      });
    }
  },
} satisfies Meta<typeof PreviewPair>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TextInput: Story = { args: { control: 'Text', type: 'text' } };
export const TextArea: Story = { args: { control: 'TextArea', type: 'text' } };
export const NumberInput: Story = {
  args: { control: 'Number', type: 'number' },
};
export const BooleanChoice: Story = {
  args: { control: 'Boolean', type: 'boolean' },
};
export const Toggle: Story = {
  args: { control: 'Toggle', type: 'boolean' },
  play: async (context) => {
    await meta.play(context);
    // The small switch that the participant sees, at its own 2:1 size, not a
    // bar stretched across the width of the drawing.
    for (const preview of context.canvasElement.querySelectorAll<HTMLElement>(
      '[data-input-control-preview]',
    )) {
      const toggle = preview.querySelector<HTMLElement>('[role="switch"]');
      await expect(toggle).not.toBeNull();
      const { width, height } = toggle?.getBoundingClientRect() ?? {
        width: 0,
        height: 0,
      };
      await expect(height).toBeGreaterThan(0);
      await expect(width / height).toBeCloseTo(2, 1);
    }
  },
};
export const RadioGroup: Story = {
  args: { control: 'RadioGroup', type: 'ordinal' },
};
export const LikertScale: Story = {
  args: { control: 'LikertScale', type: 'ordinal' },
};
export const CheckboxGroup: Story = {
  args: { control: 'CheckboxGroup', type: 'categorical' },
};
export const ToggleButtonGroup: Story = {
  args: { control: 'ToggleButtonGroup', type: 'categorical' },
};
export const VisualAnalogScale: Story = {
  args: { control: 'VisualAnalogScale', type: 'scalar' },
};
export const DatePicker: Story = {
  args: { control: 'DatePicker', type: 'datetime' },
};
export const RelativeDatePicker: Story = {
  args: { control: 'RelativeDatePicker', type: 'datetime' },
};
