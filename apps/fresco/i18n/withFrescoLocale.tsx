import type { Decorator } from '@storybook/nextjs-vite';

import ImportDialogsProvider from '~/components/ProtocolImport/ImportDialogsProvider';
import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';
import { isFrescoLocale } from '~/i18n/locales';
import { frescoCatalogSource } from '~/src/locales/catalogs';

/**
 * For stories of components that read or change the language of Fresco. The
 * language is the one selected in the toolbar of Storybook.
 */
export const withFrescoLocale: Decorator = (Story, { globals }) => {
  const selected: unknown = globals.appLocale;
  const locale = isFrescoLocale(selected) ? selected : 'en';
  return (
    <FrescoI18nProvider
      key={locale}
      initial={{
        locale,
        preference: locale,
        requested: [locale],
        userId: 'story',
      }}
      messages={frescoCatalogSource.peek(locale) ?? {}}
    >
      {/* The one in `Providers` is outside the language of Fresco. */}
      <ImportDialogsProvider>
        <Story />
      </ImportDialogsProvider>
    </FrescoI18nProvider>
  );
};
