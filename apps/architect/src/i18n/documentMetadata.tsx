import { useLayoutEffect } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import { getArchitectIntl, startupLocale } from './imperative';
import { architectLocales } from './locales';

const messages = defineMessages({
  previewTitle: {
    id: 'architect.document.previewTitle',
    defaultMessage: 'Architect Preview',
    description:
      'Browser tab title for the separate interview preview window. Architect is the product name.',
  },
});

function setDocumentLanguage(
  locale: string,
  direction: IntlShape['direction'],
) {
  document.documentElement.lang = locale;
  document.documentElement.dir = direction;
}

function updateDocument(intl: IntlShape, preview: boolean) {
  // The direction the formatter shows its text in, which an
  // `AppDirectionOverride` can make differ from the language's own.
  setDocumentLanguage(intl.locale, intl.direction);
  document.title = preview
    ? intl.formatMessage(messages.previewTitle)
    : 'Architect';
  const loaderMessage = document.getElementById('boot-loader-message');
  if (loaderMessage) {
    loaderMessage.textContent = intl.formatMessage(commonMessages.loading);
  }
}

/** The startup language on <html>, before its catalog loads. */
export function declareStartupDocumentLanguage() {
  setDocumentLanguage(
    startupLocale,
    architectLocales.find((entry) => entry.locale === startupLocale)
      ?.direction ?? 'ltr',
  );
}

/**
 * Set researcher metadata as soon as the startup language has loaded, which
 * happens alongside the startup storage and service-worker awaits.
 */
export function initializeArchitectDocument(preview = false) {
  updateDocument(getArchitectIntl(), preview);
}

/** Keep the preview tab title reactive without using its participant locale. */
export function PreviewDocumentMetadata() {
  const intl = useAppIntl();
  useLayoutEffect(() => updateDocument(intl, true), [intl]);
  return null;
}
