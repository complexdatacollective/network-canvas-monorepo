'use client';

import { Toast } from '@base-ui/react/toast';
import type { ReactNode } from 'react';

import {
  AnimationProvider,
  type AnimationProviderProps,
} from '@codaco/fresco-ui/AnimationProvider';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { Toaster } from '@codaco/fresco-ui/Toast';
import { TooltipProvider } from '@codaco/fresco-ui/Tooltip';

import { CurrentStepProvider } from '../src/contexts/CurrentStepContext';
import { InterviewQueryClientProvider } from '../src/contexts/InterviewQueryClientProvider';
import { ContractProvider } from '../src/contract/context';
import { TestProtocolLocalization } from '../src/interfaces/__tests__/TestProtocolLocalization';

const noopAssetUrl = (assetId: string) =>
  Promise.resolve(
    `data:text/plain;base64,${btoa(`storybook-asset:${assetId}`)}`,
  );
const noopFinish = () => Promise.resolve();

/**
 * Mounted as a global decorator in preview.tsx so every story sees the
 * providers it would normally get from a Fresco-style host page.
 *
 * - CurrentStepProvider: post-Phase-F, components reach the current
 *   stage step via React context (`useStageSelector` → `useCurrentStep`).
 *   Atomic stories that render a component without going through Shell
 *   would otherwise crash with "useCurrentStep must be used within a
 *   CurrentStepProvider". Uncontrolled mode (no props) defaults to step 0,
 *   which is fine for stories that don't navigate. Stories that DO mount
 *   `<Shell>` get its own inner CurrentStepProvider that shadows this one.
 * - InterviewQueryClientProvider: assets (images, custom node shapes,
 *   roster data) are read through the interview's query cache, which Shell
 *   provides. Full-Shell stories get Shell's own, which shadows this one.
 * - ContractProvider: components like QuickNodeForm read flags via
 *   `useContractFlags()`; without a provider they crash. Defaults supply
 *   no-op handlers and `isDevelopment: true`. Shell wraps its own
 *   ContractProvider too, so full-Shell stories shadow this one.
 * - DndStoreProvider: required by `Collection` (and anything else built
 *   on `useDropTarget`).
 * - DialogProvider: required by stages that pop a confirmation dialog.
 * - TooltipProvider: required by any Tooltip-using component.
 * - Toast.Provider + Toaster: default toast surface.
 * - TestProtocolLocalization: protocol strings resolve through
 *   `ProtocolLocalizationProvider`, which atomic stories would otherwise
 *   lack. It declares an English-only protocol because this decorator
 *   wraps outside the redux store each story builds, so it cannot read
 *   that store's protocol. Shell stories get Shell's provider, built from
 *   the payload protocol; an atomic story whose protocol declares other
 *   languages wraps itself in TestProtocolLocalization with that
 *   declaration. Either shadows this one.
 * - AnimationProvider: follows the toolbar's Motion control, so a story can
 *   be seen with reduced motion without changing the system setting.
 *
 * Base UI's `DirectionProvider` is deliberately absent: the toolbar's
 * direction control owns it, in the `withAppI18n` decorator around this. A
 * second provider here would be nearer the story and pin every Base UI
 * component to one direction while the CSS around it mirrored.
 *
 * The interview's own toasts are rendered by the Shell's internal
 * Toast.Provider + InterviewToastViewport, and its hints on Back and Next by
 * its navigation, so this decorator only needs to provide the default toast
 * surface.
 */
export default function Providers({
  children,
  reducedMotion,
}: {
  children: ReactNode;
  /** From the toolbar's Motion control. */
  reducedMotion?: AnimationProviderProps['reducedMotion'];
}) {
  return (
    <AnimationProvider
      disableAnimationsForAutomation
      reducedMotion={reducedMotion}
    >
      <Toast.Provider limit={7}>
        <TooltipProvider>
          <DndStoreProvider>
            <DialogProvider>
              <ContractProvider
                onFinish={noopFinish}
                onRequestAsset={noopAssetUrl}
                flags={{ isDevelopment: true }}
              >
                <InterviewQueryClientProvider protocolKey="storybook">
                  <TestProtocolLocalization>
                    <CurrentStepProvider>{children}</CurrentStepProvider>
                  </TestProtocolLocalization>
                </InterviewQueryClientProvider>
              </ContractProvider>
            </DialogProvider>
          </DndStoreProvider>
        </TooltipProvider>
        <Toaster />
      </Toast.Provider>
    </AnimationProvider>
  );
}
