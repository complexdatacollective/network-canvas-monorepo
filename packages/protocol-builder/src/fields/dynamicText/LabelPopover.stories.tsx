import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { dynamicValueNameFor } from '@codaco/protocol-validation';

import {
  CodebookDefinitionStoryHost,
  KNOWS,
  PERSON,
  PillHarness,
} from '../../codebook/codebookDefinitionStoryHost.tsx';
import { LabelPopover } from './LabelPopover.tsx';

const NODE_LABEL = dynamicValueNameFor({ kind: 'label', role: 'node' });
const FIRST_END_LABEL = dynamicValueNameFor({
  kind: 'label',
  role: 'edgeFrom',
});

/** A Label pill in the text of a stage about a Person node. */
function NodeLabelPill() {
  return (
    <CodebookDefinitionStoryHost>
      <PillHarness
        roles={['node']}
        types={{ node: PERSON }}
        valueName={NODE_LABEL}
        Popover={LabelPopover}
      />
    </CodebookDefinitionStoryHost>
  );
}

/** The same pill, where the Person node type has a label of its own. */
function CustomNodeLabelPill() {
  return (
    <CodebookDefinitionStoryHost
      person={(person) => ({ ...person, label: { 'en-US': 'Somebody' } })}
    >
      <PillHarness
        roles={['node']}
        types={{ node: PERSON }}
        valueName={NODE_LABEL}
        Popover={LabelPopover}
      />
    </CodebookDefinitionStoryHost>
  );
}

/**
 * The Label pill of the first node of a Knows edge, in the text of an Alter
 * Edge Form: the edge's ends can be nodes of any type.
 */
function EdgeEndLabelPill() {
  return (
    <CodebookDefinitionStoryHost>
      <PillHarness
        roles={['edge', 'edgeFrom', 'edgeTo']}
        types={{ edge: KNOWS }}
        valueName={FIRST_END_LABEL}
        Popover={LabelPopover}
      />
    </CodebookDefinitionStoryHost>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Label popover',
  component: NodeLabelPill,
  parameters: {
    docs: {
      description: {
        component:
          'What the Label pill of a node opens in the text of a stage: the label of the node’s type, edited as the node type editor edits it, with “Use the default label” and “Remove from this wording”. Changes reach the codebook when the popover closes, or with the stage inside a stage editor. For an end of an edge, whose node can be of any type, it first asks which node type’s label to edit.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof NodeLabelPill>;

export default meta;
type Story = StoryObj<typeof meta>;

const openPill = async (canvasElement: HTMLElement, name: string) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  // Opened once the protocol has loaded, as a researcher would see it.
  await waitFor(() =>
    expect(canvas.getByTestId('stored')).toHaveTextContent('"label":'),
  );
  await userEvent.click(await canvas.findByTestId('pill'));
  const dialog = await body.findByRole('dialog', { name });
  // The popover starts its opening transition at opacity 0, and a busy
  // runner can read it before the first frame of that transition.
  await waitFor(() => expect(dialog).toBeVisible());
  return dialog;
};

/**
 * The default label: its badge and note. Editing it makes the label the
 * node type's own, written to the codebook when the popover closes.
 */
export const DefaultLabel: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openPill(canvasElement, 'Label of a node type');
    const popover = within(dialog);
    const heading = popover.getByRole('heading', {
      name: /Label of person nodes/,
    });
    await expect(heading).toBeVisible();
    // Above what scrolls in the popover, so that it stays in sight.
    await expect(heading.closest('[data-pill-popover-heading]')).not.toBeNull();
    await expect(popover.getByText('Default label')).toBeVisible();
    await expect(
      popover.getByText(/This is the label of every person node/),
    ).toBeVisible();
    await expect(
      popover.getByRole('button', { name: 'Use the default label' }),
    ).toBeDisabled();
    await expect(canvas.getByTestId('stored')).toHaveTextContent(
      '"label":"default"',
    );

    const editor = popover.getByRole('textbox', { name: /Label/ });
    await userEvent.click(editor);
    await userEvent.keyboard('!');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() =>
      expect(canvas.getByTestId('stored')).toHaveTextContent('"en-US":'),
    );
    await expect(canvas.getByTestId('stored')).not.toHaveTextContent(
      '"label":"default"',
    );
  },
};

/** A label of the type's own goes back to the default after a question. */
export const UseTheDefaultLabel: Story = {
  render: () => <CustomNodeLabelPill />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await openPill(canvasElement, 'Label of a node type');
    const popover = within(dialog);
    await expect(popover.queryByText('Default label')).not.toBeInTheDocument();
    await userEvent.click(
      popover.getByRole('button', { name: 'Use the default label' }),
    );
    const question = await body.findByRole('dialog', {
      name: 'Use the default label?',
    });
    await userEvent.click(
      within(question).getByRole('button', { name: 'Use the default label' }),
    );
    await waitFor(() =>
      expect(popover.getByText('Default label')).toBeVisible(),
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(canvas.getByTestId('stored')).toHaveTextContent(
        '"label":"default"',
      ),
    );
  },
};

/**
 * A label of the type's own that has been emptied: the popover stays open
 * and says what to do instead.
 */
export const LabelRequired: Story = {
  render: () => <CustomNodeLabelPill />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openPill(canvasElement, 'Label of a node type');
    const popover = within(dialog);
    await userEvent.click(popover.getByRole('textbox', { name: /Label/ }));
    // Wherever the click puts the caret.
    await userEvent.keyboard(
      `${'{Backspace}'.repeat('Somebody'.length)}${'{Delete}'.repeat('Somebody'.length)}`,
    );
    await userEvent.keyboard('{Escape}');
    await expect(
      await popover.findByText('Enter the label, or use the default label.'),
    ).toBeVisible();
    await expect(dialog).toBeInTheDocument();
    await expect(canvas.getByTestId('stored')).toHaveTextContent('Somebody');
  },
};

/** “Remove from this wording” takes the pill out and keeps the label. */
export const RemoveFromThisWording: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openPill(canvasElement, 'Label of a node type');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Remove from this wording' }),
    );
    await expect(canvas.getByTestId('removed')).toHaveTextContent('removed');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await expect(canvas.getByTestId('stored')).toHaveTextContent(
      '"label":"default"',
    );
  },
};

/**
 * An end of a Knows edge: first the node types that the protocol's stages
 * connect with Knows edges, with those stages; then the chosen type's label.
 */
export const EndOfAnEdge: Story = {
  render: () => <EdgeEndLabelPill />,
  play: async ({ canvasElement }) => {
    const dialog = await openPill(canvasElement, 'Choose a node type');
    const popover = within(dialog);
    const heading = popover.getByRole('heading', {
      name: 'Which node type’s label do you want to edit?',
    });
    await expect(heading).toBeVisible();
    // Above what scrolls in the popover, so that it stays in sight.
    await expect(heading.closest('[data-pill-popover-heading]')).not.toBeNull();
    await expect(
      await popover.findByText(/The first node of a knows edge can be a node/),
    ).toBeVisible();
    const person = await popover.findByRole('button', { name: /^person/ });
    // The whole line, so that the words joining the stages are checked too.
    await expect(
      within(person).getByText(
        'Connected by knows edges on the stages "Sociogram", "Dyad Census", "One to Many Dyad Census", and "Tie-Strength Census"',
      ),
    ).toBeVisible();
    await userEvent.click(person);
    await expect(
      await popover.findByRole('heading', { name: /Label of person nodes/ }),
    ).toBeVisible();
  },
};
