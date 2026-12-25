import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useEffect, useRef } from 'react';
import { expect, fn, screen, userEvent, waitFor } from 'storybook/test';

import { storyParameters } from '~/app/dashboard/protocols/_components/testing/storyParameters';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';

import { useImportQuestions } from './useImportQuestions';

function UpgradeQuestion({
  onAnswer,
}: {
  onAnswer: (locale: string | null) => void;
}) {
  const { askToUpgrade, dialogs } = useImportQuestions({});
  const isAsked = useRef(false);
  useEffect(() => {
    if (isAsked.current) return;
    isAsked.current = true;
    void askToUpgrade({
      fileName: 'redes-de-apoyo.netcanvas',
      upgrade: {
        notes: [],
        preview: {
          stageChanges: [],
          optionValueChanges: [
            {
              owner: 'person',
              attribute: 'support',
              from: 'money ',
              to: 'money',
            },
          ],
          dataFileAttributes: [],
        },
      },
    }).then(onAnswer);
  });
  return dialogs;
}

const meta = {
  title: 'Dashboard/Protocols/Import upgrade dialog',
  component: UpgradeQuestion,
  decorators: [withFrescoLocale],
  parameters: storyParameters,
  globals: { viewport: { value: 'wide' } },
  args: { onAnswer: fn() },
} satisfies Meta<typeof UpgradeQuestion>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoLanguageChosen: Story = {
  play: async () => {
    // The dialog first loads the messages of the protocol editor.
    await screen.findByRole(
      'dialog',
      { name: /redes-de-apoyo/ },
      { timeout: 10_000 },
    );
    await expect(
      screen.getByRole('combobox', { name: 'Language of the protocol' }),
    ).toHaveTextContent('Choose a language');
  },
};

export const LanguageIsRequired: Story = {
  play: async (context) => {
    await NoLanguageChosen.play?.(context);
    const upgrade = screen.getByRole('button', { name: 'Upgrade and import' });
    await userEvent.click(upgrade);
    const language = screen.getByRole('combobox', {
      name: 'Language of the protocol',
    });
    await waitFor(() => expect(language).toBeInvalid());
    await expect(context.args.onAnswer).not.toHaveBeenCalled();
  },
};

export const LanguageChosen: Story = {
  play: async (context) => {
    await NoLanguageChosen.play?.(context);
    await userEvent.click(
      screen.getByRole('combobox', { name: 'Language of the protocol' }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: /^Spanish \(es\)/ }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Upgrade and import' }),
    );
    await waitFor(() =>
      expect(context.args.onAnswer).toHaveBeenCalledWith('es'),
    );
  },
};
