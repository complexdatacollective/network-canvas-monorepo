import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import type { Variable, VariableType } from '@codaco/protocol-validation';

import { testId } from '../../testing/testId.ts';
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
          'A picture of an input control, drawn at half its size by the code that draws the participant’s control. The list of input controls in a field’s input control popup shows one beside each control’s name: with the attribute’s options and settings, or, for a field without an attribute, with the options 1, 2 and 3.',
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
export const Toggle: Story = { args: { control: 'Toggle', type: 'boolean' } };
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
