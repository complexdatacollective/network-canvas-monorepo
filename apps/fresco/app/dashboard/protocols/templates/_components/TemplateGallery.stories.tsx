import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, fn, screen, userEvent, within } from 'storybook/test';

import { withFrescoLocale } from '~/i18n/withFrescoLocale';

import { exampleTemplates } from '../../_components/testing/exampleTemplates';
import { storyParameters } from '../../_components/testing/storyParameters';
import TemplateGallery from './TemplateGallery';

const meta = {
  title: 'Dashboard/Protocols/Templates',
  component: TemplateGallery,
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
  args: { templates: exampleTemplates, storageReady: true, onCreated: fn() },
} satisfies Meta<typeof TemplateGallery>;

export default meta;
type Story = StoryObj<typeof meta>;

const choose = async (canvasElement: HTMLElement, name: RegExp) => {
  const canvas = within(canvasElement);
  await userEvent.click(
    await canvas.findByRole('button', { name }, { timeout: 10_000 }),
  );
  return within(canvas.getByRole('article', { name }));
};

export const Templates: Story = {
  play: async ({ canvasElement }) => {
    const article = await choose(canvasElement, /^Risk Networks/);
    await userEvent.click(
      article.getByRole('button', { name: 'Use this template' }),
    );
    await expect(
      await screen.findByRole('dialog', undefined, { timeout: 10_000 }),
    ).toBeInTheDocument();
  },
};

/** Only a template with files needs storage. */
export const WithoutStorage: Story = {
  args: { storageReady: false },
  play: async ({ canvasElement }) => {
    const risk = await choose(canvasElement, /^Risk Networks/);
    await expect(
      risk.getByRole('button', { name: 'Use this template' }),
    ).not.toHaveAttribute('aria-disabled');
    const article = await choose(canvasElement, /^Transnational Networks/);
    await expect(
      article.getByRole('button', { name: 'Use this template' }),
    ).toHaveAccessibleDescription(
      'This protocol contains files. Set up file storage first.',
    );
  },
};

export const OnAPhone: Story = {
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    await choose(canvasElement, /^Behavioural Influence Networks/);
  },
};
