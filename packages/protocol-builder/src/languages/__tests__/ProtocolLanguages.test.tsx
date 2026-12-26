import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';

import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import { ProtocolLanguages } from '../ProtocolLanguages.tsx';
import type { OpenStageDraft } from '../useLanguageActions.tsx';

const protocol: CurrentProtocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'de'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [
    {
      id: createProtocolObjectId(),
      type: 'Information',
      label: 'Welcome',
      content: { en: 'Hello', de: 'Hallo' },
    },
  ],
};

const FAILED = 'Nothing was saved, because something went wrong. Try again.';

const renderWithOpenStage = (edit?: MemoryEditorHost['edit']) => {
  const memory = createMemoryEditorHost({ protocol });
  const rewrite = vi.fn<OpenStageDraft['rewrite']>();
  return {
    ...renderWithEditorHost(
      <ProtocolLanguages draft={{ texts: [], rewrite }} />,
      { host: edit ? { ...memory, edit } : memory },
    ),
    rewrite,
    user: userEvent.setup(),
  };
};

const failing = () =>
  vi.fn<MemoryEditorHost['edit']>(() =>
    Promise.resolve({ status: 'failed', retryable: true }),
  );

const localization = (host: MemoryEditorHost) =>
  host.protocol.getSnapshot().protocol.localization;

describe('ProtocolLanguages', () => {
  it('moves the unsaved wording of the open stage when a language is changed', async () => {
    const { host, rewrite, user } = renderWithOpenStage();

    await user.click(
      screen.getByRole('button', {
        name: 'Change German to a different language',
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(
      within(dialog).getByRole('combobox', { name: /^Language/ }),
    );
    await user.type(
      await screen.findByPlaceholderText(
        'Search languages or type a language code',
      ),
      'Swahili',
    );
    await user.click(await screen.findByRole('option', { name: /\(sw\)/ }));
    await user.click(
      within(dialog).getByRole('button', { name: 'Change language' }),
    );

    await waitFor(() => expect(rewrite).toHaveBeenCalledOnce());
    expect(localization(host).locales).toEqual(['en', 'sw']);
    const [moved, change] = rewrite.mock.calls[0] ?? [];
    expect(change).toEqual({
      before: protocol.localization,
      after: { defaultLocale: 'en', locales: ['en', 'sw'] },
      renamed: { de: 'sw' },
    });
    expect(moved?.({ en: 'Unsaved', de: 'Ungespeichert' })).toEqual({
      en: 'Unsaved',
      sw: 'Ungespeichert',
    });
  });

  it('says that a change was not saved, and leaves the open stage as it was', async () => {
    const { host, rewrite, user } = renderWithOpenStage(failing());

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Default language' }),
      'German',
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'The languages were not changed',
    });
    expect(within(dialog).getByText(FAILED)).toBeVisible();
    expect(rewrite).not.toHaveBeenCalled();
    expect(localization(host)).toEqual(protocol.localization);
    await user.click(within(dialog).getByRole('button', { name: 'OK' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole('combobox', { name: 'Default language' }),
    ).toHaveDisplayValue('English');
  });

  it('keeps the confirmation open when a language could not be removed', async () => {
    const { host, rewrite, user } = renderWithOpenStage(failing());

    await user.click(screen.getByRole('button', { name: 'Remove German' }));
    await user.click(
      await screen.findByRole('button', { name: 'Remove language' }),
    );

    expect(await screen.findByText(FAILED)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Remove language' }),
    ).toBeInTheDocument();
    expect(rewrite).not.toHaveBeenCalled();
    expect(localization(host)).toEqual(protocol.localization);
  });

  it('offers no change to a protocol that can only be read, but still shows its translations', async () => {
    const user = userEvent.setup();
    const { host } = renderWithEditorHost(<ProtocolLanguages />, {
      protocol,
      access: { state: 'readOnly', reason: { kind: 'ownOtherTab' } },
    });

    const defaultLanguage = screen.getByRole('combobox', {
      name: 'Default language',
    });
    for (const control of [
      defaultLanguage,
      ...[
        'Add languages',
        'Remove German',
        'Change German to a different language',
      ].map((name) => screen.getByRole('button', { name })),
    ]) {
      expect(control).toHaveAttribute('aria-disabled', 'true');
      expect(control).toHaveAccessibleDescription(
        /You are editing this protocol in another tab/,
      );
      await user.click(control);
      expect(control).toHaveFocus();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    }
    await user.selectOptions(defaultLanguage, 'German');
    expect(defaultLanguage).toHaveDisplayValue('English');
    expect(host.operations).toEqual([]);
    expect(
      screen.getByRole('button', { name: 'Edit German translations' }),
    ).toBeEnabled();
    expect(
      screen.getByRole('link', { name: 'Open translation table' }),
    ).toBeInTheDocument();
  });
});
