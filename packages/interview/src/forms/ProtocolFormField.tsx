'use client';

import { Pencil } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';

import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import type { FieldValue } from '@codaco/fresco-ui/form/Field/types';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import type { ValidationContext } from '@codaco/fresco-ui/form/store/types';
import { RenderMarkdown } from '@codaco/fresco-ui/RenderMarkdown';

import { DynamicMarkdown } from '../dynamicValues/DynamicText';
import { runtimeMessages } from '../i18n/runtimeMessages';
import type { LockedAnswer } from '../interfaces/Anonymisation/useProtectedFormValues';
import { useResolveLocalizedString } from '../localization/ProtocolLocalizationProvider';
import ProtocolField, {
  type ProtocolFieldDefinition,
  protocolFieldLayout,
  shownHint,
  shownLabel,
} from './ProtocolField';
import type { ValidationNetwork } from './useValidationNetwork';

type ProtocolFormFieldProps = {
  field: ProtocolFieldDefinition;
  /** Whether this question's stored answer can never be shown. */
  unavailable: boolean;
  /**
   * Set while this question's stored answer cannot be shown or changed (see
   * `useProtectedFormValues`): whether an answer is stored.
   */
  locked?: LockedAnswer;
  initialValue?: FieldValue;
  autoFocus?: boolean;
  /** Everything but the network, which `validationNetwork` gives. */
  validationContext?: Omit<ValidationContext, keyof ValidationNetwork>;
  /** The network this question's rules compare with. */
  validationNetwork?: ValidationNetwork;
};

/**
 * A new answer left empty keeps the stored one, which already answered the
 * question, so the replacement is not itself required.
 */
function asReplacement(
  field: ProtocolFieldDefinition,
): ProtocolFieldDefinition {
  if (!field.validation) return field;
  return {
    ...field,
    validation: Object.fromEntries(
      Object.entries(field.validation).filter(([rule]) => rule !== 'required'),
    ),
  };
}

/**
 * Stands in for a locked answer. It is never derived from the answer, so it
 * says nothing of the answer's length.
 */
const LOCKED_ANSWER_MASK = 'protected';

/** Read by a screen reader only, so it stays English. */
const LOCKED_ANSWER_DESCRIPTION =
  'This answer is protected. Enter your passphrase to see or change it.';

/**
 * A question whose stored answer cannot be shown or changed until the
 * passphrase is entered: a disabled password field, showing a stand-in for
 * the answer when one is stored and nothing when it is not. It is not part of
 * the form, so it is never checked, submitted or counted as changed. A
 * disabled field is left out of the tab order, so its description tells a
 * screen reader why it cannot be used; nothing is shown about it.
 *
 * Every form that can show a protected answer renders a locked question with
 * this, including controls an interface draws itself rather than through
 * `useProtocolForm`.
 */
export function LockedAnswerField({
  name,
  label,
  hint,
  answered,
  inline,
}: {
  /** The question's variable. */
  name: string;
  label: ReactNode;
  hint?: ReactNode;
  answered: boolean;
  /**
   * Whether the field is laid out beside its question, as the question is
   * when it can be answered (see `protocolFieldLayout`).
   */
  inline?: boolean;
}) {
  return (
    <UnconnectedField
      name={name}
      label={label}
      {...protocolFieldLayout({ inline })}
      hint={
        <>
          {typeof hint === 'string' ? (
            <RenderMarkdown>{hint}</RenderMarkdown>
          ) : (
            hint
          )}
          <span className="sr-only" lang="en">
            {LOCKED_ANSWER_DESCRIPTION}
          </span>
        </>
      }
      component={InputField}
      type="password"
      disabled
      autoComplete="off"
      value={answered ? LOCKED_ANSWER_MASK : ''}
    />
  );
}

/**
 * A question whose stored answer can never be shown, kept as it is stored,
 * with a new answer offered in its place.
 */
function UnavailableAnswer({
  field,
  onReplace,
}: {
  field: ProtocolFieldDefinition;
  onReplace: () => void;
}) {
  const intl = useAppIntl();
  const resolve = useResolveLocalizedString();

  return (
    <UnconnectedField
      name={field.variable}
      label={shownLabel(resolve(field.label))}
      {...protocolFieldLayout(field)}
      hint={<AppMessage message={runtimeMessages.answerUnavailableKept} />}
      component={InputField}
      value={intl.formatMessage(runtimeMessages.answerUnavailable)}
      readOnly
      suffixComponent={
        <IconButton
          type="button"
          size="sm"
          variant="text"
          icon={<Pencil aria-hidden />}
          aria-label="Enter a new answer"
          lang="en"
          onClick={onReplace}
        />
      }
    />
  );
}

/**
 * One question of a protocol form. While its stored answer is locked, the
 * question is shown as a `LockedAnswerField`. While its stored answer can
 * never be shown, the question is shown read-only as "Answer unavailable" and
 * that answer is kept as it is stored; the participant may choose to enter a
 * new one, which replaces it once given.
 *
 * Replacing renders the same field the question renders once its new answer
 * is readable, so a form that saves as the participant types keeps the field,
 * and their focus in it, when the saved answer arrives.
 */
export default function ProtocolFormField({
  field,
  unavailable,
  locked,
  initialValue,
  autoFocus,
  validationContext: formValidationContext,
  validationNetwork,
}: ProtocolFormFieldProps) {
  const [replacing, setReplacing] = useState(false);
  // A new context re-registers the field, so it keeps its identity while
  // the form's context and this question's network do.
  const validationContext = useMemo(
    () =>
      formValidationContext === undefined || validationNetwork === undefined
        ? undefined
        : { ...formValidationContext, ...validationNetwork },
    [formValidationContext, validationNetwork],
  );
  const resolve = useResolveLocalizedString();
  const authoredHint =
    field.hint === undefined ? undefined : resolve(field.hint);

  if (locked !== undefined) {
    return (
      <LockedAnswerField
        name={field.variable}
        label={shownLabel(resolve(field.label))}
        hint={authoredHint === undefined ? undefined : shownHint(authoredHint)}
        answered={locked === 'answered'}
        inline={field.inline}
      />
    );
  }

  if (unavailable && !replacing) {
    return (
      <UnavailableAnswer field={field} onReplace={() => setReplacing(true)} />
    );
  }

  if (unavailable) {
    return (
      <ProtocolField
        field={asReplacement(field)}
        hint={
          <>
            {authoredHint?.parts !== undefined ? (
              <DynamicMarkdown render={<span />} parts={authoredHint.parts} />
            ) : (
              authoredHint !== undefined && (
                <RenderMarkdown render={<span />}>
                  {authoredHint.text}
                </RenderMarkdown>
              )
            )}
            <p>
              <AppMessage message={runtimeMessages.answerUnavailableKept} />
            </p>
          </>
        }
        autoFocus
        validationContext={validationContext}
      />
    );
  }

  return (
    <ProtocolField
      field={field}
      initialValue={initialValue}
      autoFocus={autoFocus}
      validationContext={validationContext}
    />
  );
}
