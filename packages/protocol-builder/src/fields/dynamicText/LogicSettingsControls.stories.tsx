import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type {
  Codebook,
  DynamicValueRole,
  DynamicValueSiteContext,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import { testId, testTypeId, testVariableId } from '../../testing/testId.ts';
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

function Harness({ readOnly = false }: Readonly<{ readOnly?: boolean }>) {
  const [definitions, setDefinitions] = useState<TextDefinitions>({
    conditions: { [KNOWN]: { rules: [] } },
    functions: {},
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
