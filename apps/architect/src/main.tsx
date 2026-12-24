import { Toast } from '@base-ui/react/toast';

import '@codaco/tailwind-config/fonts/inclusive-sans.css';
import '@codaco/tailwind-config/fonts/nunito.css';
import '@codaco/tailwind-config/fonts/readex-pro.css';
import '@codaco/protocol-builder/summary/protocol-summary.css';
import './analytics';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import { applyFreshLoadServiceWorkerUpdate } from '@codaco/fresco-ui/appUpdate/applyFreshLoadServiceWorkerUpdate';
import { registerPwaBuildLease } from '@codaco/fresco-ui/appUpdate/registerPwaBuildLease';
import { ButtonSizeByContainer } from '@codaco/fresco-ui/ContainerButtonSize';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import LocaleLoadFailureToast from '@codaco/fresco-ui/LocaleLoadFailureToast';
import { PortalContainerProvider } from '@codaco/fresco-ui/PortalContainer';
import { Toaster } from '@codaco/fresco-ui/Toast';
import { TooltipProvider } from '@codaco/fresco-ui/Tooltip';

import BootLoaderHandoff from './components/BootLoaderHandoff';
import { ArchitectLanguageNaming } from './components/Localization/ArchitectLanguageNaming';
import { loadProtocolRoutes } from './components/protocolRoutesLoader';
import AppView from './components/ViewManager/views/App';
import { restoreActiveProtocolAfterStoreRehydration } from './ducks/restoreActiveProtocol';
import { store, storeRehydrated } from './ducks/store';
import { ArchitectI18nRoot } from './i18n/ArchitectI18nRoot';
import {
  declareStartupDocumentLanguage,
  initializeArchitectDocument,
} from './i18n/documentMetadata';
import { loadStartupLocale } from './i18n/imperative';
import { warmBundledTemplateAssets } from './templates/warmBundledAssets';
import { isCriticalOperationInProgress } from './utils/criticalOperation';
import {
  hasPendingLaunchFiles,
  initFileLaunchCapture,
} from './utils/fileLaunchQueue';
import { pruneExpiredHandoffs } from './utils/handoffStore';
import { initInstallPromptCapture } from './utils/installPrompt';
import {
  isRunningAsInstalledPwa,
  requestPersistentStorage,
  requestPersistentStorageOnFirstInteraction,
} from './utils/pwa';
import { registerLegacyArchitectWorker } from './utils/registerLegacyArchitectWorker';
import { reportError } from './utils/reportError';

// The researcher's language is its own chunk. Fetch it now, alongside the
// service-worker and storage awaits in startApp, rather than after them; the
// boot screen stays in the English index.html ships with until it lands. A
// failed load leaves startup in English instead of stopping it: the provider
// tries again, and if that fails too Architect runs in English and a notice
// says so.
//
// <html lang> is set now, though, before the page finishes loading: Chrome
// decides a page's language at load, and on the English index.html it offers
// (or, with "always translate English", runs) a translation of the researcher's
// own language. Translation rewrites text React owns, and React then crashes.
declareStartupDocumentLanguage();
const startupLocaleReady = loadStartupLocale()
  .catch(() => undefined)
  .then(() => initializeArchitectDocument());

// A launch straight into the editor (a restored session, a reload there)
// needs the editor before its first render, so start fetching it now, beside
// the language and the startup awaits, rather than after them. If restoring
// sends the tab home instead, the idle preload would have fetched it anyway.
const startupProtocolRoutesReady = window.location.pathname.startsWith(
  '/protocol',
)
  ? loadProtocolRoutes().catch(() => undefined)
  : Promise.resolve(undefined);

// Register before the startup update check: skipWaiting moves every existing
// tab to the new worker, which must retain the precache for each tab's compiled
// bundle until that tab closes or reloads.
registerPwaBuildLease(__PWA_BUILD_ID__);

// Capture the PWA install prompt before React mounts — the event fires early and
// is one-shot.
initInstallPromptCapture();

// OS-launched .netcanvas files (installed-PWA file handler, Chromium desktop):
// capture before React mounts so early launches are queued until App consumes
// them inside the fresco dialog provider.
initFileLaunchCapture();

// A file staged for another Architect major that was never taken (the page
// that should have opened it never loaded) would otherwise stay forever.
pruneExpiredHandoffs().catch((error: unknown) => {
  reportError(error, { operation: 'handoff-prune' });
});

