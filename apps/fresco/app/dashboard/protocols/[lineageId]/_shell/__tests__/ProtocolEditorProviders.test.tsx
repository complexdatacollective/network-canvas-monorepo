import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { AppMessage } from '@codaco/app-i18n/react';
import DialogProvider, {
  type AcknowledgeDialog,
} from '@codaco/fresco-ui/dialogs/DialogProvider';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';
import { frescoCatalogSource } from '~/src/locales/catalogs';
import { protocolEditorCatalogSource } from '~/src/locales/protocolEditorCatalogs';

import ProtocolEditorProviders from '../ProtocolEditorProviders';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));

const title = {
  id: 'protocolBuilder.addCustomShape.title',
  defaultMessage: 'Add a custom shape',
};

const dialog: AcknowledgeDialog = {
  type: 'acknowledge',
  title: <AppMessage message={title} />,
  actions: { primary: { label: 'OK', value: true } },
};

const OpenDialog = () => {
  const { openDialog } = useDialog();
  return (
    <button type="button" onClick={() => void openDialog(dialog)}>
      Open
    </button>
  );
};

it('shows the messages of the protocol editor in its dialogs', async () => {
  await protocolEditorCatalogSource.load('es');
  render(
    <FrescoI18nProvider
      initial={{
        locale: 'es',
        preference: 'es',
        requested: ['es'],
        userId: 'user',
      }}
      messages={await frescoCatalogSource.load('es')}
    >
      <DialogProvider>
        <ProtocolEditorProviders>
          <OpenDialog />
        </ProtocolEditorProviders>
      </DialogProvider>
    </FrescoI18nProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open' }));
  expect(
    await screen.findByRole('dialog', {
      name: 'Añadir una forma personalizada',
    }),
  ).toBeVisible();
});
