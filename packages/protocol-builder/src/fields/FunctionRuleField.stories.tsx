import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type {
  Codebook,
  DynamicValueRole,
  DynamicValueSiteContext,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../localization/ProtocolLocalization.tsx';
import {
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from './dynamicText/editorEnvironment.ts';
import { functionsOf } from './dynamicText/functionCatalog.ts';
import { useEditorEnvironment } from './dynamicText/useEditorEnvironment.ts';
import FunctionRuleField from './FunctionRuleField.tsx';
import {
  functionRuleUses,
  storedFunctionRuleValue,
} from './functionRuleValue.ts';

const PERSON = testTypeId('person');
const NUMBER = testId('function/number');
const FIND = testId('function/find');
const NODE_VARIABLES = {
  [testVariableId('name')]: { name: 'Name', type: 'text' },
  [testVariableId('age')]: { name: 'Age', type: 'number' },
} as const;
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({ name: 'Person', variables: NODE_VARIABLES }),
  },
};

/** The field, for a rule of a condition of a stage about a Person node. */
function TheField({
  definitions,
  initialValue,
  readOnly,
}: Readonly<{
  definitions: TextDefinitions;
  initialValue: string | undefined;
  readOnly: boolean;
}>) {
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>(['node']),
    entityTypeOf: () => PERSON,
    variablesFor: () => NODE_VARIABLES,
    functions: functionsOf(definitions.functions),
  };
  const { environment } = useEditorEnvironment({
    site: {
      context,
      conditions: {
        values: definitions.conditions,
        codebook: CODEBOOK,
        subject: { entity: 'node', type: PERSON },
        allowEgoRules: false,
      },
    },
    locale: 'en',
    readOnly,
  });
  const [value, setValue] = useState(() =>
    initialValue === undefined
      ? undefined
      : storedFunctionRuleValue(
          initialValue,
          functionsOf(definitions.functions),
        ),
  );
  const source = environment.conditions.scope.functionRules;
  if (source === undefined) return null;
  return (
    <>
      <FunctionRuleField
        id="function-rule"
        value={value}
        onChange={setValue}
        source={source}
        readOnly={readOnly}
      />
      <output data-testid="rule-function">{value?.id ?? ''}</output>
      <output data-testid="functions">
        {value === undefined ? '' : JSON.stringify(functionRuleUses(value))}
      </output>
    </>
  );
}

function Harness({
  initialValue,
  readOnly = false,
}: Readonly<{ initialValue?: string; readOnly?: boolean }>) {
  const [definitions, setDefinitions] = useState<TextDefinitions>({
    conditions: {},
    functions: {
      [NUMBER]: { function: 'nodeNumber', about: 'node' },
      [FIND]: {
        function: 'findAttribute',
        about: 'node',
        search: { text: 'name' },
      },
    },
  });
  const owner: EditorOwner = {
    owner: { kind: 'stage' },
    definitions,
    writeDefinitions: (update) => setDefinitions(update),
  };
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <EditorOwnerContext value={owner}>
        <div className="max-w-xl p-8">
          <TheField
            definitions={definitions}
            initialValue={initialValue}
            readOnly={readOnly}
          />
        </div>
      </EditorOwnerContext>
    </ProtocolLocalizationProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Function rule',
  component: Harness,
  parameters: {
    docs: {
      description: {
        component:
          'Chooses the function whose result a rule compares, such as Node number or Find attribute (name), from the same groups as the Insert attribute menu, without the values that text shows. The chosen function is a pill with its parameters in slots inside it, as in the rich text editor; a rule cannot read a label or a dynamic attribute in them. The value of the field contains the function and its parameters, which the rule editor adds to the owner of the rule when the rule is saved.',
      },
    },
  },
  args: {},
  tags: ['autodocs'],
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * No function chosen yet: the list of functions. Choosing one replaces the
 * list with its pill.
 */
export const ChoosingAFunction: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('option', { name: /Node number/ }),
    );

    await waitFor(() =>
      expect(canvas.getByTestId('rule-function').textContent).not.toBe(''),
    );
    const chosen = canvas.getByTestId('rule-function').textContent ?? '';
    await expect(chosen).not.toBe(NUMBER);
    await expect(canvas.getByTestId('functions').textContent).toContain(chosen);
    await expect(
      canvas.getByRole('button', { name: 'Change function' }),
    ).toBeVisible();
  },
};

/**
 * A function with parameters is its pill at once, with each parameter in a
 * slot, the first of which has the keyboard. The use is not complete until
 * every parameter is.
 */
export const WritingParameters: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('option', { name: /Find attribute/ }),
    );

    const search = await canvas.findByRole('textbox', {
      name: 'Text to look for, Find attribute',
    });
    await waitFor(() => expect(search).toHaveFocus());
    await expect(canvas.getByTestId('functions')).toBeEmptyDOMElement();
    await userEvent.type(search, 'name');
    await waitFor(() =>
      expect(canvas.getByTestId('functions')).toHaveTextContent(
        '"search":{"text":"name"}',
      ),
    );
    await expect(search).toHaveFocus();
  },
};

/** A stored function's parameters are changed in its pill, which keeps its id. */
export const ChangingParameters: Story = {
  args: { initialValue: FIND },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const search = await canvas.findByRole('textbox', {
      name: 'Text to look for, Find attribute',
    });
    await userEvent.type(search, 's');
    await waitFor(() =>
      expect(canvas.getByTestId('functions')).toHaveTextContent(
        '"search":{"text":"names"}',
      ),
    );
    await expect(canvas.getByTestId('rule-function')).toHaveTextContent(FIND);
  },
};

/** A rule that already compares a function: its pill, and Change function. */
export const AFunctionAlreadyChosen: Story = {
  args: { initialValue: NUMBER },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('button', { name: 'Change function' }),
    ).toBeVisible();
    await expect(canvas.queryByRole('option')).toBeNull();
  },
};

/** Read-only: the chosen function is shown and cannot be changed. */
export const ReadOnly: Story = {
  args: { initialValue: NUMBER, readOnly: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId('rule-function')).toHaveTextContent(
      NUMBER,
    );
    await expect(
      canvas.queryByRole('button', { name: 'Change function' }),
    ).toBeNull();
  },
};
