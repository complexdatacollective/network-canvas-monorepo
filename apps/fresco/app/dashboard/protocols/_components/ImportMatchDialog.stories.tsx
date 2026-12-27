import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, fn, screen, userEvent, waitFor } from 'storybook/test';

import { withFrescoLocale } from '~/i18n/withFrescoLocale';

import ImportMatchDialog from './ImportMatchDialog';
import { storyParameters } from './testing/storyParameters';

const meta = {
  title: 'Dashboard/Protocols/Import match dialog',
  component: ImportMatchDialog,
  decorators: [withFrescoLocale],
  parameters: storyParameters,
  globals: { viewport: { value: 'wide' } },
  args: {
    open: true,
    fileName: 'care-and-support-networks.netcanvas',
    candidates: [
      {
        lineageId: 'care',
        name: 'Care & Support Networks',
        liveVersion: 2,
        reasons: ['name'],
      },
    ],
    canBeSeparate: true,
    onChoose: fn(),
    onCancel: fn(),
  },
} satisfies Meta<typeof ImportMatchDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneProtocol: Story = {
  play: async ({ args }) => {
    await userEvent.click(
      await screen.findByRole('option', { name: /As a separate protocol/ }),
    );
    await userEvent.click(screen.getByRole('button', { name: /^Import/ }));
    await waitFor(() =>
      expect(args.onChoose).toHaveBeenCalledWith({
        kind: 'separate',
      }),
    );
  },
};

export const SeveralProtocols: Story = {
  args: {
    candidates: [
      {
        lineageId: 'care',
        name: 'Care & Support Networks',
        liveVersion: 2,
        reasons: ['hash'],
      },
      {
        lineageId: 'care-2',
        name: 'Care and support of older adults in Chicago, Evanston and the northern suburbs, wave 2',
        liveVersion: 1,
        reasons: ['resources'],
      },
    ],
  },
  play: async () => {
    await expect(await screen.findAllByRole('option')).toHaveLength(3);
  },
};

export const SameName: Story = {
  args: {
    candidates: [
      {
        lineageId: 'care',
        name: 'Care & Support Networks',
        liveVersion: 2,
        reasons: ['hash'],
      },
      {
        lineageId: 'care-2',
        name: 'Care & Support Networks',
        liveVersion: null,
        reasons: ['name'],
      },
    ],
  },
  play: async () => {
    await expect(
      await screen.findByRole('option', { name: /Version 2 is live/ }),
    ).toBeVisible();
    await expect(
      screen.getByRole('option', { name: /has not been published/ }),
    ).toBeVisible();
  },
};

export const OnlyAsTheNextVersion: Story = {
  args: { canBeSeparate: false },
  play: async () => {
    await expect(
      await screen.findByRole('option', { name: /As a separate protocol/ }),
    ).toBeDisabled();
  },
};

export const OnAPhone: Story = {
  ...SeveralProtocols,
  globals: { viewport: { value: 'phone' } },
};
