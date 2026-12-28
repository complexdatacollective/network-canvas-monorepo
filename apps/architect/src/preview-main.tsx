import { createRoot } from 'react-dom/client';

import '@codaco/tailwind-config/fonts/inclusive-sans.css';
import '@codaco/tailwind-config/fonts/nunito.css';
import '@codaco/tailwind-config/fonts/readex-pro.css';
import { applyFreshLoadServiceWorkerUpdate } from '@codaco/fresco-ui/appUpdate/applyFreshLoadServiceWorkerUpdate';
import { registerPwaBuildLease } from '@codaco/fresco-ui/appUpdate/registerPwaBuildLease';
import { TooltipProvider } from '@codaco/fresco-ui/Tooltip';

import { PreviewHost } from './components/PreviewHost/PreviewHost';
import { ArchitectI18nRoot } from './i18n/ArchitectI18nRoot';
import {
  initializeArchitectDocument,
  PreviewDocumentMetadata,
} from './i18n/documentMetadata';
import { loadStartupLocale } from './i18n/imperative';
import { startColorTheme } from './theme/colorTheme';

registerPwaBuildLease(__PWA_BUILD_ID__);
startColorTheme();

// Fetched alongside the service-worker handoff below and awaited before the
// first render, with the same failure handling as main.tsx.
const startupLocaleReady = loadStartupLocale()
  .catch(() => undefined)
  .then(() => initializeArchitectDocument(true));

async function startPreview(): Promise<void> {
  // A preview navigation can receive the newest NetworkOnly HTML from an older
  // controlling worker. Complete the same pre-render handoff as the main app so
  // deferred preview chunks and offline fallbacks belong to that new shell.
  // Explicit no-reload mode keeps the popup on its original navigation.
  await applyFreshLoadServiceWorkerUpdate({ reload: false });
  await startupLocaleReady;

  const root = document.getElementById('root');
  if (!root) {
    throw new Error('Root container #root not found');
  }

  createRoot(root).render(
    <ArchitectI18nRoot>
      <PreviewDocumentMetadata />
      <TooltipProvider>
        <PreviewHost />
      </TooltipProvider>
    </ArchitectI18nRoot>,
  );
}

void startPreview();
