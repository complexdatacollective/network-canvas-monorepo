import type { Meta, StoryObj } from '@storybook/react-vite';
import { useCallback, useEffect, useRef } from 'react';
import { action } from 'storybook/actions';
import { expect, screen, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { enqueueProtocolValidationDialogEvent } from '~/utils/protocolValidationDialogQueue';

import { showProtocolOpenResultDialog } from './protocolOpenDialogs';
import ProtocolValidationDialogReporter from './ProtocolValidationDialogReporter';

// What `validateProtocol` reports for the Sample Protocol once it is broken in
// the way that each name says.
const ONE_ERROR =
  'stages.29.prompts.0.variable: This setting uses an attribute that is not in the codebook. Choose another attribute.';

const NODE_TYPE_MISSING = [
  'codebook.edge.157d8e4a-f48c-4b80-afe8-d2a3a498f782.endpointRules.0.sourceType: Edge type "visits" has a connection rule naming node type "3d5c30be-e733-490e-868d-fcc0dc3d5a4d", which does not exist.',
  'stages.6.quickAdd: This setting uses an attribute that is not in the codebook. Choose another attribute.',
  'stages.8.quickAdd: This setting uses an attribute that is not in the codebook. Choose another attribute.',
  'stages.8.prompts.0.additionalAttributes.0.variable: This setting uses an attribute that is not in the codebook. Choose another attribute.',
  'stages.23.prompts.0.highlight.0.variable: This setting uses an attribute that is not in the codebook. Choose another attribute.',
  'stages.30.prompts.0.otherVariable: This setting uses an attribute that is not in the codebook. Choose another attribute.',
  'stages.34.presets.0.highlight.0.attributes.0.variable: This setting uses an attribute that is not in the codebook. Choose another attribute.',
  'stages.6.subject: This stage is about a node or edge type that is not in the codebook.',
  'stages.8.subject: This stage is about a node or edge type that is not in the codebook.',
  'stages.17.subject: This stage is about a node or edge type that is not in the codebook.',
  'stages.22.prompts.0.focalTypes.0: Focal node type "3d5c30be-e733-490e-868d-fcc0dc3d5a4d" is not defined in the codebook. Remove it from the focal node types.',
  'stages.32.filter.rules.0.options.type: This rule is about a node type that is not in the codebook.',
  'stages.32.skipLogic.filter.rules.1.options.attribute: This rule is about an attribute that is not in the codebook.',
  'stages.34.subject: This stage is about a node or edge type that is not in the codebook.',
].join('\n');

const SCHEMA_ERRORS = [
  'stages.0: Unrecognized key: "colour"',
  'stages.2.label: Too small: expected string to have >=1 characters',
].join('\n');

const CHECK_FAILED =
  'Protocol validation could not be completed: Failed to fetch dynamically imported module';

type StoryArgs = {
  /** The errors, one on each line, as validation reports them. */
  errors: string;
};

/** The dialog for an edit that made the open protocol invalid. */
const WhileEditing = ({ errors }: StoryArgs) => {
  const open = useCallback(() => {
    const id = crypto.randomUUID();
    enqueueProtocolValidationDialogEvent({
      type: 'open',
      id,
      errorMessage: errors,
      onRevert: action('onRevert'),
      onReturnToStart: () => {
        action('onReturnToStart')();
        // The dialog then changes the address to the start screen, which
        // would take the story's own address from the frame.
        const { href } = window.location;
        setTimeout(() => window.history.replaceState(null, '', href));
      },
      onClose: action('onClose'),
    });
    return id;
  }, [errors]);

  useEffect(() => {
    const id = open();
    return () => enqueueProtocolValidationDialogEvent({ type: 'close', id });
  }, [open]);

  return (
    <>
      <Button onClick={open}>Show the dialog again</Button>
      <ProtocolValidationDialogReporter />
    </>
  );
};

/** The dialog for a protocol file that could not be opened. */
const WhileOpening = ({ errors }: StoryArgs) => {
  const { openDialog } = useDialog();
  const opened = useRef(false);
  const open = useCallback(
    () =>
      void showProtocolOpenResultDialog({
        result: { status: 'validation-error', message: errors },
        openDialog,
      }),
    [errors, openDialog],
  );

  useEffect(() => {
    // Strict mode runs an effect twice, which would open two dialogs.
    if (opened.current) return;
    opened.current = true;
    open();
  }, [open]);

  return <Button onClick={open}>Show the dialog again</Button>;
};

const meta = {
  title: 'Components/Protocol validation errors',
  parameters: { layout: 'centered' },
  argTypes: { errors: { control: { type: 'text' } } },
  render: (args) => <WhileEditing {...args} />,
} satisfies Meta<StoryArgs>;

export default meta;

type Story = StoryObj<typeof meta>;

// The dialog animates in, so its contents are not visible at once.
const showsTheErrors: Story['play'] = async ({ args }) => {
  const [first = ''] = args.errors.split('\n');
  await waitFor(() =>
    expect(
      within(screen.getByRole('dialog')).getByText((text) =>
        text.includes(first),
      ),
    ).toBeVisible(),
  );
};

/** An edit left one setting with an attribute that no longer exists. */
export const WhileEditingOneError: Story = {
  args: { errors: ONE_ERROR },
  play: showsTheErrors,
};

/** One missing node type causes an error in every place that uses it. */
export const WhileEditingManyErrors: Story = {
  args: { errors: NODE_TYPE_MISSING },
  play: showsTheErrors,
};

/** Errors in the structure of the protocol, which have no written message. */
export const WhileEditingSchemaErrors: Story = {
  args: { errors: SCHEMA_ERRORS },
  play: showsTheErrors,
};

/** The check itself failed, so the state of the protocol is not known. */
export const WhileEditingCheckFailed: Story = {
  args: { errors: CHECK_FAILED },
  play: showsTheErrors,
};

/** A protocol file with errors cannot be opened. */
export const WhileOpeningAFile: Story = {
  args: { errors: NODE_TYPE_MISSING },
  render: (args) => <WhileOpening {...args} />,
  play: async () => {
    await waitFor(() =>
      expect(
        within(screen.getByRole('dialog')).getByRole('button', { name: 'OK' }),
      ).toBeVisible(),
    );
  },
};
