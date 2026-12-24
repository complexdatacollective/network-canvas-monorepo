import { Suspense, useMemo } from 'react';

import {
  createCatalogSource,
  ecosystemLocales,
  type CatalogMessages,
} from '@codaco/app-i18n/locales';
import {
  createAppIntl,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useLocaleCatalog } from '@codaco/app-i18n/react';
import { useContentLocaleIn } from '@codaco/interview';

import { protocolBuilderCatalogLoaders } from '../locales/catalogs.ts';

const DEFAULT_LOCALE = 'en';
const catalogSource = createCatalogSource(protocolBuilderCatalogLoaders);

// The Shell shows the language it negotiates from the protocol's languages,
// independently of the app's. Resolve one of this package's messages against
// its own catalog explicitly, in the language the interview shows (or the
// nearest one that has a catalog: es for a protocol in es-MX), including in an
// already-open dialog.
export function ShellLanguageMessage({
  message,
}: {
  message: MessageDescriptor;
}) {
  const locale = useContentLocaleIn(
    ecosystemLocales.map((entry) => entry.locale),
    DEFAULT_LOCALE,
  );
  // The catalog of a language loads when it is first shown. Keyed by locale so
  // a switch suspends rather than keep the previous language: the sentence is
  // blank for that moment instead of being the one thing in the dialog that has
  // not changed language.
  return (
    <Suspense fallback={null}>
      <ShellLanguageMessageText
        key={locale}
        locale={locale}
        message={message}
      />
    </Suspense>
  );
}

// `useLocaleCatalog` may suspend, and must be the last hook in this
// component. React can replay a suspended render once the catalog has loaded;
// the replay then skips the suspending call, which is what would have told
// React this is a first render, so a hook after it is taken for an update and
// fails ("Update hook called on initial render"). Anything that needs a hook
// renders below, once the catalog is in hand.
function ShellLanguageMessageText({
  locale,
  message,
}: {
  locale: string;
  message: MessageDescriptor;
}) {
  const catalog = useLocaleCatalog(catalogSource, locale);
  return (
    <CatalogMessage
      locale={catalog.locale}
      messages={catalog.messages}
      message={message}
    />
  );
}

function CatalogMessage({
  locale,
  messages,
  message,
}: {
  locale: string;
  messages: CatalogMessages;
  message: MessageDescriptor;
}) {
  const intl = useMemo(
    () => createAppIntl({ locale, messages }),
    [locale, messages],
  );
  return intl.formatMessage(message);
}
