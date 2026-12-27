import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';
import { frescoCatalogSource } from '~/src/locales/catalogs';

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('../S3ConfigForm', () => ({ S3ConfigForm: () => null }));
vi.mock('../UploadThingTokenForm', () => ({
  UploadThingTokenForm: () => null,
}));

import StorageProviderSelector from '../StorageProviderSelector';

const messages = await frescoCatalogSource.load('en');

it('names the choice of storage provider', () => {
  render(
    <FrescoI18nProvider
      initial={{
        locale: 'en',
        preference: null,
        userId: null,
        requested: ['en'],
      }}
      messages={messages}
    >
      <StorageProviderSelector
        envStatus={{
          pinnedProvider: null,
          s3EnvManaged: false,
          uploadThingEnvManaged: false,
          setVariables: [],
        }}
        s3EnvValues={null}
      />
    </FrescoI18nProvider>,
  );

  expect(
    screen.getByRole('listbox', { name: 'Storage Provider' }),
  ).toBeInTheDocument();
});
