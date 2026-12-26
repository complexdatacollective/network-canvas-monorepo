import { useMemo } from 'react';
import { z } from 'zod/mini';

import type { CustomFieldValidation } from '@codaco/fresco-ui/form/store/types';
import isUnanswered from '@codaco/fresco-ui/form/validation/utils/isUnanswered';
import { isLocalizedString } from '@codaco/protocol-builder-core/operations/localizedStrings';
import {
  lacksDefaultLanguageText,
  type LocaleTag,
} from '@codaco/protocol-validation';

import { useProtocolLocalization } from '../localization/ProtocolLocalization.tsx';
import { REQUIRED } from './requiredField.ts';

/**
 * Whether a field's value is wording that a reader of the protocol's default
 * language would be shown no text for: none in that language or in a
 * closely related language (`lacksDefaultLanguageText`). A protocol cannot
 * be downloaded while text that the interview shows has none
 * (`findBuiltInWordingProblems`), so a field holding Network Canvas's
 * wording or the researcher's own is not answered until it has some.
 */
export const lacksDefaultLanguageWording = (
  value: unknown,
  defaultLocale: LocaleTag,
): boolean =>
  isLocalizedString(value) && lacksDefaultLanguageText(value, defaultLocale);

/**
 * `isUnanswered`, with wording that has no text in the default language
 * counted as empty: a stage editor waits for a save before it says either.
 */
export const isUnansweredWording = (
  value: unknown,
  defaultLocale: LocaleTag | undefined,
): boolean =>
  isUnanswered(value) ||
  (defaultLocale !== undefined &&
    lacksDefaultLanguageWording(value, defaultLocale));

/**
 * The rule of a required wording field. Fresco's `required` rule passes any
 * object, so wording with text only in another language would pass it; this
 * one refuses it with the field's required message.
 */
const defaultLanguageTextRule = (
  defaultLocale: LocaleTag,
  message: string = REQUIRED,
): CustomFieldValidation => ({
  schema: z.unknown().check(
    z.superRefine((value, ctx) => {
      if (lacksDefaultLanguageWording(value, defaultLocale)) {
        ctx.addIssue({ code: 'custom', input: value, message });
      }
    }),
  ),
});

/**
 * `defaultLanguageTextRule` for the open protocol, for the `custom` prop of
 * a required wording field beside its `required` rule. Nothing outside a
 * protocol, where there is no default language.
 */
export function useDefaultLanguageTextRule(
  message: string = REQUIRED,
): CustomFieldValidation | undefined {
  const defaultLocale = useProtocolLocalization()?.defaultLocale;
  return useMemo(
    () =>
      defaultLocale === undefined
        ? undefined
        : defaultLanguageTextRule(defaultLocale, message),
    [defaultLocale, message],
  );
}
