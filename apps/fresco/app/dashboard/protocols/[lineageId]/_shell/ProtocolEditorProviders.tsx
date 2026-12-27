'use client';

import type { ReactNode } from 'react';

import { AppI18nProvider, useLocaleCatalog } from '@codaco/app-i18n/react';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { useFrescoLocale } from '~/i18n/FrescoI18nProvider';
import { frescoLocales, frescoTimeZone } from '~/i18n/locales';
import { protocolEditorCatalogSource } from '~/src/locales/protocolEditorCatalogs';

/**
 * The messages of the protocol editor, for the pages of one protocol. It
 * suspends while they load. A dialog renders where its provider is, so the
 * dialogs of these pages need a provider inside the messages.
 */
export default function ProtocolEditorProviders({
  children,
}: Readonly<{ children: ReactNode }>) {
  const { locale, setLocale } = useFrescoLocale();
  const catalog = useLocaleCatalog(protocolEditorCatalogSource, locale);
  return (
    <AppI18nProvider
      locale={catalog.locale}
      locales={frescoLocales}
      messages={catalog.messages}
      loadFailure={catalog.failure}
      timeZone={frescoTimeZone}
      onLocaleChange={setLocale}
      manageDocument={false}
    >
      <DialogProvider>{children}</DialogProvider>
    </AppI18nProvider>
  );
}
