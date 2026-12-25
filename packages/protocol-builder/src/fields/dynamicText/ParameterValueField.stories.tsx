import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import type { FunctionParameterDefinition } from '@codaco/protocol-validation';

import { UNCHOSEN } from '../../codebook/dynamicAttributes/attributeForm.ts';
import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import { PERSON_SCOPE } from '../../testing/logicStories.tsx';
import { TextEnvironment } from '../../testing/textEnvironment.tsx';
import {
  parameterSourceOf,
  useDynamicTextEnvironment,
} from './editorEnvironment.ts';
import { ParameterValueField } from './ParameterValueField.tsx';

/** A parameter that takes a date. */
const DATE: FunctionParameterDefinition = {
  key: 'date',
  label: 'Date',
  literals: ['date'],
  values: 'datetime',
  effect: 'subject',
};

type HarnessProps = Readonly<{
  /** The width of the field, in rem. */
  width?: number;
  problem?: string;
  disabled?: boolean;
  readOnly?: boolean;
}>;

function DateParameter({ problem, disabled, readOnly }: HarnessProps) {
  const source = parameterSourceOf(useDynamicTextEnvironment());
  const [value, setValue] = useState(UNCHOSEN);
  return (
    <>
      <UnconnectedField
        name="date"
        label="Date"
        inline
        inlineControlWidth="half"
        component={ParameterValueField}
        parameter={DATE}
        source={source}
        limits={{}}
        value={value}
        onChange={setValue}
        errors={problem === undefined ? [] : [problem]}
        showErrors={problem !== undefined}
        aria-invalid={problem !== undefined}
        disabled={disabled}
        readOnly={readOnly}
      />
      <output data-testid="value" className="block font-mono text-xs">
        {JSON.stringify(value)}
      </output>
    </>
  );
}

function Harness({ width = 40, ...field }: HarnessProps) {
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <TextEnvironment scope={PERSON_SCOPE}>
        <div className="max-w-full p-4" style={{ width: `${width}rem` }}>
          <DateParameter {...field} />
        </div>
      </TextEnvironment>
    </ProtocolLocalizationProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Parameter value',
  component: Harness,
  parameters: {
    docs: {
      description: {
        component:
          'The value of one parameter of a function: chosen from the list of values of its type, or typed in the box beside the list.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A function takes the place of the date that would be typed. */
export const ADate: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await canvas.findByRole('combobox', { name: /^Date/ }),
    );
    await userEvent.click(
      await body.findByRole('option', { name: /^Today’s date/ }),
    );
    await waitFor(() =>
      expect(canvas.getByTestId('value')).toHaveTextContent(
        '"function":"today"',
      ),
    );
  },
};

/** The problem describes the control, in the field’s own live region. */
export const Invalid: Story = {
  args: { problem: 'Enter a date or choose a value.' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('combobox', { name: /^Date/ }),
    ).toHaveAccessibleDescription(/Enter a date or choose a value\./);
  },
};

/** In a narrow container, the control is under the label. */
export const Narrow: Story = {
  args: { width: 18 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const control = await canvas.findByRole('combobox', { name: /^Date/ });
    await expect(control.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      canvas.getByText('Date').getBoundingClientRect().bottom,
    );
  },
};

export const Disabled: Story = {
  args: { disabled: true },
};

export const ReadOnly: Story = {
  args: { readOnly: true },
};
