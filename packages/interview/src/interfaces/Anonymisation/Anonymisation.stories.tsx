import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo } from 'react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { SuperJSON } from 'superjson';

import { SyntheticInterview } from '@codaco/protocol-utilities';

import EncryptedStoryInterviewShell from '../../storybook-support/EncryptedStoryInterviewShell';
import StoryInterviewShell from '../../storybook-support/StoryInterviewShell';

type StoryArgs = {
  /** Markdown the participant reads; its `#` heading is the stage title. */
  explanationText: string;
  /** The stage's own minimum passphrase length, replacing the default. */
  minLength?: number;
};

function buildInterview(args: StoryArgs) {
  const interview = new SyntheticInterview();

  interview.addInformationStage({
    title: 'Welcome',
    text: 'Before the anonymisation stage.',
  });

  interview.addStage('Anonymisation', {
    explanationText: args.explanationText,
    ...(args.minLength !== undefined && {
      validation: { minLength: args.minLength },
    }),
  });

  interview.addInformationStage({
    title: 'Complete',
    text: 'After the anonymisation stage.',
  });

  return interview;
}

const AnonymisationStoryWrapper = (args: StoryArgs) => {
  const configKey = JSON.stringify(args);

  // eslint-disable-next-line react-hooks/exhaustive-deps, react/memo-dependencies -- configKey changes when an arg does; the args object is new on every render
  const interview = useMemo(() => buildInterview(args), [configKey]);
  const rawPayload = useMemo(
    () =>
      SuperJSON.stringify(interview.getInterviewPayload({ currentStep: 1 })),
    [interview],
  );

  return (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell rawPayload={rawPayload} />
    </div>
  );
};

const meta: Meta<StoryArgs> = {
  title: 'Interfaces/Anonymisation',
  parameters: {
    layout: 'fullscreen',
  },
  argTypes: {
    explanationText: {
      control: 'text',
      description:
        'Explanation text (markdown). A level-1 heading (`# …`) is shown as the stage title.',
    },
    minLength: {
      control: 'number',
      description:
        'Minimum passphrase length set by the stage (`validation.minLength`). Without one, a new passphrase must be at least 8 characters.',
    },
  },
  args: {
    explanationText:
      '# Data Anonymisation\n\nYour data will be anonymised using a **passphrase** that you create below.\n\nThis passphrase is used to generate a unique encryption key that replaces any identifying information in your responses. Only someone with the same passphrase can link your data back to you.\n\nPlease choose a passphrase that is memorable but not easily guessed.',
  },
};

export default meta;
type Story = StoryObj<StoryArgs>;

const PASSPHRASE = 'correct horse battery staple';

// Each label also carries a visual required marker.
const findPassphraseField = (canvas: ReturnType<typeof within>) =>
  canvas.findByLabelText(
    /^Passphrase/,
    { selector: 'input' },
    { timeout: 10_000 },
  );

const CONFIRM_LABEL = /^Confirm Passphrase/;

// One message covers choosing a passphrase and entering it again. A toast
// shows it, in a portal outside the story's own element.
const PASSPHRASE_ACCEPTED = 'Passphrase accepted! Click "Next" to continue.';
const ANY_SUCCESS = /Passphrase accepted/;

/**
 * Submits the passphrase form and waits for the check to show as under way
 * and then to finish with a success toast that says the passphrase was
 * accepted. The toast does not take focus.
 */
async function submitAndWaitForAcceptance(canvas: ReturnType<typeof within>) {
  await userEvent.click(canvas.getByRole('button', { name: 'Submit' }));
  await expect(
    await canvas.findByText('Checking your passphrase…'),
  ).toBeInTheDocument();
  const toast = await screen.findByRole(
    'dialog',
    { name: PASSPHRASE_ACCEPTED },
    { timeout: 10_000 },
  );
  await expect(toast).not.toContainElement(
    toast.ownerDocument.activeElement as HTMLElement | null,
  );
  // The form has gone, and the toast is the only place that says so.
  await waitFor(() =>
    expect(
      canvas.queryByRole('button', { name: 'Submit' }),
    ).not.toBeInTheDocument(),
  );
  for (const message of screen.getAllByText(ANY_SUCCESS)) {
    await expect(toast).toContainElement(message);
  }
}

export const Default: Story = {
  render: (args) => <AnonymisationStoryWrapper {...args} />,
};

/**
 * The arrow on the button that moves on points the way reading goes: to the
 * left in a right-to-left interview.
 */
