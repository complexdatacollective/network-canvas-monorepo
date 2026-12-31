import type { Meta, StoryObj } from '@storybook/react-vite';
import { Redacted } from 'effect';
import { useState } from 'react';
import { expect, fn, screen, waitFor, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { ProtocolOperation } from '@codaco/protocol-builder-core/operations/types';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { EditorAccess } from '../host/editorHost.ts';
import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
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
  /** Takes over each save, which waits until `finish` is called. */
  onSaving?: (finish: () => void) => void;
  /** Another person makes this change when Save is first selected. */
  changedElsewhere?: ProtocolOperation;
  /** The page was opened by a link to the translation table. */
  tableOpen?: boolean;
}>;

function LanguagesPageExample({
  access,
  offline = false,
  onSaving,
  changedElsewhere,
  tableOpen = false,
}: ExampleProps) {
  const [host] = useState(() => {
    const memory = createMemoryEditorHost({ protocol, access });
    if (tableOpen) {
      memory.links.navigate({ page: 'translations', missing: { kind: 'all' } });
    }
    if (offline) {
      return {
        ...memory,
        edit: () =>
          Promise.resolve({ status: 'failed', retryable: true } as const),
      };
    }
    if (changedElsewhere) {
      let isChanged = false;
      return {
        ...memory,
        edit: async (operation: ProtocolOperation) => {
          if (!isChanged) {
            isChanged = true;
            await memory.edit(changedElsewhere);
            return {
              status: 'refused',
              refusal: { kind: 'stale' },
            } as const;
          }
          return memory.edit(operation);
        },
      };
    }
    if (onSaving) {
      return {
        ...memory,
        edit: async (operation: ProtocolOperation) => {
          await new Promise<void>((resolve) => onSaving(resolve));
          return memory.edit(operation);
        },
      };
    }
    return memory;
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

/**
 * Allows for the isolating characters that surround each part of a cell's name
 * when the page is read from right to left.
 */
const SPANISH_WELCOME = /Stage · Welcome\b.*\bConfigure content\b.* Spanish$/;

const typeWelcome = async (
  table: Awaited<ReturnType<typeof openTable>>,
  userEvent: PlayContext['userEvent'],
  name: RegExp,
  translation: string,
) => {
  await userEvent.click(await table.findByRole('button', { name }));
  const editor = await table.findByRole('textbox', { name });
  await waitFor(() => expect(editor).toHaveFocus());
  await userEvent.type(editor, translation);
};

const typeSpanishWelcome = (
  table: Awaited<ReturnType<typeof openTable>>,
  userEvent: PlayContext['userEvent'],
) => typeWelcome(table, userEvent, SPANISH_WELCOME, 'Gracias por participar.');

export const Languages: Story = {
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole('button', { name: 'Edit Arabic translations' }),
    ).toBeVisible();
  },
};

const box = (element: Element) => element.getBoundingClientRect();

/** The description has room below its heading, but belongs to it. */
export const Spacing: Story = {
  play: async ({ canvas }) => {
    const heading = await canvas.findByRole('heading', { level: 1 });
    const description = canvas.getByText(
      /^Choose the languages participants can take the interview in/,
    );
    const room = box(description).top - box(heading).bottom;
    await expect(room).toBeGreaterThanOrEqual(8);
    await expect(room).toBeLessThanOrEqual(16);

    const defaultLanguage = canvas.getByRole('combobox', {
      name: 'Default language',
    });
    const firstLanguage = canvas
      .getAllByRole('listitem')
      .find((item) => within(item).queryByText('Default'));
    const languages = firstLanguage?.parentElement;
    if (!languages) throw new Error('The list of languages was not found.');
    await expect(
      box(languages).top - box(defaultLanguage).bottom,
    ).toBeGreaterThanOrEqual(32);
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
    cell.focus();
    await userEvent.keyboard('{Enter}');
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
/** When nobody edits, the table itself offers to edit, as it covers the page. */
export const TranslationTableNotEdited: Story = {
  args: {
    access: {
      state: 'readOnly',
      reason: { kind: 'unavailable' },
      startEditing: fn(),
    },
    tableOpen: true,
  },
  play: async ({ args, userEvent }) => {
    const table = within(
      await screen.findByRole('dialog', { name: 'Translation table' }),
    );
    const start = await table.findByRole('button', { name: 'Start editing' });
    await expect(start).toBeVisible();
    // The strings can be selected and copied.
    const text = await table.findByText('Puede cerrar esta ventana.');
    const { left, top, height } = text.getBoundingClientRect();
    await expect(
      text.contains(document.elementFromPoint(left + 4, top + height / 2)),
    ).toBe(true);
    await userEvent.click(start);
    await expect(
      args.access.state === 'readOnly' && args.access.startEditing,
    ).toHaveBeenCalledOnce();
  },
};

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

const onSaving = fn<(finish: () => void) => void>();

/** A translation written during a save is not in it, so the table stays open. */
export const TranslationsChangedDuringSave: Story = {
  args: { onSaving },
  play: async ({ canvas, userEvent }) => {
    const table = await openTable({ canvas, userEvent });
    await typeSpanishWelcome(table, userEvent);
    await userEvent.click(table.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaving).toHaveBeenCalledOnce());

    await typeWelcome(
      table,
      userEvent,
      /Stage · Welcome\b.*\bConfigure content\b.* Arabic$/,
      'شكرا لمشاركتك.',
    );
    onSaving.mock.lastCall?.[0]();

    await expect(
      await table.findByText(
        /The changes that you have made since then are not saved yet/,
      ),
    ).toBeVisible();
    await expect(table.getByRole('button', { name: 'Save' })).toBeEnabled();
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
      await screen.findByText(
        'Nothing was saved, because something went wrong. Try again.',
      ),
    ).toBeVisible();
    await expect(
      screen.getByRole('button', { name: 'Remove language' }),
    ).toBeEnabled();
    // The dialog hides the page behind it from assistive technology.
    await expect(
      canvas.getByRole('button', { name: 'Remove Arabic', hidden: true }),
    ).toBeInTheDocument();
  },
};

/**
 * Another person has changed the same translation: nothing is saved until the
 * person, who can now see that change, selects Save again.
 */
export const TranslationChangedByAnotherPerson: Story = {
  args: {
    changedElsewhere: {
      type: 'setLocalizedStrings',
      updates: [
        {
          path: ['stages', 0, 'content'],
          value: {
            en: 'Thank you for taking part in this study.',
            es: 'Gracias por su ayuda.',
          },
        },
      ],
      definitions: [],
    },
  },
  play: async ({ canvas, userEvent }) => {
    const table = await openTable({ canvas, userEvent });
    await typeSpanishWelcome(table, userEvent);
    await userEvent.click(table.getByRole('button', { name: 'Save' }));
    await expect(
      await table.findByText(
        /The protocol now contains “Gracias por su ayuda\.”/,
      ),
    ).toBeVisible();
    await expect(table.getByText('Gracias por participar.')).toBeVisible();
  },
};
