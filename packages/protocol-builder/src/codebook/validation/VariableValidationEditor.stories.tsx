import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { testVariableId } from '@codaco/protocol-builder-core/testing/testId';

import type { ValidationMap } from '../variableValidation.ts';
import VariableValidationEditor from './VariableValidationEditor.tsx';

const AGE = testVariableId('age');
const HEIGHT = testVariableId('height');
const CEILING = testVariableId('ceiling');
const NICKNAME = testVariableId('nickname');
const CONTACT_TYPE = testVariableId('contactType');
const MET_ON = testVariableId('metOn');

const variables = {
  [AGE]: { name: 'Age', type: 'number', component: 'Number' },
  [HEIGHT]: { name: 'Height', type: 'number', component: 'Number' },
  [NICKNAME]: { name: 'Nickname', type: 'text', component: 'Text' },
  [CONTACT_TYPE]: {
    name: 'Contact type',
    type: 'categorical',
    component: 'CheckboxGroup',
    options: [
      { label: { 'en-US': 'Phone' }, value: 'phone' },
      { label: { 'en-US': 'Email' }, value: 'email' },
      { label: { 'en-US': 'In person' }, value: 'inPerson' },
    ],
  },
  [MET_ON]: { name: 'Met on', type: 'datetime', component: 'DatePicker' },
};

type Bounds = Readonly<{ min?: string; max?: string }>;

function ValidationEditorProof({
  variableType = 'number',
  currentVariableId = AGE,
  allVariables = variables,
  seed,
  ruleHints,
  dateBounds,
}: Readonly<{
  variableType?: string;
  currentVariableId?: string;
  allVariables?: Readonly<Record<string, unknown>>;
  seed?: ValidationMap;
  ruleHints?: Readonly<Record<string, string>>;
  /** The date picker's bounds to start from, for a date attribute. */
  dateBounds?: Bounds;
}>) {
  const [validation, setValidation] = useState<ValidationMap>(
    seed ?? { required: true, minValue: 0 },
  );
  const [bounds, setBounds] = useState<Bounds>(dateBounds ?? {});

  return (
    <main className="mx-auto max-w-xl p-6">
      {/* The ladder the editor really sits in: a dialog's title, then the
          nested Validation section's own heading. */}
      <h2 className="mb-4 text-2xl font-bold text-current">Edit form field</h2>
      <h3 className="mb-4 text-xl font-bold text-current">Validation</h3>
      <VariableValidationEditor
        entity="node"
        variableType={variableType}
        currentVariableId={currentVariableId}
        allVariables={allVariables}
        value={validation}
        onChange={setValidation}
        {...(ruleHints === undefined ? {} : { ruleHints })}
        {...(dateBounds === undefined
          ? {}
          : {
              dateBounds: {
                resolution: 'full' as const,
                min: bounds.min,
                max: bounds.max,
                issues:
                  bounds.min !== undefined &&
                  bounds.max !== undefined &&
                  bounds.min > bounds.max
                    ? {
                        max: [
                          'The latest date cannot be earlier than the earliest date.',
                        ],
                      }
                    : {},
                onChange: (bound, next) =>
                  setBounds((current) => ({ ...current, [bound]: next })),
              },
            })}
      />
    </main>
  );
}

const meta = {
  title: 'Protocol Builder/Codebook/Variable validation editor',
  component: ValidationEditorProof,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof ValidationEditorProof>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A number attribute with Required and Minimum value on. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Every rule is a checkbox; no rule is a switch, and no group heading
    // stands over them.
    await expect(canvas.queryAllByRole('switch')).toHaveLength(0);
    await expect(canvas.queryByText('Limits')).toBeNull();

    const maximum = canvas.getByRole('spinbutton', { name: 'Maximum value' });
    await expect(maximum).toBeDisabled();
    await userEvent.click(
      canvas.getByRole('checkbox', { name: 'Maximum value' }),
    );
    await expect(maximum).toBeEnabled();
  },
};

/**
 * The case drawn in the mockup: a categorical attribute, with Required and a
 * minimum number of options on, and the maximum off with its box drawn and
 * dimmed.
 */
export const CategoricalLikeTheMockup: Story = {
  args: {
    variableType: 'categorical',
    currentVariableId: CONTACT_TYPE,
    seed: { required: true, minSelected: 1 },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.getByRole('checkbox', { name: 'Required' }),
    ).toBeChecked();
    const maximum = canvas.getByRole('spinbutton', {
      name: 'Maximum number selected',
    });
    await expect(maximum).toBeDisabled();
    await userEvent.click(
      canvas.getByRole('checkbox', { name: 'Maximum number selected' }),
    );
    await expect(maximum).toBeEnabled();
  },
};

/**
 * A date attribute collected with the date picker: its earliest and latest
 * dates are rows after Required, written to wherever the host stores them.
 */
