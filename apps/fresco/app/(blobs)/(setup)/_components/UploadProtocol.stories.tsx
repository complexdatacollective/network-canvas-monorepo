import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, within } from 'storybook/test';

import Surface from '@codaco/fresco-ui/layout/Surface';
import { storyParameters } from '~/app/dashboard/protocols/_components/testing/storyParameters';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';

import UploadProtocol from './OnboardSteps/UploadProtocol';

const meta = {
  title: 'Setup/Upload protocol',
  component: UploadProtocol,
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
  args: { storageReady: true },
} satisfies Meta<typeof UploadProtocol>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Wide: Story = {
  globals: { viewport: { value: 'wide' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('button', { name: 'Browse files' }),
    ).toBeVisible();
    await expect(
      canvas.getByRole('button', { name: 'Continue' }),
    ).toBeVisible();
  },
};

export const OnAPhone: Story = {
  globals: { viewport: { value: 'phone' } },
};
