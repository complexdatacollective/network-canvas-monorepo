import { useContext, useMemo } from 'react';

import { useAppDirection, useAppIntl } from '@codaco/app-i18n/react';

import type { ValueNaming } from '../../fields/dynamicText/valueNaming.ts';
import { namingAtSite } from '../../rules/functionReadingAtSite.ts';
import SummaryContext from './SummaryContext.tsx';
import { SummaryDynamicValuesContext } from './SummaryText.tsx';

/**
 * What the values and the functions of the stage being summarized are called,
 * outside its text: in its rules and its sort rules. Undefined outside a stage.
 */
export const useStageNaming = (): ValueNaming | undefined => {
  const intl = useAppIntl();
  const direction = useAppDirection();
  const { protocol } = useContext(SummaryContext);
  const site = useContext(SummaryDynamicValuesContext);
  return useMemo(
    () =>
      site === undefined
        ? undefined
        : namingAtSite(site, protocol, intl, {
            lang: intl.locale,
            dir: direction,
          }),
    [direction, intl, protocol, site],
  );
};
