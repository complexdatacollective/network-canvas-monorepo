import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import {
  CodebookDefinitionStoryHost,
  KNOWS,
  PERSON,
  PillHarness,
} from '../testing/CodebookDefinitionStoryHost.tsx';
import { LabelDialog } from './LabelDialog.tsx';

const NODE_LABEL = dynamicValueNameFor({ kind: 'label', role: 'node' });
const FIRST_END_LABEL = dynamicValueNameFor({
  kind: 'label',
  role: 'edgeFrom',
});

/** The Person node type, with the label “Somebody”. */
const asSomebody = (person: SectionDoc): SectionDoc => ({
  ...person,
  label: { 'en-US': 'Somebody' },
});

/** A Label pill in the text of a stage about a Person node. */
function NodeLabelPill({ readOnly }: Readonly<{ readOnly?: boolean }>) {
  return (
    <CodebookDefinitionStoryHost person={asSomebody}>
      <PillHarness
        roles={['node']}
        types={{ node: PERSON }}
        valueName={NODE_LABEL}
        Editor={LabelDialog}
        readOnly={readOnly}
      />
    </CodebookDefinitionStoryHost>
  );
}

const meta = {
  title: 'Protocol Builder/Codebook/Label dialog',
  component: NodeLabelPill,
  parameters: {
    docs: {
      description: {
        component:
          'What the label pill of a node opens in text: the label of the node’s type, with a note that it is the label of every node of the type. Save writes the label to the codebook, or keeps it with the stage inside a stage editor; Cancel changes nothing. For an end of an edge, whose node can be of any type, a dialog first asks which node type’s label to edit. In text that cannot be edited, the label can only be read.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof NodeLabelPill>;

export default meta;
type Story = StoryObj<typeof meta>;

const openPill = async (canvasElement: HTMLElement, name: string) => {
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
  // A dialog starts its opening transition at opacity 0.
  await waitFor(() => expect(dialog).toBeVisible());
  return dialog;
};

/** The label with its note. Save writes what was changed. */
export const EditTheLabel: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openPill(canvasElement, 'Label of person nodes');
    await expect(
      within(dialog).getByText(/This is the label of every person node/),
    ).toBeVisible();
    await userEvent.click(
      within(dialog).getByRole('textbox', { name: 'Label' }),
    );
    await userEvent.keyboard('!');
    await expect(canvas.getByTestId('stored')).not.toHaveTextContent('!');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() =>
      expect(canvas.getByTestId('stored')).toHaveTextContent('!'),
    );
  },
};

/** Cancel asks before it discards a change, and leaves the label as it was. */
export const CancelAChange: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await openPill(canvasElement, 'Label of person nodes');
    await userEvent.click(
      within(dialog).getByRole('textbox', { name: 'Label' }),
    );
    await userEvent.keyboard('!');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    );
    await userEvent.click(
      await body.findByRole('button', { name: 'Discard changes' }),
    );
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await expect(canvas.getByTestId('stored')).toHaveTextContent('Somebody');
    await expect(canvas.getByTestId('stored')).not.toHaveTextContent('!');
  },
};

/** A label is required: the dialog stays open and says so. */
export const LabelRequired: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openPill(canvasElement, 'Label of person nodes');
    await userEvent.click(
      within(dialog).getByRole('textbox', { name: 'Label' }),
    );
    // Wherever the click puts the caret.
    await userEvent.keyboard(
      `${'{Backspace}'.repeat('Somebody'.length)}${'{Delete}'.repeat('Somebody'.length)}`,
    );
    // What the empty field says fits in it.
    const field = within(dialog).getByRole('textbox', { name: 'Label' });
    await waitFor(() =>
      expect(field.querySelector('[data-placeholder]')).toHaveAttribute(
        'data-placeholder',
        'Write the label, or insert attributes and conditional text…',
      ),
    );
    await expect(field.scrollHeight).toBeLessThanOrEqual(field.clientHeight);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Enter the label.',
    );
    await expect(dialog).toBeInTheDocument();
    await expect(canvas.getByTestId('stored')).toHaveTextContent('Somebody');
  },
};

/** In text that cannot be edited, the label is only shown. Escape closes it. */
export const ReadOnly: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const dialog = await openPill(canvasElement, 'Label of person nodes');
    await expect(
      within(dialog).getByRole('textbox', { name: 'Label' }),
    ).toHaveAttribute('contenteditable', 'false');
    await expect(
      within(dialog).queryByRole('button', { name: 'Save' }),
    ).toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  },
};

/**
 * An end of a Knows edge: first the node types that the protocol's stages
 * connect with Knows edges, with those stages; then the chosen type's label.
 */
export const EndOfAnEdge: Story = {
  render: () => (
    <CodebookDefinitionStoryHost person={asSomebody}>
      <PillHarness
        roles={['edge', 'edgeFrom', 'edgeTo']}
        types={{ edge: KNOWS }}
        valueName={FIRST_END_LABEL}
        Editor={LabelDialog}
      />
    </CodebookDefinitionStoryHost>
  ),
  play: async ({ canvasElement }) => {
    const choice = within(
      await openPill(
        canvasElement,
        'Which node type’s label do you want to edit?',
      ),
    );
    await expect(
      choice.getByText(/The first node of a knows edge can be a node/),
    ).toBeVisible();
    const person = await choice.findByRole('button', { name: /^person/ });
    // The whole line, so that the words joining the stages are checked too.
    await expect(
      within(person).getByText(
        'Connected by knows edges on the stages "Sociogram", "Dyad Census", "One to Many Dyad Census", and "Tie-Strength Census"',
      ),
    ).toBeVisible();
    await userEvent.click(person);
    const dialog = await within(canvasElement.ownerDocument.body).findByRole(
      'dialog',
      { name: 'Label of person nodes' },
    );
    await expect(
      within(dialog).getByRole('textbox', { name: 'Label' }),
    ).toHaveTextContent('Somebody');
  },
};
