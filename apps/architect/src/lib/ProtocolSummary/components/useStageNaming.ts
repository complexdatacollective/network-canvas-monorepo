import { useContext, useMemo } from 'react';

import { useAppDirection, useAppIntl } from '@codaco/app-i18n/react';
import {
  namingFor,
  type ValueNaming,
} from '@codaco/protocol-builder/fields/dynamicText/valueNaming';
import { resolveTranslation } from '@codaco/protocol-builder/localization/localizedText';

import SummaryContext from './SummaryContext';
import { SummaryDynamicValuesContext } from './SummaryText';

/**
 * What the values and the functions of the stage being summarized are called,
 * outside its text: in its rules and its sort rules. Undefined outside a stage.
 */
export const useStageNaming = (): ValueNaming | undefined => {
  const intl = useAppIntl();
  const direction = useAppDirection();
  const { protocol } = useContext(SummaryContext);
  const site = useContext(SummaryDynamicValuesContext);
  const { codebook, localization } = protocol;
  return useMemo(() => {
    if (site === undefined) return undefined;
    const { context, conditions } = site;
    return namingFor(intl, {
      context,
      codebook,
      conditions: conditions?.values ?? {},
      labelText: (label) =>
        label === undefined
          ? { text: '' }
          : resolveTranslation(label, localization, localization.defaultLocale),
      interfaceLanguage: { lang: intl.locale, dir: direction },
    });
  }, [codebook, direction, intl, localization, site]);
};
