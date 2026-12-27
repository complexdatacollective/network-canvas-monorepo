import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

import { withFrescoLocale } from '~/i18n/withFrescoLocale';

import FirstRun from './FirstRun';
import { exampleTemplates } from './testing/exampleTemplates';
import { storyParameters } from './testing/storyParameters';

const meta = {
  title: 'Dashboard/Protocols/First run',
  component: FirstRun,
  decorators: [
    (Story) => (
      <div className="p-6">
        <Story />
      </div>
    ),
    withFrescoLocale,
  ],
  parameters: storyParameters,
  globals: { viewport: { value: 'wide' } },
  args: {
    storageReady: true,
    templates: exampleTemplates,
    onCreated: fn(),
    onImport: fn(),
  },
} satisfies Meta<typeof FirstRun>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithStorage: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Import' }));
    await expect(args.onImport).toHaveBeenCalledOnce();
    const open = canvas.getByRole('button', {
      name: 'Use the sample protocol',
    });
    await userEvent.click(open);
    const dialog = await screen.findByRole('dialog', undefined, {
      timeout: 10_000,
    });
    await waitFor(() => expect(dialog).toBeVisible());
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(open).toHaveFocus());
  },
};

/** The sample protocol contains files, and Fresco has no place for them. */
export const WithoutStorage: Story = {
  args: { storageReady: false },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', {
      name: 'Use the sample protocol',
    });
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(button).toHaveAccessibleDescription(
      'This protocol contains files. Set up file storage first.',
    );
    await userEvent.click(button);
    await expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  },
};
