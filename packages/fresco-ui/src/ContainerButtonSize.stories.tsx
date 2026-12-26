import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor } from 'storybook/test';

import { Button } from './Button';
import { ButtonSizeByAction } from './ContainerButtonSize';
import DialogProvider, { type AnyDialog } from './dialogs/DialogProvider';
import useDialog from './dialogs/useDialog';
import Field from './form/Field/Field';
import InputField from './form/fields/InputField';
import Paragraph from './typography/Paragraph';

type StoryArgs = {
  /** Whether the app has opted in to `ButtonSizeByAction`. */
  byAction: boolean;
  dialog: AnyDialog;
};

const choice: AnyDialog = {
  type: 'choice',
  title: 'Delete this protocol?',
  description: 'The interviews that use the protocol are also deleted.',
  intent: 'destructive',
  actions: {
    primary: { label: 'Delete protocol', value: 'delete' },
    secondary: { label: 'Export first', value: 'export' },
    cancel: { label: 'Cancel', value: null },
  },
};

const form: AnyDialog = {
  type: 'form',
  title: 'Rename protocol',
  submitLabel: 'Rename',
  children: <Field component={InputField} name="name" label="Name" />,
};

const wizard: AnyDialog = {
  type: 'wizard',
  title: 'Set up two-factor authentication',
  steps: [
    {
      title: 'Scan the code',
      content: () => (
        <Paragraph>Scan the code with your authenticator app.</Paragraph>
      ),
    },
    {
      title: 'Enter the code',
      content: () => <Paragraph>Enter the code that your app shows.</Paragraph>,
      nextLabel: 'Verify',
    },
  ],
};

function OpenDialog({ dialog }: { dialog: AnyDialog }) {
  const { openDialog } = useDialog();
  return <Button onClick={() => void openDialog(dialog)}>Open dialog</Button>;
}

const meta: Meta<StoryArgs> = {
  title: 'Systems/Dialogs/Button size by action',
  parameters: { layout: 'centered' },
  args: { byAction: true, dialog: choice },
  argTypes: { dialog: { control: false } },
  render: ({ byAction, dialog }) => (
    <ButtonSizeByAction enabled={byAction}>
      <DialogProvider>
        <OpenDialog dialog={dialog} />
      </DialogProvider>
    </ButtonSizeByAction>
  ),
};

export default meta;

type Story = StoryObj<StoryArgs>;

const open = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Open dialog' }));
  await screen.findByRole('button', { name: 'Cancel' });
};

const rect = (name: string) =>
  screen.getByRole('button', { name }).getBoundingClientRect();

const middle = (name: string) => {
  const { top, height } = rect(name);
  return top + height / 2;
};

const expectOneCenteredRow = async (small: string[], medium: string) => {
  await waitFor(async () => {
    for (const name of small) {
      await expect(rect(name).height).toBeLessThan(rect(medium).height);
      await expect(Math.abs(middle(name) - middle(medium))).toBeLessThan(1);
    }
  });
};

const expectOneColumn = async (small: string, medium: string) => {
  await waitFor(async () => {
    await expect(rect(small).height).toBeLessThan(rect(medium).height);
    await expect(rect(small).bottom).toBeLessThanOrEqual(rect(medium).top);
    await expect(Math.abs(rect(small).width - rect(medium).width)).toBeLessThan(
      1,
    );
  });
};

const narrow = { viewport: { value: 'mobile1', isRotated: false } };

/** The confirming button is medium, and every other button is small. */
export const Choice: Story = {
  play: async () => {
    await open();
    await expectOneCenteredRow(['Cancel', 'Export first'], 'Delete protocol');
  },
};

export const ChoiceNarrow: Story = {
  globals: narrow,
  play: async () => {
    await open();
    await expectOneColumn('Cancel', 'Delete protocol');
  },
};

export const Form: Story = {
  args: { dialog: form },
  play: async () => {
    await open();
    await expectOneCenteredRow(['Cancel'], 'Rename');
  },
};

export const FormNarrow: Story = {
  args: { dialog: form },
  globals: narrow,
  play: async () => {
    await open();
    await expectOneColumn('Cancel', 'Rename');
  },
};

export const Wizard: Story = {
  args: { dialog: wizard },
  play: async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('button', { name: 'Verify' });
    await expectOneCenteredRow(['Cancel', 'Back'], 'Verify');
  },
};

export const WizardNarrow: Story = {
  args: { dialog: wizard },
  globals: narrow,
  play: async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('button', { name: 'Verify' });
    await expectOneColumn('Cancel', 'Verify');
  },
};

/** Without the option, every button of a dialog is medium. */
export const NotOptedIn: Story = {
  args: { byAction: false },
  play: async () => {
    await open();
    await waitFor(async () => {
      await expect(rect('Cancel').height).toBe(rect('Delete protocol').height);
    });
  },
};
