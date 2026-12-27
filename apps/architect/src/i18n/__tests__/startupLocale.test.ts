import { afterEach, expect, it, vi } from 'vitest';

import { formatMessageError } from '@codaco/app-i18n/messages';
import type { CurrentProtocol } from '@codaco/protocol-validation';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.resetModules();
  document.documentElement.lang = 'en';
  document.documentElement.dir = 'ltr';
});

it.each([
  { requested: ['es-ES'], lang: 'es', dir: 'ltr' },
  { requested: ['ar-EG'], lang: 'ar', dir: 'rtl' },
])(
  'declares the $lang device language on <html> before its catalog loads',
  async ({ requested, lang, dir }) => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(requested);
    document.documentElement.lang = 'en';
    const { getArchitectIntl } = await import('../imperative');
    const { declareStartupDocumentLanguage } =
      await import('../documentMetadata');

    declareStartupDocumentLanguage();

    expect(getArchitectIntl().locale).toBe('en');
    expect(document.documentElement).toHaveAttribute('lang', lang);
    expect(document.documentElement).toHaveAttribute('dir', dir);
  },
);

it('declares the persisted researcher language over the device one', async () => {
  localStorage.setItem('architect.locale', 'de');
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['es-ES']);
  const { declareStartupDocumentLanguage } =
    await import('../documentMetadata');

  declareStartupDocumentLanguage();

  expect(document.documentElement).toHaveAttribute('lang', 'de');
});

it('uses the persisted researcher locale for startup messages before React mounts', async () => {
  localStorage.setItem('architect.locale', 'es');
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
  const { getArchitectIntl, loadStartupLocale } = await import('../imperative');
  const { describeMigrationFailure } =
    await import('@codaco/protocol-builder/protocolFile/describeMigrationFailure');
  const protocol: CurrentProtocol = {
    name: 'Research_Name',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    stages: [],
    codebook: {},
  };

  expect(document.body).toBeEmptyDOMElement();
  // What main.tsx awaits before restoring: Spanish is its own chunk, and
  // until it arrives there is nothing to format Spanish with.
  expect(getArchitectIntl().locale).toBe('en');
  await loadStartupLocale();
  expect(getArchitectIntl().locale).toBe('es');
  // Messages Architect builds outside React — here, why a protocol could not
  // be upgraded — are formatted with the catalog loaded here.
  const refusal = describeMigrationFailure(
    new Error('Unrecognized migration diagnostic'),
    protocol,
  );
  expect(
    formatMessageError(refusal.message, getArchitectIntl()) ?? refusal.message,
  ).toContain('No se pudo actualizar este protocolo.');
  expect(
    formatMessageError(refusal.title, getArchitectIntl()) ?? refusal.title,
  ).toBe('No se pudo abrir el protocolo');
  expect(document.body).toBeEmptyDOMElement();
  document.body.innerHTML =
    '<div id="boot-loader" role="status" aria-live="polite"><span id="boot-loader-message">Architect</span></div>';
  const { initializeArchitectDocument } = await import('../documentMetadata');
  initializeArchitectDocument(true);
  expect(document.documentElement).toHaveAttribute('lang', 'es');
  expect(document.documentElement).toHaveAttribute('dir', 'ltr');
  expect(document.title).toBe('Vista previa de Architect');
  expect(document.getElementById('boot-loader-message')).toHaveTextContent(
    'Cargando…',
  );
  expect(document.getElementById('boot-loader')).not.toHaveAttribute(
    'aria-hidden',
  );
  document.body.replaceChildren();
});