export const ContinueArrowInARightToLeftInterview: Story = {
  globals: { appDirection: 'rtl' },
  render: (args) => <AnonymisationStoryWrapper {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const submit = await canvas.findByRole(
      'button',
      { name: 'Submit' },
      { timeout: 10_000 },
    );
    await expect(getComputedStyle(submit).direction).toBe('rtl');
    const arrow = submit.querySelector('svg');
    if (!arrow) throw new Error('The button has no icon');
    // Drawn pointing right, and turned round.
    await expect(getComputedStyle(arrow).rotate).toBe('180deg');
  },
};

export const MinimalExplanation: Story = {
  render: (args) => <AnonymisationStoryWrapper {...args} />,
  args: {
    explanationText:
      '# Anonymise Your Data\n\nPlease create a passphrase to protect your identity.',
  },
};

export const DetailedInstructions: Story = {
  render: (args) => <AnonymisationStoryWrapper {...args} />,
  args: {
    explanationText: [
      '# Participant Data Protection',
      '',
      '## Why Anonymisation?',
      '',
      'This study collects information about your social network. To protect',
      'your privacy and the privacy of the people you mention, we use a',
      'passphrase-based anonymisation process.',
      '',
      '## How It Works',
      '',
      '1. You create a **unique passphrase** below',
      '2. This passphrase generates a cryptographic key',
      '3. All names and identifying details are replaced with anonymous codes',
      '4. Only someone with your exact passphrase can reverse the process',
      '',
      '## Important',
      '',
      '- Choose something **memorable** — you may need it again in follow-up sessions',
      '- Do **not** share your passphrase with anyone',
      '- If you forget your passphrase, your data cannot be de-anonymised',
      '',
      '> Your passphrase is never stored. It is used only to derive the encryption key.',
    ].join('\n'),
  },
};

export const ChoosesAPassphrase: Story = {
  render: (args) => <AnonymisationStoryWrapper {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          'No passphrase has been chosen in this interview yet, so the participant chooses one and confirms it. Without a minimum set by the stage, it must be at least 8 characters. Neither field offers to save the passphrase to a password manager.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const passphrase = await findPassphraseField(canvas);
    const confirm = canvas.getByLabelText(CONFIRM_LABEL, { selector: 'input' });
    await expect(passphrase).toHaveAttribute('autocomplete', 'off');
    await expect(confirm).toHaveAttribute('autocomplete', 'off');

    await userEvent.type(passphrase, 'short');
    await userEvent.type(confirm, 'short');
    await userEvent.click(canvas.getByRole('button', { name: 'Submit' }));
    await waitFor(() =>
      expect(passphrase).toHaveAttribute('aria-invalid', 'true'),
    );
    await expect(passphrase).toHaveAccessibleDescription(
      expect.stringContaining('Enter at least 8 characters.'),
    );

    await userEvent.clear(passphrase);
    await userEvent.type(passphrase, PASSPHRASE);
    await userEvent.clear(confirm);
    await userEvent.type(confirm, PASSPHRASE);
    await submitAndWaitForAcceptance(canvas);
  },
};

