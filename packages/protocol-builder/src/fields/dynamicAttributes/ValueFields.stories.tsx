import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ReactNode, useMemo, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';

import {
  startingCases,
  startingRules,
  UNCHOSEN,
} from '../../codebook/dynamicAttributes/attributeForm.ts';
import type { EditedAttribute } from '../../codebook/dynamicAttributes/ownerValues.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { FRIEND_OWNER } from '../../testing/dynamicAttributeProtocol.ts';
import { DynamicAttributeStoryHost } from '../../testing/DynamicAttributeStoryHost.tsx';
import { testId } from '../../testing/testId.ts';
import {
  BooleanRulesField,
  ByRulesField,
  CasesField,
  OptionCasesField,
  TypeField,
  ValueField,
} from './ValueFields.tsx';

const NONE = { conditions: {}, functions: {} };
// Made once, so that a story is the same each time it is drawn.
const CASES = startingCases(NONE);
const RULES = startingRules(NONE);
const OPTIONS = [
  { id: testId('story/child'), label: { en: 'Child' }, value: 'child' },
  { id: testId('story/adult'), label: { en: 'Adult' }, value: 'adult' },
];

/** Draws a field with a value of its own, once the codebook has loaded. */
function FieldHarness<Value>({
  initial,
  children,
}: Readonly<{
  initial: Value;
  children: (
    props: Readonly<{
      edited: EditedAttribute;
      value: Value;
      onChange: (value: Value | undefined) => void;
    }>,
  ) => ReactNode;
}>) {
  const { codebook } = useProtocolContext();
  const [value, setValue] = useState(initial);
  const edited = useMemo(
    () => ({ codebook, owner: FRIEND_OWNER, id: testId('story/new') }),
    [codebook],
  );
  if (codebook.interview === undefined) return null;
  return (
    <div className="mx-auto max-w-3xl p-8">
      {children({
        edited,
        value,
        onChange: (next) => {
          if (next !== undefined) setValue(next);
        },
      })}
      <output data-testid="value" className="font-mono text-xs">
        {JSON.stringify(value)}
      </output>
    </div>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic attribute values',
  component: ValueField,
  decorators: [
    (Story) => (
      <DynamicAttributeStoryHost>
        <Story />
      </DynamicAttributeStoryHost>
    ),
  ],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The fields of the dynamic attribute editor that choose its type and its value. What each reads and changes is part of its own value: the functions that give a value, and the conditions of the rules.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof ValueField>;

export default meta;
type Story = StoryObj;

const chooseOption = async (
  canvasElement: HTMLElement,
  control: HTMLElement,
  name: RegExp | string,
) => {
  await userEvent.click(control);
  await userEvent.click(
    await within(canvasElement.ownerDocument.body).findByRole('option', {
      name,
    }),
  );
};

/** One value, chosen from the list. */
export const OneValue: Story = {
  render: () => (
    <FieldHarness<unknown> initial={UNCHOSEN}>
      {({ edited, value, onChange }) => (
        <UnconnectedField
          name="value"
          label="Value"
          component={ValueField}
          value={value as Record<string, unknown>}
          onChange={onChange}
          valueType="number"
          edited={edited}
        />
      )}
    </FieldHarness>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await chooseOption(
      canvasElement,
      await canvas.findByRole('combobox', { name: /^Value/ }),
      /^Years since/,
    );
    await expect(canvas.getByTestId('value')).toHaveTextContent('yearsSince');
    await expect(
      await canvas.findByRole('combobox', { name: /^Date/ }),
    ).toBeVisible();
  },
};

/** Values that rules choose between, the last of them “Otherwise”. */
export const Cases: Story = {
  render: () => (
    <FieldHarness<unknown> initial={CASES}>
      {({ edited, value, onChange }) => (
        <UnconnectedField
          name="cases"
          label="Value"
          component={CasesField}
          value={value as Record<string, unknown>}
          onChange={onChange}
          valueType="text"
          edited={edited}
        />
      )}
    </FieldHarness>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const [first, otherwise] = await canvas.findAllByRole('combobox', {
      name: /^Value/,
    });
    // Only “Otherwise” can have no value.
    await userEvent.click(first as HTMLElement);
    await body.findByRole('listbox');
    await expect(body.queryByRole('option', { name: 'No value' })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('listbox')).toBeNull());
    await chooseOption(canvasElement, otherwise as HTMLElement, 'No value');
    await expect(canvas.getByTestId('value')).toHaveTextContent('"none":true');
  },
};

/** An option for each case. */
export const Options: Story = {
  render: () => (
    <FieldHarness<unknown> initial={CASES}>
      {({ edited, value, onChange }) => (
        <UnconnectedField
          name="options"
          label="Value"
          component={OptionCasesField}
          value={value as Record<string, unknown>}
          onChange={onChange}
          options={OPTIONS}
          edited={edited}
        />
      )}
    </FieldHarness>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [first] = await canvas.findAllByRole('combobox', { name: 'Option' });
    await chooseOption(canvasElement, first as HTMLElement, 'Child');
    await expect(canvas.getByTestId('value')).toHaveTextContent(
      JSON.stringify({ option: OPTIONS[0]?.id }),
    );
  },
};

/** The rules of a Boolean. */
export const Rules: Story = {
  render: () => (
    <FieldHarness<unknown> initial={RULES}>
      {({ edited, value, onChange }) => (
        <UnconnectedField
          name="rules"
          label="This attribute is true when…"
          component={BooleanRulesField}
          value={value as Record<string, unknown>}
          onChange={onChange}
          edited={edited}
        />
      )}
    </FieldHarness>
  ),
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole('button', { name: /Add a rule/ }),
    ).toBeVisible();
  },
};

/** The type, and whether the value depends on rules. */
export const Type: Story = {
  render: () => (
    <>
      <FieldHarness<string> initial="number">
        {({ edited, value, onChange }) => (
          <UnconnectedField
            name="type"
            label="Type"
            component={TypeField}
            owner={edited.owner}
            value={value}
            onChange={onChange}
            beforeChange={(_next, change) => change()}
          />
        )}
      </FieldHarness>
      <FieldHarness<boolean> initial={false}>
        {({ value, onChange }) => (
          <UnconnectedField
            name="byRules"
            label="This value depends on rules"
            component={ByRulesField}
            inline
            value={value}
            onChange={onChange}
            // A change that is not confirmed is not made.
            beforeChange={() => undefined}
          />
        )}
      </FieldHarness>
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const type = await canvas.findByRole('combobox', { name: /^Type/ });
    await userEvent.selectOptions(type, 'Date');
    await expect(type).toHaveValue('datetime');
    const byRules = canvas.getByRole('switch');
    await userEvent.click(byRules);
    await expect(byRules).not.toBeChecked();
  },
};
