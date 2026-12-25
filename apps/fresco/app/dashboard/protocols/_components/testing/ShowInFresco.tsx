import { Toast } from '@base-ui/react/toast';
import type { ReactNode } from 'react';

import { ButtonSizeByAction } from '@codaco/fresco-ui/ContainerButtonSize';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { Toaster } from '@codaco/fresco-ui/Toast';
import { TooltipProvider } from '@codaco/fresco-ui/Tooltip';
import ImportDialogsProvider from '~/components/ProtocolImport/ImportDialogsProvider';
import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';

/** What the pages of Fresco have around them, for tests. */
export default function ShowInFresco({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <FrescoI18nProvider
      initial={{
        locale: 'en',
        preference: null,
        requested: ['en'],
        userId: 'ben',
      }}
      messages={{}}
    >
      <Toast.Provider>
        <TooltipProvider>
          <ButtonSizeByAction>
            <DialogProvider>
              <ImportDialogsProvider>{children}</ImportDialogsProvider>
            </DialogProvider>
          </ButtonSizeByAction>
          <Toaster />
        </TooltipProvider>
      </Toast.Provider>
    </FrescoI18nProvider>
  );
}
