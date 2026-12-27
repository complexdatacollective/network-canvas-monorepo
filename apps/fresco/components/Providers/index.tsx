'use client';

import { Toast } from '@base-ui/react/toast';
import { NuqsAdapter as NextNuqsAdapter } from 'nuqs/adapters/next/app';
import { type ComponentType, type ReactNode } from 'react';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import { ButtonSizeByAction } from '@codaco/fresco-ui/ContainerButtonSize';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import LocaleDirectionProvider from '@codaco/fresco-ui/LocaleDirectionProvider';
import LocaleLoadFailureToast from '@codaco/fresco-ui/LocaleLoadFailureToast';
import { Toaster } from '@codaco/fresco-ui/Toast';
import { TooltipProvider } from '@codaco/fresco-ui/Tooltip';
import ImportDialogsProvider from '~/components/ProtocolImport/ImportDialogsProvider';
import { captureClientException } from '~/lib/posthog-client';

export default function Providers({
  children,
  disableAnimations,
  disableAnimationsForAutomation,
  nuqsAdapter: NuqsAdapter = NextNuqsAdapter,
}: {
  children: ReactNode;
  disableAnimations?: boolean;
  disableAnimationsForAutomation?: boolean;
  nuqsAdapter?: ComponentType<{ children: ReactNode }>;
}) {
  return (
    <NuqsAdapter>
      <AnimationProvider
        disableAnimations={disableAnimations}
        disableAnimationsForAutomation={disableAnimationsForAutomation}
      >
        <LocaleDirectionProvider>
          <Toast.Provider limit={7}>
            <TooltipProvider>
              <DndStoreProvider>
                <ButtonSizeByAction>
                  <DialogProvider>
                    <ImportDialogsProvider>{children}</ImportDialogsProvider>
                  </DialogProvider>
                </ButtonSizeByAction>
              </DndStoreProvider>
            </TooltipProvider>
            <LocaleLoadFailureToast
              onReload={() => window.location.reload()}
              onFailure={(error, locale) =>
                captureClientException(error, {
                  operation: 'locale-load',
                  locale,
                })
              }
            />
            <Toaster />
          </Toast.Provider>
        </LocaleDirectionProvider>
      </AnimationProvider>
    </NuqsAdapter>
  );
}
