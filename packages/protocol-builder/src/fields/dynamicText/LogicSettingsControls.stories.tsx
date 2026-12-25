import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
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

import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import {
  DynamicTextEnvironmentContext,
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from './editorEnvironment.ts';
import { functionsOf } from './functionCatalog.ts';
import type { LogicBlockState } from './logicBlockModel.ts';
import { LogicSettingsControls } from './LogicSettingsControls.tsx';
import { useEditorEnvironment } from './useEditorEnvironment.ts';

const PERSON = testTypeId('person');
const KNOWN = testId('story/condition/known');
const NODE_VARIABLES = {
  [testVariableId('name')]: { name: 'Name', type: 'text' },
  [testVariableId('age')]: { name: 'Age', type: 'number' },
} as const;
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({ name: 'Person', variables: NODE_VARIABLES }),
  },
};

/** An “If … else” whose one condition version has no rules yet. */
const AN_IF: LogicBlockState = {
  option: 'if',
  conditionVersions: [{ conditionId: KNOWN, when: 'met' }],
  value: undefined,
  answerKeys: [],
};

/** The controls, in the environment of a text about a Person node. */
function Controls({
  definitions,
  readOnly,
}: Readonly<{ definitions: TextDefinitions; readOnly: boolean }>) {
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
  const [state, setState] = useState<LogicBlockState>(AN_IF);
  return (
    <DynamicTextEnvironmentContext value={environment}>
      <LogicSettingsControls
        name="story-logic"
        subject="content"
        state={state}
        apply={setState}
      />
      <output data-testid="logic">{JSON.stringify(state)}</output>
    </DynamicTextEnvironmentContext>
  );
}

/** A rule that the condition of `AN_IF` has where its rules are only read. */
const KNOWN_RULES = {
  [KNOWN]: {
    about: 'node',
    rules: [
      {
        id: testId('story/rule/name'),
        type: 'node',
        options: {
          type: PERSON,
          attribute: testVariableId('name'),
          operator: 'EXISTS',
        },
      },
    ],
  },
};

function Harness({
  readOnly = false,
  definitionsOnlyRead = false,
}: Readonly<{ readOnly?: boolean; definitionsOnlyRead?: boolean }>) {
  const [definitions, setDefinitions] = useState<TextDefinitions>({
    conditions: definitionsOnlyRead ? KNOWN_RULES : { [KNOWN]: { rules: [] } },
    functions: {},
  });
  // Where the owner's definitions are only read, it cannot write them.
  const owner: EditorOwner = definitionsOnlyRead
    ? { owner: { kind: 'stage' }, definitions }
    : {
        owner: { kind: 'stage' },
        definitions,
        writeDefinitions: (update) => setDefinitions(update),
      };
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <DialogProvider>
        <EditorOwnerContext value={owner}>
          <div className="max-w-xl p-8">
            <Controls definitions={definitions} readOnly={readOnly} />
          </div>
        </EditorOwnerContext>
      </DialogProvider>
    </ProtocolLocalizationProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Logic settings',
  component: Harness,
  parameters: {
    docs: {
      description: {
        component:
          'The one editor of logic and its rules, which the settings of a logic block and of inline logic both draw: the logic (“If … else”, “If not … else”, a version for each answer, or wording for singular or plural numbers), the rules of each case of an “If”, with “Add else if”, or the attribute whose answers or number the logic reads.',
      },
    },
  },
  args: {},
  tags: ['autodocs'],
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * An “If … else”: its rules, and “Add else if”, which adds a case with a
 * condition of its own.
 */
export const AnIfWithAnElseIf: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('combobox', { name: /Logic/ }),
    ).toHaveTextContent('If … else');

    await userEvent.click(canvas.getByRole('button', { name: 'Add else if' }));
    await waitFor(async () => {
      const state = JSON.parse(
        canvas.getByTestId('logic').textContent ?? '{}',
      ) as LogicBlockState;
      await expect(state.conditionVersions).toHaveLength(2);
    });
  },
};

/** Read-only: the logic is shown, and nothing can be added to it. */
export const ReadOnly: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('combobox', { name: /Logic/ }),
    ).toHaveTextContent('If … else');
    await expect(
      canvas.queryByRole('button', { name: 'Add else if' }),
    ).toBeNull();
  },
};

/**
 * Where the owner's definitions are only read (an owner without
 * `writeDefinitions`, as in a pill's popover in Architect's translation
 * table, or the starting Label's fixed logic), the text can still be edited
 * but its logic cannot: the logic and its rules are shown, and nothing
 * offers to change them.
 */
export const DefinitionsOnlyRead: Story = {
  args: { definitionsOnlyRead: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const logic = await canvas.findByRole('combobox', { name: /Logic/ });
    await expect(logic).toHaveTextContent('If … else');
    await expect(logic).toHaveAttribute('data-readonly');
    // The rule is read from the owner's definitions.
    await expect(await canvas.findByRole('listitem')).toHaveTextContent(/Name/);
    for (const name of [/^Edit rule/, /^Delete rule/]) {
      await expect(canvas.getByRole('button', { name })).toBeDisabled();
    }
    await expect(
      canvas.queryByRole('button', { name: 'Add else if' }),
    ).toBeNull();
    // Every control that could change a rule is disabled.
    for (const button of canvas.queryAllByRole('button')) {
      if (button.closest('[role="toolbar"]') !== null) continue;
      await expect(button).toBeDisabled();
    }
  },
};
