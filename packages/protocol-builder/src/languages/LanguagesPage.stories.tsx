import type { Meta, StoryObj } from '@storybook/react-vite';
import { Redacted } from 'effect';
import { useState } from 'react';
import { expect, screen, waitFor, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { EditorAccess } from '../host/editorHost.ts';
import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import { testId } from '../testing/testId.ts';
import LanguagesPage from './LanguagesPage.tsx';

const protocol: CurrentProtocol = {
  name: 'Support networks',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'es', 'ar'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [
    {
      id: testId('welcome'),
      type: 'Information',
      label: 'Welcome',
      content: { en: 'Thank you for taking part in this study.' },
    },
    {
      id: testId('thanks'),
      type: 'Information',
      label: 'Thanks',
      content: {
        en: 'You can close this window.',
        es: 'Puede cerrar esta ventana.',
        ar: 'يمكنك إغلاق هذه النافذة.',
      },
    },
  ],
};

type ExampleProps = Readonly<{
  access: EditorAccess;
  /** The server cannot be reached, so no change is saved. */
  offline?: boolean;
  /** The page was opened by a link to the translation table. */
  tableOpen?: boolean;
}>;

function LanguagesPageExample({
  access,
  offline = false,
  tableOpen = false,
}: ExampleProps) {
  const [host] = useState(() => {
    const memory = createMemoryEditorHost({ protocol, access });
    if (tableOpen) {
      memory.links.navigate({ page: 'translations', missing: { kind: 'all' } });
    }
    return offline
      ? {
          ...memory,
          edit: () =>
            Promise.resolve({ status: 'failed', retryable: true } as const),
        }
      : memory;
  });
  return (
    <EditorHostProvider host={host}>
      <DialogProvider>
        <main className="py-10">
          <LanguagesPage />
        </main>
      </DialogProvider>
    </EditorHostProvider>
  );
}

const meta = {
  title: 'Languages/Languages page',
  component: LanguagesPageExample,
  args: { access: { state: 'editing' } },
} satisfies Meta<typeof LanguagesPageExample>;

export default meta;

type Story = StoryObj<typeof meta>;
type Play = NonNullable<Story['play']>;
type PlayContext = Parameters<Play>[0];

const openTable = async ({
  canvas,
  userEvent,
}: Pick<PlayContext, 'canvas' | 'userEvent'>) => {
  await userEvent.click(
    await canvas.findByRole('link', { name: 'Open translation table' }),
  );
  return within(
    await screen.findByRole('dialog', { name: 'Translation table' }),
  );
};

const SPANISH_WELCOME = /^Stage 1 .*\bConfigure content Spanish$/;

const typeSpanishWelcome = async (
  table: Awaited<ReturnType<typeof openTable>>,
  userEvent: PlayContext['userEvent'],
) => {
  const name = SPANISH_WELCOME;
  await userEvent.click(await table.findByRole('button', { name }));
  const editor = await table.findByRole('textbox', { name });
  await waitFor(() => expect(editor).toHaveFocus());
  await userEvent.type(editor, 'Gracias por participar.');
};

export const Languages: Story = {
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole('button', { name: 'Edit Arabic translations' }),
    ).toBeVisible();
  },
};

/** Another person has the protocol open, so its languages cannot change. */
export const ReadOnly: Story = {
  args: {
    access: {
      state: 'readOnly',
      reason: { kind: 'person', displayName: Redacted.make('Ada') },
    },
  },
  play: async ({ canvas }) => {
    const add = await canvas.findByRole('button', { name: 'Add languages' });
    await expect(add).toHaveAttribute('aria-disabled', 'true');
    add.focus();
    await expect(await screen.findByRole('tooltip')).toHaveTextContent(
      /Ada is editing/,
    );
    const defaultLanguage = canvas.getByRole('combobox', {
      name: 'Default language',
    });
    defaultLanguage.focus();
    await expect(defaultLanguage).toHaveFocus();
    await expect(defaultLanguage).toHaveAccessibleDescription(/Ada is editing/);
    await expect(
      canvas.getByRole('link', { name: 'Open translation table' }),
    ).toBeVisible();
  },
};

/** The table can be read, says why it cannot be changed, and opens no cell. */
export const ReadOnlyTranslationTable: Story = {
  args: { ...ReadOnly.args, tableOpen: true },
  play: async ({ userEvent }) => {
    const table = within(
      await screen.findByRole('dialog', { name: 'Translation table' }),
    );
    await expect(
      await table.findByText(/Ada is editing/, {
        selector: '[role=status] *',
      }),
    ).toBeVisible();
    const cell = await table.findByRole('button', { name: SPANISH_WELCOME });
    await userEvent.click(cell);
    await expect(cell).toHaveFocus();
    await expect(table.queryByRole('textbox')).not.toBeInTheDocument();
    const save = table.getByRole('button', { name: 'Save' });
    save.focus();
    await expect(await screen.findByRole('tooltip')).toHaveTextContent(
      /Ada is editing/,
    );
  },
};

/** Opened with the page, so the check of the mirrored layout includes it. */
export const TranslationTable: Story = {
  args: { tableOpen: true },
  play: async () => {
    const table = await screen.findByRole('dialog', {
      name: 'Translation table',
    });
    await expect(
      await within(table).findByRole('columnheader', { name: /Arabic/ }),
    ).toBeVisible();
  },
};

/** A translation written in the table is saved, and the table closes. */
export const SavingTranslations: Story = {
  play: async ({ canvas, userEvent }) => {
    const table = await openTable({ canvas, userEvent });
    await typeSpanishWelcome(table, userEvent);
    await userEvent.click(table.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Translation table' }),
      ).not.toBeInTheDocument(),
    );
    // Arabic still needs one; Spanish does not.
    await waitFor(() =>
      expect(canvas.getAllByText('Missing translations')).toHaveLength(1),
    );
  },
};

/** What was typed stays in the table when it cannot be saved. */
export const TranslationsNotSaved: Story = {
  args: { offline: true },
  play: async ({ canvas, userEvent }) => {
    const table = await openTable({ canvas, userEvent });
    await typeSpanishWelcome(table, userEvent);
    await userEvent.click(table.getByRole('button', { name: 'Save' }));
    await expect(
      await table.findByText(/The translations could not be saved/),
    ).toBeVisible();
    await expect(table.getByText('Gracias por participar.')).toBeVisible();
  },
};

/** A language cannot be changed while the server cannot be reached. */
export const LanguagesNotChanged: Story = {
  args: { offline: true },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Remove Arabic' }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Remove language' }),
    );
    await expect(
      await screen.findByRole('button', { name: 'Remove language' }),
    ).toBeEnabled();
  },
};
