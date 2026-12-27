import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import UpdateS3Settings from '~/app/dashboard/settings/_components/UpdateS3Settings';
import { frescoLocales } from '~/i18n/locales';
import { frescoCatalogSource } from '~/src/locales/catalogs';

const { setAppSetting } = vi.hoisted(() => ({ setAppSetting: vi.fn() }));
vi.mock('~/actions/appSettings', () => ({ setAppSetting }));
vi.mock('~/lib/posthog-client', () => ({ captureClientException: vi.fn() }));

it('shows why another bucket was refused, and keeps it unsaved', async () => {
  setAppSetting.mockResolvedValueOnce({
    success: false,
    error: 'Files remain in the old bucket.',
  });
  render(
    <AppI18nProvider
      locale="en"
      locales={frescoLocales}
      messages={frescoCatalogSource.peek('en')}
    >
      <UpdateS3Settings initialValues={{ s3Bucket: 'old' }} />
    </AppI18nProvider>,
  );
  fireEvent.change(screen.getByRole('textbox', { name: 'Bucket Name' }), {
    target: { value: 'new' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(setAppSetting).toHaveBeenCalledWith('s3Bucket', 'new');

  setAppSetting.mockResolvedValueOnce({ success: true });
  fireEvent.click(await screen.findByRole('button', { name: 'Save' }));
  await vi.waitFor(() =>
    expect(
      screen.queryByRole('button', { name: 'Save' }),
    ).not.toBeInTheDocument(),
  );
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
