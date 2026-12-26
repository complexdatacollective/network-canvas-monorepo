import { useMemo } from 'react';

import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import {
  type LocalizedString,
  stageTextSiteAt,
} from '@codaco/protocol-validation';

import { LocalizedInputField } from '../fields/LocalizedStringField.tsx';
import { useDefaultLanguageTextRule } from './defaultLanguageText.ts';
import { REQUIRED } from './requiredField.ts';
import { useStageEditorForm } from './stageEditorContext.ts';

/** One text setting a stage editor asks for: where it is held and what it is called. */
export type WordingSetting = Readonly<{
  /** The dotted path the stage holds the setting at, such as `tooltips.resumeLayout`. */
  path: string;
  label: MessageDescriptor;
  hint?: MessageDescriptor;
}>;

/**
 * A required setting of built-in wording (see `built-in-wording.ts`) in
 * every protocol language, started with the wording it was given: what the
 * stage holds, or Network Canvas's wording when the stage does not hold it
 * yet.
 *
 * It is edited as any other text of the stage is, with the same toolbar and
 * Attribute menu. What it can show is read from the declaration of the
 * setting in the stage's schema (`stageTextSiteAt`): what the stage's text
 * can show, and the contextual attributes of its wording, such as the name
 * of the stage's node type, some of which it must show. Saving the stage
 * checks every language against the same rules (`checkStageDraft`).
 */
export function WordingRow({
  setting,
  initialValue,
}: Readonly<{
  setting: WordingSetting;
  initialValue?: LocalizedString | undefined;
}>) {
  const intl = useAppIntl();
  const { identity } = useStageEditorForm();
  const defaultLanguageText = useDefaultLanguageTextRule();
  // The schema is walked once for each setting, not on every keystroke.
  const { dynamicValues, contextualValues } = useMemo(
    () => stageTextSiteAt(identity.type, setting.path.split('.')),
    [identity.type, setting.path],
  );
  return (
    <Field<typeof LocalizedInputField>
      name={setting.path}
      component={LocalizedInputField}
      label={intl.formatMessage(setting.label)}
      hint={
        setting.hint === undefined
          ? undefined
          : intl.formatMessage(setting.hint)
      }
      initialValue={initialValue}
      required={REQUIRED}
      {...(defaultLanguageText !== undefined && {
        custom: defaultLanguageText,
      })}
      {...(dynamicValues !== undefined && { dynamicValues })}
      {...(contextualValues !== undefined && { contextualValues })}
    />
  );
}
