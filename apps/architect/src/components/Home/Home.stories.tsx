import { Toast } from '@base-ui/react/toast';
import { configureStore } from '@reduxjs/toolkit';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Provider } from 'react-redux';
import { expect, screen, userEvent, within } from 'storybook/test';

import { AppUpdateProvider } from '~/components/AppUpdate/AppUpdateProvider';
import { ActionToolbarProvider } from '~/components/ProjectNav/ActionToolbar';
import { BUNDLED_TEMPLATES } from '~/templates';
import { assetDb } from '~/utils/assetDB';

import Home from './Home';

const createStore = () =>
  configureStore({ reducer: { app: () => ({ storageUnavailable: false }) } });

const StartScreen = () => {
  const [store] = useState(createStore);
  return (
    <Provider store={store}>
      <AppUpdateProvider>
        <Toast.Provider>
          <ActionToolbarProvider>
            <div className="h-dvh">
              <Home />
            </div>
          </ActionToolbarProvider>
        </Toast.Provider>
      </AppUpdateProvider>
    </Provider>
  );
};

const HOUR = 60 * 60 * 1000;
const PROTOCOL_NAMES = [
  'Rural Carers Study',
  'Campus Friendships, Wave 2',
  'Harm Reduction Pilot',
  'Diaspora Ties',
  'Older Adults, Wave 1',
];

/** Replaces the saved protocols of the page that Storybook runs in. */
const saveProtocols = async (count: number) => {
  const [template] = BUNDLED_TEMPLATES;
  if (!template) throw new Error('No bundled templates');
  await assetDb.protocols.clear();
  await assetDb.protocols.bulkPut(
    PROTOCOL_NAMES.slice(0, count).map((name, index) => {
      const editedAt = Date.now() - (index * 30 + 2) * HOUR;
      return {
        id: `story-protocol-${index}`,
        name,
        protocol: { ...template.protocol, name },
        schemaVersion: template.protocol.schemaVersion,
        createdAt: editedAt,
        updatedAt: editedAt,
      };
    }),
  );
};

const meta = {
  title: 'Screens/Home',
  component: StartScreen,
  parameters: { layout: 'fullscreen' },
  beforeEach: () => saveProtocols(0),
} satisfies Meta<typeof StartScreen>;

export default meta;

type Story = StoryObj<typeof meta>;

/** A researcher who has not saved a protocol yet. */
export const FirstVisit: Story = {
  play: async () => {
    await screen.findByRole('heading', {
      name: 'Design your network interview',
    });
  },
};

/** A researcher who has more protocols than the panel lists. */
export const Returning: Story = {
  beforeEach: async () => {
    await saveProtocols(PROTOCOL_NAMES.length);
    return () => saveProtocols(0);
  },
  play: async () => {
    await screen.findByRole('heading', { name: 'Welcome back' });
    await expect(
      screen.getByRole('button', { name: 'See all 5 protocols' }),
    ).toBeVisible();
  },
};

/** A template that has been opened to see what is in it. */
export const OpenTemplate: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(
      await canvas.findByRole('button', { name: /^Care & Support Networks/ }),
    );
    const card = canvas.getByRole('region', {
      name: 'Care & Support Networks',
    });
    await expect(
      within(card).getByRole('button', { name: 'Use this template' }),
    ).toBeVisible();
  },
};

/** The templates that have a feature stand out from the others. */
export const Filtered: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(
      await canvas.findByRole('combobox', { name: 'Filter by feature' }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'Encrypted names' }),
    );
    await canvas.findByText('2 of 9 templates');
  },
};
