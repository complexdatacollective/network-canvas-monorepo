import { Toast } from '@base-ui/react/toast';
import type { ReactNode } from 'react';

import { Toaster } from '@codaco/fresco-ui/Toast';
import { TooltipProvider } from '@codaco/fresco-ui/Tooltip';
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
          {children}
          <Toaster />
        </TooltipProvider>
      </Toast.Provider>
    </FrescoI18nProvider>
  );
}
