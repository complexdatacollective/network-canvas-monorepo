import { fireEvent, render, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';

import Providers from '..';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/components/ProtocolImport/ImportDialogsProvider', () => ({
  default: ({ children }: { children: ReactNode }) => children,
}));

function DeleteStudy() {
  const { confirm } = useDialog();
  return (
    <Button
      onClick={() =>
        void confirm({
          title: 'Delete the study?',
          confirmLabel: 'Delete study',
          onConfirm: () => undefined,
        })
      }
    >
      Delete
    </Button>
  );
}

it('makes only the main button of a dialog medium', async () => {
  render(
    <FrescoI18nProvider
      initial={{
        locale: 'en',
        preference: null,
        requested: ['en'],
        userId: 'ben',
      }}
      messages={{}}
    >
      <Providers nuqsAdapter={NuqsTestingAdapter} disableAnimations>
        <DeleteStudy />
      </Providers>
    </FrescoI18nProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

  expect(
    await screen.findByRole('button', { name: 'Delete study' }),
  ).toHaveClass('h-12');
  expect(screen.getByRole('button', { name: 'Cancel' })).toHaveClass('h-10');
  expect(screen.getByRole('button', { name: 'Close' })).toHaveClass('h-10');
});
