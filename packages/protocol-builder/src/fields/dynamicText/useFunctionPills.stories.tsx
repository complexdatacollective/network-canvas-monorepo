import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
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
import { DynamicMessageEditor } from './DynamicMessageEditor.tsx';
import {
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from './editorEnvironment.ts';
import { functionsOf } from './functionCatalog.ts';
import { functionValueName } from './functionDraft.ts';
import type { DynamicMessageSite } from './messageSite.ts';

const PERSON = testTypeId('person');
const FIND = testId('function/find');
const NODE_VARIABLES = {
  [testVariableId('first-name')]: { name: 'First name', type: 'text' },
  [testVariableId('name')]: { name: 'Name', type: 'text' },
  [testVariableId('age')]: { name: 'Age', type: 'number' },
} as const;
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({ name: 'Person', variables: NODE_VARIABLES }),
  },
};

const PROMPT_LABEL = 'Prompt';

/** A slot of the function's pill in `editor`: the text to look for. */
const slotIn = (editor: HTMLElement) =>
  waitFor(() => {
    const slot = editor.querySelector<HTMLInputElement>(
      'input[data-inline-slot-control]',
    );
    if (slot === null) throw new Error('The pill has no slot yet');
    return slot;
  });

/**
 * One line of text about a Person node, owned by a stage, that shows a use
 * of Find attribute. The editor writes the parameters of the function's pill
 * in its slots (`useFunctionPills`); the stage's uses of functions, as they
 * are stored, are shown below the text.
 */
function PillsHarness() {
  const [text, setText] = useState(`Hello {${functionValueName(FIND)}}`);
  const [definitions, setDefinitions] = useState<TextDefinitions>({
    conditions: {},
    functions: {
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
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>(['node']),
    entityTypeOf: () => PERSON,
    variablesFor: () => NODE_VARIABLES,
    functions: functionsOf(definitions.functions),
  };
  const site: DynamicMessageSite = {
    context,
    conditions: {
      values: definitions.conditions,
      codebook: CODEBOOK,
      subject: { entity: 'node', type: PERSON },
      allowEgoRules: false,
    },
  };
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <DialogProvider>
        <EditorOwnerContext value={owner}>
          <div className="max-w-xl p-8">
            <span id="prompt-label" className="mb-2 block font-semibold">
              {PROMPT_LABEL}
            </span>
            <DynamicMessageEditor
              id="prompt"
              name="prompt"
              ariaLabelledBy="prompt-label"
              ariaDescribedBy=""
              readOnly={false}
              markdown={false}
              singleLine
              message={text}
              onMessageChange={(next) => setText(next ?? '')}
              locale="en"
              site={site}
            />
            <Button size="sm" className="mt-4">
              Done
            </Button>
            <output
              data-testid="functions"
              className="mt-4 block font-mono text-xs"
            >
              {JSON.stringify(definitions.functions)}
            </output>
          </div>
        </EditorOwnerContext>
      </DialogProvider>
    </ProtocolLocalizationProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Function pills',
  component: PillsHarness,
  parameters: {
    docs: {
      description: {
        component:
          'The pill of a function in text, with a slot for each of its parameters. A parameter typed in a slot changes the pill, and the use of the function is written to the stage once all its parameters are valid. A pill that is left with a parameter that is not valid goes back to the parameters that the stage stores.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof PillsHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Text typed in a slot is written to the stage's use of the function. */
export const TypedInASlot: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: PROMPT_LABEL });
    const slot = await slotIn(editor);
    await expect(slot).toHaveValue('name');

    await userEvent.click(slot);
    await userEvent.keyboard('{End}s');
    await waitFor(() =>
      expect(canvas.getByTestId('functions')).toHaveTextContent(
        '"search":{"text":"names"}',
      ),
    );
  },
};

/**
 * A slot left empty is not valid, so the pill goes back to the stage's use
 * once the slot is left, and the stage keeps it.
 */
export const LeftWithAnEmptySlot: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: PROMPT_LABEL });
    const slot = await slotIn(editor);

    // Emptied at once: each shorter text on the way would be valid, and
    // written to the stage.
    await userEvent.clear(slot);
    await waitFor(() => expect(slot).toHaveValue(''));

    await userEvent.click(canvas.getByRole('button', { name: 'Done' }));
    await waitFor(async () => expect(await slotIn(editor)).toHaveValue('name'));
    await expect(canvas.getByTestId('functions')).toHaveTextContent(
      '"search":{"text":"name"}',
    );
  },
};
