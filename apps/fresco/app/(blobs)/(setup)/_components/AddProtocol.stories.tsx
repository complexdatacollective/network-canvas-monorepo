import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, userEvent, within } from 'storybook/test';

import Surface from '@codaco/fresco-ui/layout/Surface';
import { exampleTemplates } from '~/app/dashboard/protocols/_components/testing/exampleTemplates';
import {
  care,
  isolation,
} from '~/app/dashboard/protocols/_components/testing/listedProtocols';
import { storyParameters } from '~/app/dashboard/protocols/_components/testing/storyParameters';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';

import AddProtocol from './OnboardSteps/AddProtocol';

const meta = {
  title: 'Setup/Add a protocol',
  component: AddProtocol,
  decorators: [
    (Story) => (
      <div className="flex justify-center p-6">
        <Surface noContainer className="w-full max-w-4xl">
          <Story />
        </Surface>
      </div>
    ),
    withFrescoLocale,
  ],
  parameters: storyParameters,
  globals: { viewport: { value: 'wide' } },
  args: { protocols: [], templates: exampleTemplates, storageReady: true },
} satisfies Meta<typeof AddProtocol>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoProtocolYet: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Browse templates' }),
    );
    await expect(
      await canvas.findByRole(
        'button',
        { name: 'Use this template' },
        { timeout: 10_000 },
      ),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Back' }));
    await expect(
      canvas.getByRole('button', { name: 'Browse templates' }),
    ).toBeVisible();
  },
};

export const WithProtocols: Story = {
  args: { protocols: [isolation, care] },
};

export const WithoutStorage: Story = {
  args: { storageReady: false },
};

export const OnAPhone: Story = {
  ...WithProtocols,
  globals: { viewport: { value: 'phone' } },
};
