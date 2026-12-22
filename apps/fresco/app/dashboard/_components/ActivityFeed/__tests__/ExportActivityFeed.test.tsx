import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import { frescoLocales } from '~/i18n/locales';
import { frescoCatalogSource } from '~/src/locales/catalogs';

import ExportActivityFeed from '../ExportActivityFeed';

vi.mock('~/actions/activityFeed', () => ({
  getActivitiesForExport: () =>
    Promise.resolve([
      {
        timestamp: new Date(0),
        type: 'Participant(s) Added',
        message: '=1+1',
      },
    ]),
}));
vi.mock('~/hooks/useDownload', () => ({ useDownload: () => vi.fn() }));
vi.mock('@codaco/fresco-ui/Toast', () => ({
  useToast: () => ({ add: vi.fn() }),
}));

it('stops a spreadsheet from running activity details as a formula', async () => {
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:url');
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = vi.fn();
  render(
    <AppI18nProvider
      locale="en"
      locales={frescoLocales}
      messages={frescoCatalogSource.peek('en')}
    >
      <ExportActivityFeed />
    </AppI18nProvider>,
  );

  fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));

  await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
  await expect(createObjectURL.mock.calls[0]?.[0].text()).resolves.toBe(
    "timestamp,type,details\r\n1970-01-01T00:00:00.000Z,Participant(s) Added,'=1+1",
  );
});
