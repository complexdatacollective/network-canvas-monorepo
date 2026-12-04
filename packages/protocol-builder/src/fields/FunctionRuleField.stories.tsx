import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import type {
  Codebook,
  DynamicValueRole,
  DynamicValueSiteContext,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../localization/ProtocolLocalization.tsx';
import { testId, testTypeId, testVariableId } from '../testing/testId.ts';
import {
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from './dynamicText/editorEnvironment.ts';
import { functionsOf } from './dynamicText/functionCatalog.ts';
import { useEditorEnvironment } from './dynamicText/useEditorEnvironment.ts';
import FunctionRuleField from './FunctionRuleField.tsx';

const PERSON = testTypeId('person');
const NUMBER = testId('function/number');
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
  const [value, setValue] = useState(initialValue);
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
      <output data-testid="rule-function">{value ?? ''}</output>
    </>
  );
}

function Harness({
  initialValue,
  readOnly = false,
}: Readonly<{ initialValue?: string; readOnly?: boolean }>) {
  const [definitions, setDefinitions] = useState<TextDefinitions>({
    conditions: {},
    functions: { [NUMBER]: { function: 'nodeNumber', about: 'node' } },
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
          <output data-testid="functions">
            {JSON.stringify(definitions.functions)}
          </output>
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
          'Chooses the function whose result a rule compares, such as Node number or Find attribute (name), from the same groups as the Insert attribute menu, without the values that text shows. A function with parameters shows them before it is used; a rule cannot read a Label or a dynamic attribute in them. Choosing one adds a new use of the function, and each function nested in its parameters, to the owner of the rule, and the rule stores its id.',
      },
    },
  },
  args: {},
  tags: ['autodocs'],
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * No function chosen yet: the list of functions. Choosing one without
 * parameters adds a use of it to the owner, and the field shows its pill.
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
 * A function with parameters shows them first, with Back and Use this
 * function, which is enabled once every parameter is valid.
 */
export const AFunctionWithParameters: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('option', { name: /Find attribute/ }),
    );

    const use = await canvas.findByRole('button', {
      name: 'Use this function',
    });
    await expect(use).toBeDisabled();
    await userEvent.type(
      canvas.getByRole('textbox', { name: /Text to look for/ }),
      'name',
    );
    await expect(use).toBeEnabled();
    await userEvent.click(canvas.getByRole('button', { name: 'Back' }));
    await expect(
      await canvas.findByRole('option', { name: /Find attribute/ }),
    ).toBeVisible();
    await expect(canvas.getByTestId('rule-function').textContent).toBe('');
  },
};

/** Use this function adds the use with its parameters, and the rule stores its id. */
export const UsingAFunctionWithParameters: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('option', { name: /Find attribute/ }),
    );
    await userEvent.type(
      await canvas.findByRole('textbox', { name: /Text to look for/ }),
      'name',
    );
    await userEvent.click(
      canvas.getByRole('button', { name: 'Use this function' }),
    );
    await waitFor(() =>
      expect(canvas.getByTestId('rule-function').textContent).not.toBe(''),
    );
    await expect(canvas.getByTestId('functions')).toHaveTextContent(
      '"search":{"text":"name"}',
    );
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
