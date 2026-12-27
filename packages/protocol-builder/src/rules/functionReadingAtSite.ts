import type { IntlShape } from '@codaco/app-i18n/messages';
import type { InterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { DynamicMessageSite } from '../fields/dynamicText/messageSite.ts';
import {
  namingFor,
  type ValueNaming,
} from '../fields/dynamicText/valueNaming.ts';
import { resolveTranslation } from '../localization/localizedText.ts';
import { functionRuleReadingOf } from './ruleCodebookSource.ts';
import type { FunctionRuleReading } from './ruleDescription.ts';

type Site = Pick<DynamicMessageSite, 'context' | 'conditions'>;
type SiteProtocol = Pick<CurrentProtocol, 'codebook' | 'localization'>;

/**
 * What the values and the functions at `site` are called outside an editor. It
 * reads the protocol in its default language.
 */
export const namingAtSite = (
  { context, conditions }: Site,
  { codebook, localization }: SiteProtocol,
  intl: IntlShape,
  interfaceLanguage?: InterfaceLanguage,
): ValueNaming =>
  namingFor(intl, {
    context,
    codebook,
    conditions: conditions?.values ?? {},
    labelText: (label) =>
      label === undefined
        ? { text: '' }
        : resolveTranslation(label, localization, localization.defaultLocale),
    interfaceLanguage,
  });

/**
 * How a description of a rule, outside an editor, names the functions that the
 * rules at `site` compare.
 */
export const functionReadingAtSite = (
  site: Site,
  protocol: SiteProtocol,
  intl: IntlShape,
): FunctionRuleReading =>
  functionRuleReadingOf({
    functions: site.context.functions ?? {},
    codebook: protocol.codebook,
    naming: namingAtSite(site, protocol, intl),
  });
