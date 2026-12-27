import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import { frescoLocales } from '~/i18n/locales';
import type { ProtocolOption } from '~/queries/protocols';
import { frescoCatalogSource } from '~/src/locales/catalogs';

import ExportCSVInterviewURLs from '../ExportCSVInterviewURLs';

const { downloadBlob } = vi.hoisted(() => ({
  downloadBlob: vi.fn((_blob: Blob, _name: string) => undefined),
}));
vi.mock('@codaco/fresco-ui/utils/saveBlob', () => ({ downloadBlob }));
vi.mock('@codaco/fresco-ui/Toast', () => ({
  useToast: () => ({ add: vi.fn() }),
}));

const protocol: ProtocolOption = { id: 'protocol-1', name: 'Wave 1.5' };

it('stops a spreadsheet from running an identifier as a formula', async () => {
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

  await expect(downloadBlob.mock.calls[0]?.[0].text()).resolves.toBe(
    "identifier,interview_url\r\n'=1+1,http://localhost:3000/interview/interview-1",
  );
  expect(downloadBlob).toHaveBeenCalledWith(
    expect.any(Blob),
    'incomplete_interview_urls_Wave 1.5.csv',
  );
});
