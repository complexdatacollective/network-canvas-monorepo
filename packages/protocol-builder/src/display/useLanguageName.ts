import { useCallback } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { getLocaleMetadata, type LocaleTag } from '@codaco/protocol-validation';

/** A declared language's name in the language of the interface. */
export const useLanguageName = () => {
  const intl = useAppIntl();
  return useCallback(
    (locale: LocaleTag) => getLocaleMetadata(locale, intl.locale).label,
    [intl.locale],
  );
};
