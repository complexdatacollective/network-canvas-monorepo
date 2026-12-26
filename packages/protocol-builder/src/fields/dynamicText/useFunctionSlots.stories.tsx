import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import InlineValueControl from '@codaco/fresco-ui/form/fields/InlineValueControl';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type Codebook,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  type Functions,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import {
  type EditorOwner,
  EditorOwnerContext,
  type FunctionRuleSource,
  type TextDefinitions,
} from './editorEnvironment.ts';
import { functionsOf } from './functionCatalog.ts';
import { functionValueName, pillDataFor } from './functionDraft.ts';
import { useEditorEnvironment } from './useEditorEnvironment.ts';
import { functionPillOf, useFunctionSlots } from './useFunctionSlots.tsx';

const PERSON = testTypeId('person');
const FIND = testId('function/find');
const NODE_VARIABLES = {
  [testVariableId('name')]: { name: 'Name', type: 'text' },
} as const;
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({ name: 'Person', variables: NODE_VARIABLES }),
  },
};
const FUNCTIONS: Functions = {
  [FIND]: {
    function: 'findAttribute',
    about: 'node',
    search: { text: 'name' },
  },
};
const DEFINITIONS: TextDefinitions = { conditions: {}, functions: FUNCTIONS };
const OWNER: EditorOwner = {
  owner: { kind: 'stage' },
  definitions: DEFINITIONS,
  writeDefinitions: () => undefined,
};
const CONTEXT: DynamicValueSiteContext = {
  roles: new Set<DynamicValueRole>(['node']),
  entityTypeOf: () => PERSON,
  variablesFor: () => NODE_VARIABLES,
  functions: functionsOf(FUNCTIONS),
};

/** The pill of one use of Find attribute, drawn with the hook's slots. */
function Pill({
  source,
  note,
}: Readonly<{ source: FunctionRuleSource; note?: string }>) {
  const [data, setData] = useState<unknown>(() => pillDataFor(FIND, FUNCTIONS));
  const { slots, textOf, controlsFor } = useFunctionSlots({
    source,
    stored: FUNCTIONS,
    size: 'md',
    ...(note !== undefined && { note }),
  });
  const name = functionValueName(FIND);
  const pill = functionPillOf(name, data);
  return (
    <div className="flex flex-col items-start gap-4">
      <InlineValueControl
        valueId={name}
        data={data}
        slots={slots}
        onChange={setData}
      />
      <output data-testid="pill-text" className="text-sm">
        {pill === undefined ? '' : textOf(pill)}
      </output>
      {controlsFor((asked) => (asked === name ? pill : undefined))}
    </div>
  );
}

function PillWithSource({ note }: Readonly<{ note?: string }>) {
  const { environment } = useEditorEnvironment({
    site: {
      context: CONTEXT,
      conditions: {
        values: {},
        codebook: CODEBOOK,
        subject: { entity: 'node', type: PERSON },
        allowEgoRules: false,
      },
    },
    locale: 'en',
    readOnly: false,
  });
  const source = environment.conditions.scope.functionRules;
  return source === undefined ? null : <Pill source={source} note={note} />;
}

function SlotsHarness({ note }: Readonly<{ note?: string }>) {
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <EditorOwnerContext value={OWNER}>
        <div className="max-w-xl p-8">
          <PillWithSource note={note} />
        </div>
      </EditorOwnerContext>
    </ProtocolLocalizationProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Function slots',
  component: SlotsHarness,
  parameters: {
    docs: {
      description: {
        component:
          'The parameters of a function, written in slots inside its pill. The same slots are used by the pills in the text of an editor and by the function of a rule. While a slot has the keyboard, a bubble beside it says what is wrong with its value. The function is written in words below the pill.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof SlotsHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

const NOTE = 'The function is changed everywhere that it is used.';

const searchSlot = (canvasElement: HTMLElement) =>
  within(canvasElement).findByRole('textbox', {
    name: 'Text to look for, Find attribute',
  });

/** The bubble beside the slot that has the keyboard, drawn outside the story. */
const bubble = () =>
  document.body.querySelector<HTMLElement>('[data-function-slot-bubble]');

/** Text typed in a slot changes the function. */
export const TypedInASlot: Story = {
  play: async ({ canvas, canvasElement }) => {
    const slot = await searchSlot(canvasElement);
    await expect(slot).toHaveValue('name');

    await userEvent.type(slot, 's');
    await waitFor(() =>
      expect(canvas.getByTestId('pill-text')).toHaveTextContent('names'),
    );
    await expect(bubble()).toBeNull();
  },
};

/** What is wrong with the value of the slot, while it has the keyboard. */
export const ASlotWithAProblem: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.clear(await searchSlot(canvasElement));
    await waitFor(() =>
      expect(bubble()).toHaveTextContent('Enter the text to look for.'),
    );
  },
};

/** A note about the function, while a slot with nothing wrong has the keyboard. */
export const WithANote: Story = {
  args: { note: NOTE },
  play: async ({ canvasElement }) => {
    await userEvent.click(await searchSlot(canvasElement));
    await waitFor(() => expect(bubble()).toHaveTextContent(NOTE));
  },
};
