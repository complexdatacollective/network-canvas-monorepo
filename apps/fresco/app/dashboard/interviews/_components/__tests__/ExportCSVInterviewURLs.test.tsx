import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import { frescoLocales } from '~/i18n/locales';
import type { ProtocolWithInterviews } from '~/queries/protocols';
import { frescoCatalogSource } from '~/src/locales/catalogs';

import ExportCSVInterviewURLs from '../ExportCSVInterviewURLs';

const { download } = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock('~/hooks/useDownload', () => ({ useDownload: () => download }));
vi.mock('@codaco/fresco-ui/Toast', () => ({
  useToast: () => ({ add: vi.fn() }),
}));

const protocol: ProtocolWithInterviews = {
  id: 'protocol-1',
  liveVersionId: 'protocol-1',
  versionNumber: 1,
  name: 'Wave 1.5.netcanvas',
  schemaVersion: 9,
  description: null,
  importedAt: new Date(0),
  lastModified: new Date(0),
  originalFileUrl: null,
  interviews: [],
  versions: [],
};

it('stops a spreadsheet from running an identifier as a formula', async () => {
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:url');
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = vi.fn();
  render(
    <AppI18nProvider
      locale="en"
      locales={frescoLocales}
      messages={frescoCatalogSource.peek('en')}
    >
      <ExportCSVInterviewURLs
        protocol={protocol}
        interviews={[{ id: 'interview-1', identifier: '=1+1' }]}
      />
    </AppI18nProvider>,
  );

  fireEvent.click(screen.getByRole('button'));

  await expect(createObjectURL.mock.calls[0]?.[0].text()).resolves.toBe(
    "identifier,interview_url\r\n'=1+1,http://localhost:3000/interview/interview-1",
  );
  expect(download).toHaveBeenCalledWith(
    'blob:url',
    'incomplete_interview_urls_Wave 1.5.csv',
  );
});