export const ShorterMinimumLength: Story = {
  render: (args) => <AnonymisationStoryWrapper {...args} />,
  args: { minLength: 4 },
  parameters: {
    docs: {
      description: {
        story:
          'The stage sets its own minimum length of 4 characters, which replaces the default of 8: a 3-character passphrase is turned away, a 4-character one is accepted.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const passphrase = await findPassphraseField(canvas);
    const confirm = canvas.getByLabelText(CONFIRM_LABEL, { selector: 'input' });

    await userEvent.type(passphrase, 'abc');
    await userEvent.type(confirm, 'abc');
    await userEvent.click(canvas.getByRole('button', { name: 'Submit' }));
    await waitFor(() =>
      expect(passphrase).toHaveAttribute('aria-invalid', 'true'),
    );
    await expect(passphrase).toHaveAccessibleDescription(
      expect.stringContaining('Enter at least 4 characters.'),
    );

    await userEvent.type(passphrase, 'd');
    await userEvent.type(confirm, 'd');
    await submitAndWaitForAcceptance(canvas);
  },
};

export const ReturnsToTheStage: Story = {
  render: (args) => <AnonymisationStoryWrapper {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          'The participant chooses a passphrase, moves on, and comes back. The passphrase is still in force, so the stage shows only its explanation. The toast that said the passphrase was accepted closed when the participant left the stage, and it is not shown again.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const passphrase = await findPassphraseField(canvas);
    await userEvent.type(passphrase, PASSPHRASE);
    await userEvent.type(
      canvas.getByLabelText(CONFIRM_LABEL, { selector: 'input' }),
      PASSPHRASE,
    );
    await submitAndWaitForAcceptance(canvas);

    await userEvent.click(canvas.getByTestId('next-button'));
    await expect(
      await canvas.findByRole('heading', { name: 'Complete' }),
    ).toBeInTheDocument();
    // The toast went with the stage.
    await waitFor(() =>
      expect(screen.queryByText(ANY_SUCCESS)).not.toBeInTheDocument(),
    );
    await userEvent.click(canvas.getByTestId('previous-button'));

    await expect(
      await canvas.findByRole(
        'heading',
        { name: 'Data Anonymisation' },
        { timeout: 10_000 },
      ),
    ).toBeInTheDocument();
    // Once the stage has marked itself ready, as it does when it mounts with
    // the passphrase in force, it has had its chance to show the toast.
    await waitFor(() =>
      expect(canvas.getByTestId('next-button')).toHaveAccessibleDescription(
        'You can continue to the next step.',
      ),
    );
    await expect(screen.queryByText(ANY_SUCCESS)).not.toBeInTheDocument();
    await expect(
      canvas.queryByRole('button', { name: 'Submit' }),
    ).not.toBeInTheDocument();
    await expect(
      canvas.queryByText('Checking your passphrase…'),
    ).not.toBeInTheDocument();
    await expect(
      canvas.queryByLabelText(/^Passphrase/, { selector: 'input' }),
    ).not.toBeInTheDocument();
  },
};

function buildResumedInterview() {
  const interview = new SyntheticInterview();
  const person = interview.addNodeType({ name: 'Person' });
  const name = person.addVariable({
    name: 'name',
    type: 'text',
    encrypted: true,
  });
  interview.addStage('Anonymisation', {
    explanationText:
      '# Protect your answers\n\nEnter the passphrase you chose earlier in this interview.',
  });
  const generator = interview.addStage('NameGeneratorQuickAdd', {
    subject: { entity: 'node', types: [person.id] },
    quickAdd: name.id,
  });
  generator.addPrompt({ text: 'Who do you spend your free time with?' });
  interview.addManualNode(
    generator.id,
    person.id,
    'alice',
    { [name.id]: 'Alice' },
    { promptIndices: [0] },
  );
  return { interview, encryptedVariableIds: [name.id] };
}

export const ResumedWithProtectedAnswers: Story = {
  render: () => (
    <EncryptedStoryInterviewShell
      build={buildResumedInterview}
      passphrase={PASSPHRASE}
      currentStep={0}
    />
  ),
  parameters: {
    docs: {
      description: {
        story: `A passphrase ("${PASSPHRASE}") was chosen earlier in this interview, and is no longer in memory. The stage asks for it again, once and without length rules, and says that some answers are protected by it. A different passphrase is turned away with the reason under the field; the original one is accepted.`,
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const passphrase = await findPassphraseField(canvas);
    await expect(passphrase).toHaveAttribute('autocomplete', 'off');
    // The stage says why the passphrase is needed, not how to keep a new one
    // safe. Looked for in the stage's form, because the navigation also gives
    // the same sentence to screen readers.
    const form = within(passphrase.closest('form') ?? canvasElement);
    await expect(
      form.getByText(
        'Some answers here are protected by your passphrase. Enter your passphrase to see and change them.',
      ),
    ).toBeVisible();
    await expect(form.queryByText(/Keep it safe/)).not.toBeInTheDocument();
    await expect(
      canvas.queryByLabelText(CONFIRM_LABEL, { selector: 'input' }),
    ).not.toBeInTheDocument();

    // Shorter than any minimum for choosing one, yet checked like any other.
    await userEvent.type(passphrase, 'nope');
    await userEvent.click(canvas.getByRole('button', { name: 'Submit' }));

    await waitFor(
      () => expect(passphrase).toHaveAttribute('aria-invalid', 'true'),
      { timeout: 10_000 },
    );
    await expect(passphrase).toHaveAccessibleDescription(
      expect.stringContaining(
        'This passphrase does not match the one used earlier in this interview.',
      ),
    );
    await expect(passphrase).not.toHaveAccessibleDescription(
      expect.stringContaining('Enter at least'),
    );
    await expect(
      canvas.queryByText('Checking your passphrase…'),
    ).not.toBeInTheDocument();
    await expect(screen.queryByText(ANY_SUCCESS)).not.toBeInTheDocument();

    await userEvent.clear(passphrase);
    await userEvent.type(passphrase, PASSPHRASE);
    await submitAndWaitForAcceptance(canvas);
  },
};
