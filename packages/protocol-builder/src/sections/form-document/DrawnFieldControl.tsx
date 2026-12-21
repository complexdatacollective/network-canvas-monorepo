import type { ComponentProps } from 'react';

import {
  InterviewI18nProvider,
  ProtocolFieldControl,
  type ProtocolFieldDefinition,
} from '@codaco/interview';
import type { InterfaceText, LocaleTag } from '@codaco/protocol-validation';

import type { ProtocolLocalization } from '../../localization/localizedText.ts';
import { FieldControlLanguage } from './FieldControlLanguage.tsx';

/**
 * An input control drawn as the interview draws it for `field`, in the
 * language being edited: the same code the participant's control is drawn
 * by, so a picture of a control (a field block's, or a preview in the list of
 * input controls) cannot drift from what the participant sees. It takes no
 * answer: the caller makes it inert.
 */
export function DrawnFieldControl({
  field,
  labelledBy,
  localization,
  locale,
  interfaceText,
  parts,
}: Readonly<{
  field: ProtocolFieldDefinition;
  /** The id of what names the control (the field's question). */
  labelledBy: string;
  localization: ProtocolLocalization;
  locale: LocaleTag;
  interfaceText: InterfaceText | undefined;
  /** What is drawn (`ProtocolFieldControl`): everything, unless given. */
  parts?: ComponentProps<typeof ProtocolFieldControl>['parts'];
}>) {
  return (
    <InterviewI18nProvider>
      <FieldControlLanguage
        localization={localization}
        locale={locale}
        interfaceText={interfaceText}
      >
        <ProtocolFieldControl
          key={`${field.variable}:${field.component}`}
          field={field}
          labelledBy={labelledBy}
          {...(parts !== undefined && { parts })}
        />
      </FieldControlLanguage>
    </InterviewI18nProvider>
  );
}
