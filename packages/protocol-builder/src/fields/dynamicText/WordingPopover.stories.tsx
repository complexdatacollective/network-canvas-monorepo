import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import {
  type DynamicValueRole,
  dynamicValueNameFor,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import {
  CodebookDefinitionStoryHost,
  KNOWS,
  PERSON,
  PillHarness,
} from '../../codebook/codebookDefinitionStoryHost.tsx';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { useCodebookDefinitionSlot } from './codebookDefinitionSlot.ts';
import { WordingSlot, type WordingSource } from './WordingPopover.tsx';

const NODE_LABEL = dynamicValueNameFor({ kind: 'label', role: 'node' });
const FIRST_END_LABEL = dynamicValueNameFor({
  kind: 'label',
  role: 'edgeFrom',
});

/** The pill of `valueName`, opening what the slot around it gives a Label. */
function SlotPill({
  roles,
  types,
  valueName,
}: Readonly<{
  roles: readonly DynamicValueRole[];
  types: Readonly<Partial<Record<DynamicValueRole, string>>>;
  valueName: string;
}>) {
  const { LabelPopover } = useCodebookDefinitionSlot();
  if (LabelPopover === undefined) return null;
  return (
    <PillHarness
      roles={roles}
      types={types}
      valueName={valueName}
      Popover={LabelPopover}
    />
  );
}

/**
 * The wording of a node type's label, as a cell of the translation table
 * finds it: `wording`, in a plain text box standing for the cell's editor.
 */
const labelWordingSource =
  ({
    codebook,
    wording,
    onChange,
  }: Readonly<{
    codebook: ReturnType<typeof useProtocolContext>['codebook'];
    wording: string;
    onChange: (wording: string) => void;
  }>): WordingSource =>
  (name, entities) => {
    const parsed = parseDynamicValueName(name);
    if (parsed?.kind !== 'label') return undefined;
    const type = entities.find((entity) => entity.role === parsed.role)?.type;
    if (type === undefined) return undefined;
    return {
      kind: 'label',
      typeName: codebook.node?.[type]?.name ?? type,
      editor: (labelledBy) => (
        <textarea
          aria-labelledby={labelledBy}
          dir="ltr"
          className="border-outline w-full rounded border p-2"
          value={wording}
          onChange={(event) => onChange(event.target.value)}
        />
      ),
    };
  };

/**
 * A Label pill in a cell of the translation table, whose popover edits only
 * the wording of the node type's label in the language of the cell, and the
 * wording as it is written.
 */
function TranslationCellPill({
  roles,
  types,
  valueName,
}: Readonly<{
  roles: readonly DynamicValueRole[];
  types: Readonly<Partial<Record<DynamicValueRole, string>>>;
  valueName: string;
}>) {
  const { codebook } = useProtocolContext();
  const [wording, setWording] = useState('Quelqu’un');
  const source = labelWordingSource({
    codebook,
    wording,
    onChange: setWording,
  });
  return (
    <WordingSlot
      source={source}
      nodeTypes={{ codebook, stages: [], stageName: () => '' }}
    >
      <SlotPill roles={roles} types={types} valueName={valueName} />
      <output data-testid="wording" className="mt-4 block">
        {wording}
      </output>
    </WordingSlot>
  );
}

function NodeLabelPill() {
  return (
    <CodebookDefinitionStoryHost>
      <TranslationCellPill
        roles={['node']}
        types={{ node: PERSON }}
        valueName={NODE_LABEL}
      />
    </CodebookDefinitionStoryHost>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Wording popover',
  component: NodeLabelPill,
  parameters: {
    docs: {
      description: {
        component:
          'What a Label pill or a dynamic attribute’s pill opens where only wording is edited, as in a cell of the translation table: what the wording belongs to, a note that a change applies wherever it is shown, the editor of its wording in the language being edited, and “Remove from this wording”. A Label pill for one end of an edge first asks which node type’s label to edit.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof NodeLabelPill>;

export default meta;
type Story = StoryObj<typeof meta>;

const openPill = async (canvasElement: HTMLElement, name: string | RegExp) => {
  const canvas = within(canvasElement);
  // Opened once the protocol has loaded, as a researcher would see it.
  await waitFor(() =>
    expect(canvas.getByTestId('stored')).toHaveTextContent('"label":'),
  );
  await userEvent.click(await canvas.findByTestId('pill'));
  const dialog = await within(canvasElement.ownerDocument.body).findByRole(
    'dialog',
    { name },
  );
  // The popover starts its opening transition at opacity 0, and a busy
  // runner can read it before the first frame of that transition.
  await waitFor(() => expect(dialog).toBeVisible());
  return dialog;
};

/** The label's wording, edited in place, and taken out of the text. */
export const NodeLabel: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openPill(canvasElement, /Label of person nodes/);
    const popover = within(dialog);
    await expect(
      popover.getByText(/This is the label of every person node/),
    ).toBeVisible();

    const editor = popover.getByRole('textbox', {
      name: /Label of person nodes/,
    });
    await userEvent.type(editor, '!');
    await expect(canvas.getByTestId('wording')).toHaveTextContent('Quelqu’un!');

    await userEvent.click(
      popover.getByRole('button', { name: 'Remove from this wording' }),
    );
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await expect(canvas.getByTestId('removed')).toHaveTextContent('removed');
  },
};

/**
 * The Label of the first node of a Knows edge: its node type is chosen
 * first, then its wording is edited.
 */
export const EdgeEndLabel: Story = {
  render: () => (
    <CodebookDefinitionStoryHost>
      <TranslationCellPill
        roles={['edge', 'edgeFrom', 'edgeTo']}
        types={{ edge: KNOWS }}
        valueName={FIRST_END_LABEL}
      />
    </CodebookDefinitionStoryHost>
  ),
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const choice = await openPill(canvasElement, 'Choose a node type');
    await expect(
      within(choice).getByRole('heading', {
        name: 'Which node type’s label do you want to edit?',
      }),
    ).toBeVisible();
    await userEvent.click(
      within(choice).getByRole('button', { name: /^person/ }),
    );
    const label = await body.findByRole('dialog', {
      name: /Label of person nodes/,
    });
    // The popup starts its opening transition at opacity 0, and a busy runner
    // can read it before the first frame of that transition.
    await waitFor(() => expect(label).toBeVisible());
  },
};
