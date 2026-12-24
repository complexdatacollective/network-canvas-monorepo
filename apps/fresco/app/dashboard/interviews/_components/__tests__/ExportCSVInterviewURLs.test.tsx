import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import type { ProtocolWithInterviews } from '~/app/dashboard/_components/ProtocolsTable/ProtocolsTableClient';
import { frescoLocales } from '~/i18n/locales';
import { frescoCatalogSource } from '~/src/locales/catalogs';

import ExportCSVInterviewURLs from '../ExportCSVInterviewURLs';

vi.mock('~/hooks/useDownload', () => ({ useDownload: () => vi.fn() }));
vi.mock('@codaco/fresco-ui/Toast', () => ({
  useToast: () => ({ add: vi.fn() }),
}));

const protocol: ProtocolWithInterviews = {
  id: 'protocol-1',
  hash: 'hash',
  name: 'My Protocol.netcanvas',
  schemaVersion: 9,
  description: null,
  importedAt: new Date(0),
  lastModified: new Date(0),
  stages: [],
  codebook: {},
  localization: { defaultLocale: 'en', locales: ['en'] },
  interfaceText: null,
  experiments: null,
  originalFileKey: null,
  originalFileUrl: null,
  lineageId: null,
  versionNumber: null,
  publishedAt: null,
  publishedById: null,
  versionNote: null,
  liveSince: null,
  ownName: null,
  assetManifest: null,
  interviews: [],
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
});