export const DatePickerWithBounds: Story = {
  args: {
    variableType: 'datetime',
    currentVariableId: MET_ON,
    seed: { required: true },
    dateBounds: { min: '2020-01-01' },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.getByRole('checkbox', { name: 'Earliest date' }),
    ).toBeChecked();
    const latest = canvasElement.querySelector<HTMLInputElement>(
      'input[name="validation-value-latestDate"]',
    );
    if (latest === null) throw new Error('no latest date box');
    await expect(latest).toBeDisabled();
    const latestRule = canvas.getByRole('checkbox', { name: 'Latest date' });
    await userEvent.click(latestRule);
    await expect(latest).toBeEnabled();
    // And off again, which leaves the box empty and dimmed.
    await userEvent.click(latestRule);
    await expect(latest).toBeDisabled();
  },
};

/**
 * A comparison chooses its attribute with the attribute picker. An attribute
 * that would make the rules impossible to satisfy is listed as unavailable,
 * with the reason, rather than left out.
 */
export const ComparisonWithAnUnavailableTarget: Story = {
  args: {
    allVariables: {
      ...variables,
      // Pinned at most 1, so Age (at least 100) can never be less than it.
      [CEILING]: {
        name: 'Ceiling',
        type: 'number',
        component: 'Number',
        validation: { maxValue: 1 },
      },
    },
    seed: { minValue: 100 },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.click(
      canvas.getByRole('checkbox', { name: 'Less than another attribute' }),
    );
    const picker = canvas.getByRole('combobox', {
      name: /^Less than another attribute/,
    });
    await expect(picker).not.toHaveAttribute('aria-disabled');
    await userEvent.click(picker);
    const list = await within(document.body).findByRole('listbox');
    await expect(
      within(list).getByRole('option', { name: /^Ceiling/ }),
    ).toHaveAttribute('aria-disabled', 'true');
    await expect(
      within(list).getByRole('option', { name: /^Height/ }),
    ).not.toHaveAttribute('aria-disabled', 'true');
  },
};

/**
 * No other attribute of the same type: the comparison rules are listed, and
 * cannot be switched on.
 */
export const NoCandidate: Story = {
  args: {
    variableType: 'text',
    currentVariableId: NICKNAME,
    seed: {},
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const sameValue = canvas.getByRole('checkbox', {
      name: 'Must have the same value as another attribute',
    });
    await expect(sameValue).toBeVisible();
    await expect(sameValue).toHaveAttribute('aria-disabled', 'true');
    // In place of its picker, a rule must not say that there is nothing to
    // choose from: the disabled control is enough.
    await expect(
      canvas.getByRole('combobox', {
        name: /^Must have the same value as another attribute/,
      }),
    ).toHaveAttribute('aria-disabled', 'true');
    const minimum = canvas.getByRole('spinbutton', {
      name: 'Minimum text length',
    });
    await userEvent.click(
      canvas.getByRole('checkbox', { name: 'Minimum text length' }),
    );
    await expect(minimum).toBeEnabled();
  },
};

/**
 * A text attribute's email and regular expression rules. A pattern asks for
 * its regular expression and the two sentences the participant reads.
 */
export const TextPatternAndEmail: Story = {
  args: {
    variableType: 'text',
    currentVariableId: NICKNAME,
    seed: {
      email: true,
      pattern: {
        regex: '^[A-Z]{2}[0-9]{4}$',
        hint: { 'en-US': 'Two capital letters, then four digits.' },
        errorMessage: { 'en-US': 'Enter a code such as AB1234.' },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.getByRole('checkbox', { name: 'Must be a valid email address' }),
    ).toBeChecked();
    await expect(
      canvas.getByRole('textbox', { name: 'Regular expression' }),
    ).toHaveValue('^[A-Z]{2}[0-9]{4}$');
    await userEvent.click(
      canvas.getByRole('checkbox', { name: 'Must match a regular expression' }),
    );
    await expect(
      canvas.queryByRole('textbox', { name: 'Regular expression' }),
    ).toBeNull();
  },
};

/**
 * A host's own guidance beneath a rule, for something it knows about the rule
 * that the editor cannot: the passphrase rules use it to say what minimum
 * applies when none is set. It is read on the rule it names — switched on or
 * off — and on no other row.
 */
export const GuidanceOnARule: Story = {
  args: {
    seed: { minValue: 0 },
    ruleHints: { maxValue: 'Leave this off to allow any value.' },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.getByRole('checkbox', { name: 'Maximum value' }),
    ).toHaveAccessibleDescription('Leave this off to allow any value.');
    await expect(
      canvas.getByRole('checkbox', { name: 'Minimum value' }),
    ).toHaveAccessibleDescription('');
  },
};
