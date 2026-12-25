import type { IntlShape } from '@codaco/app-i18n/messages';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { DynamicMessageSite } from '../fields/dynamicText/messageSite.ts';
import { namingFor } from '../fields/dynamicText/valueNaming.ts';
import { resolveTranslation } from '../localization/localizedText.ts';
import { functionRuleReadingOf } from './ruleCodebookSource.ts';
import type { FunctionRuleReading } from './ruleDescription.ts';

/**
 * How a description of a rule, outside an editor, names the functions that the
 * rules at `site` compare. It reads the protocol in its default language.
 */
export const functionReadingAtSite = (
  { context, conditions }: Pick<DynamicMessageSite, 'context' | 'conditions'>,
  {
    codebook,
    localization,
  }: Pick<CurrentProtocol, 'codebook' | 'localization'>,
  intl: IntlShape,
): FunctionRuleReading =>
  functionRuleReadingOf({
    functions: context.functions ?? {},
    codebook,
    naming: namingFor(intl, {
      context,
      codebook,
      conditions: conditions?.values ?? {},
      labelText: (label) =>
        label === undefined
          ? { text: '' }
          : resolveTranslation(label, localization, localization.defaultLocale),
    }),
  });
