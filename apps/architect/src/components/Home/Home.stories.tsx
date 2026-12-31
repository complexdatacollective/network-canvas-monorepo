import { Toast } from '@base-ui/react/toast';
import { configureStore } from '@reduxjs/toolkit';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Provider } from 'react-redux';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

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
  beforeEach: async () => {
    // Every page has an address of its own, and Storybook's own address has to
    // be there again for the next story.
    const address = window.location.href;
    await saveProtocols(0);
    return () => window.history.replaceState(null, '', address);
  },
} satisfies Meta<typeof StartScreen>;

export default meta;

type Story = StoryObj<typeof meta>;

type Canvas = Parameters<NonNullable<Story['play']>>[0]['canvas'];

/** The button whose name starts with this. A tile has a second line. */
const press = async (canvas: Canvas, name: string) =>
  userEvent.click(
    await canvas.findByRole('button', {
      name: (accessibleName) => accessibleName.startsWith(name),
    }),
  );
/** Waits until this is the only page. */
const page = (canvas: Canvas, title: string) =>
  waitFor(async () => {
    const titles = canvas.getAllByRole('heading', { level: 1, hidden: true });
    await expect(titles.map(({ textContent }) => textContent)).toEqual([title]);
  });
const goToTemplates = async (canvas: Canvas) => {
  await press(canvas, 'Create a new protocol');
  await page(canvas, 'How do you want to start?');
  await press(canvas, 'Use a template');
  await page(canvas, 'Choose a template');
};
const goToSavedProtocols = async (canvas: Canvas) => {
  await press(canvas, 'Open an existing protocol');
  await page(canvas, 'Open a protocol');
};

/** The first page, with the three ways into a protocol. */
export const Cover: Story = {
  play: async ({ canvas }) => {
    await page(canvas, 'Design your network interview');
    for (const name of [
      /^Create a new protocol/,
      /^Open an existing protocol/,
      /^Open the Sample Protocol/,
    ]) {
      // It arrives after the page does.
      await waitFor(() =>
        expect(canvas.getByRole('button', { name })).toBeVisible(),
      );
    }
  },
};

/** The first page with a card for the protocol that was edited last. */
export const CoverWithRecentProtocol: Story = {
  beforeEach: async () => {
    await saveProtocols(2);
    return () => saveProtocols(0);
  },
  play: async (context) => {
    await Cover.play?.(context);
    await expect(
      context.canvas.getByRole('button', { name: /^Continue editing/ }),
    ).toHaveTextContent('Rural Carers Study');
  },
};

/** The first page in the dark theme. */
export const DarkCover: Story = {
  globals: { colorScheme: 'dark' },
  play: async (context) => {
    await Cover.play?.(context);
    await expect(document.documentElement).toHaveAttribute(
      'data-theme',
      'dark',
    );
  },
};

/** The page “How do you want to start?”, and the way back from it. */
export const Create: Story = {
  play: async ({ canvas }) => {
    await press(canvas, 'Create a new protocol');
    await page(canvas, 'How do you want to start?');
    await press(canvas, 'Back');
    await page(canvas, 'Design your network interview');
    const create = canvas.getByRole('button', {
      name: /^Create a new protocol/,
    });
    await expect(create).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await page(canvas, 'How do you want to start?');
    await expect(
      canvas.getByRole('heading', { name: 'How do you want to start?' }),
    ).toHaveFocus();
    // The last part of the page to arrive.
    await waitFor(() =>
      expect(
        canvas.getByRole('button', { name: /^Use a template/ }),
      ).toHaveStyle({ opacity: '1', transform: 'none' }),
    );
  },
};

/** The page with the templates. */
export const Templates: Story = {
  play: async ({ canvas }) => {
    await goToTemplates(canvas);
    const wall = canvas.getByRole('list', { name: 'Protocol templates' });
    await expect(within(wall).getAllByRole('listitem')).toHaveLength(
      BUNDLED_TEMPLATES.length,
    );
  },
};

/** The same page in the dark theme, in which each card has other papers. */
export const DarkTemplates: Story = {
  globals: { colorScheme: 'dark' },
  play: Templates.play,
};

/** A template that has been opened to see what is in it. */
export const OpenTemplate: Story = {
  play: async ({ canvas }) => {
    await goToTemplates(canvas);
    await press(canvas, 'Care & Support Networks');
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
    await goToTemplates(canvas);
    await userEvent.click(
      canvas.getByRole('combobox', { name: 'Filter by feature' }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'Encrypted names' }),
    );
    await canvas.findByText('2 of 9 templates');
  },
};

/** The page with the saved protocols. */
export const SavedProtocols: Story = {
  beforeEach: async () => {
    await saveProtocols(PROTOCOL_NAMES.length);
    return () => saveProtocols(0);
  },
  play: async ({ canvas }) => {
    await goToSavedProtocols(canvas);
    const list = canvas.getByRole('grid', { name: 'Your protocols' });
    await expect(within(list).getAllByRole('gridcell')).toHaveLength(
      PROTOCOL_NAMES.length,
    );
  },
};

/** The same page after the last saved protocol has been removed. */
export const NoSavedProtocols: Story = {
  beforeEach: async () => {
    await saveProtocols(1);
    return () => saveProtocols(0);
  },
  play: async ({ canvas }) => {
    await goToSavedProtocols(canvas);
    await saveProtocols(0);
    await canvas.findByText('You have no saved protocols yet');
    await waitFor(() =>
      expect(canvas.queryByRole('grid')).not.toBeInTheDocument(),
    );
    await page(canvas, 'Open a protocol');
  },
};