// During idle time, once the start screen is up, fetch what opening a protocol
// needs: the protocol editor, which is loaded apart from the start screen (see
// Routes) so the start screen need not wait for it, and the stage thumbnails
// the timeline and stage editor render. Offline use does not depend on this —
// the service worker precaches every chunk — and a failed fetch is tried again
// when the editor is opened. When running as an installed PWA, also warm the
// service-worker cache with the bundled template/Sample assets so those
// protocols can be installed offline. (A browser tab registers no service
// worker, so the warm is skipped there.)
const warmCaches = () => {
  loadProtocolRoutes().catch(() => undefined);
  import('./images/timeline')
    .then(({ preloadTimelineImages }) => preloadTimelineImages())
    .catch(() => undefined);
  if (isRunningAsInstalledPwa()) {
    void warmBundledTemplateAssets();
  }
};

const queryClient = new QueryClient();

async function startApp(): Promise<void> {
  await applyFreshLoadServiceWorkerUpdate({
    reload: false,
    shouldSkip: () =>
      isCriticalOperationInProgress() || hasPendingLaunchFiles(),
  });

  // redux-remember restores only the active library id. Load its canonical
  // protocol body from IndexedDB before mounting any direct /protocol route.
  const rehydrationResult = await storeRehydrated;
  // The first render reads the researcher's catalog, so it waits for the
  // language.
  await startupLocaleReady;
  await restoreActiveProtocolAfterStoreRehydration(store, rehydrationResult);
  // A restored session that reopens in the editor would otherwise first show
  // the editor's loading overlay; keep the boot screen up until it is here.
  if (window.location.pathname.startsWith('/protocol')) {
    await startupProtocolRoutesReady;
  }

  // Protocols live in IndexedDB even in a browser tab, so request the durability
  // upgrade there as well as in installed sessions. Do not request at startup:
  // Firefox may show a permission prompt, while WebKit and Chromium judge silent
  // grants using interaction/engagement signals. The first gesture is a better
  // time for both behaviours.
  requestPersistentStorageOnFirstInteraction();

  // Installation can newly qualify this origin for a silent grant, so retry
  // when the install completes rather than leaving storage evictable.
  window.addEventListener(
    'appinstalled',
    () => void requestPersistentStorage(),
  );

  const root = document.getElementById('root');
  if (!root) {
    throw new Error('Root container #root not found');
  }

  createRoot(root).render(
    <>
      <ArchitectI18nRoot>
        <AnimationProvider
          disableAnimations={import.meta.env.VITE_DISABLE_ANIMATIONS === 'true'}
        >
          <Provider store={store}>
            <QueryClientProvider client={queryClient}>
              {/* PortalContainerProvider outermost so fresco-ui overlays portal into
              its viewport layer; the `root` (isolation: isolate) wrapper keeps the
              app's own stacking contexts from competing with that layer. */}
              <ButtonSizeByContainer>
                <PortalContainerProvider>
                  {/* Transient, non-blocking notices. Inside PortalContainerProvider
                  so the viewport lands in the same overlay layer as dialogs, and
                  outside DialogProvider so a toast is never unmounted with the
                  dialog that happened to be open. */}
                  <Toast.Provider>
                    <TooltipProvider>
                      <DialogProvider>
                        <ArchitectLanguageNaming>
                          <div className="root h-full">
                            <AppView />
                          </div>
                        </ArchitectLanguageNaming>
                      </DialogProvider>
                    </TooltipProvider>
                    <LocaleLoadFailureToast
                      onReload={() => window.location.reload()}
                      onFailure={(error, locale) =>
                        reportError(error, { operation: 'locale-load', locale })
                      }
                    />
                    <Toaster />
                  </Toast.Provider>
                </PortalContainerProvider>
              </ButtonSizeByContainer>
            </QueryClientProvider>
          </Provider>
        </AnimationProvider>
      </ArchitectI18nRoot>
      <BootLoaderHandoff />
    </>,
  );

  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(warmCaches);
  } else {
    setTimeout(warmCaches, 1000);
  }

  // Architect 8 at /v8/ has its own worker, which this app's never answers
  // for. Install it in the background, once this app is running and its own
  // worker is ready, so Architect 8 works offline before it is first opened.
  void registerLegacyArchitectWorker();
}

void startApp();
