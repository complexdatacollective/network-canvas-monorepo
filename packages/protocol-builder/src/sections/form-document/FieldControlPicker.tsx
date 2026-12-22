import { useId, useRef } from 'react';

import { createAppIntl } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { useBlockShowsChrome } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import type { Variable } from '@codaco/protocol-validation';

import { VariableKindMark } from '../../fields/VariablePill.tsx';
import { controlGroupsFor, controlLabel } from '../collectableTypes.ts';
import { storedControlOf } from './fieldDefinition.ts';
import {
  useFormDocumentEnvironment,
  useFormStageEnvironment,
} from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';
import { InputControlPreview } from './InputControlPreview.tsx';

// Screen-reader text stays in English whatever the interface language.
const englishIntl = createAppIntl({ locale: 'en' });

/** The English name of an input control, for its screen-reader name. */
const englishControlName = (component: string | undefined): string => {
  const label = controlLabel(component);
  return label === undefined
    ? (component ?? '')
    : englishIntl.formatMessage(label);
};

/** The input control that a field is collected with now, if any. */
const currentControlOf = (
  variable: Readonly<Variable> | undefined,
  draftControl: string,
): string | undefined =>
  variable === undefined
    ? draftControl === ''
      ? undefined
      : draftControl
    : storedControlOf(variable);

/**
 * The input control of a field in the form editor, as the button that
 * chooses it: the control drawn in the block stays a picture, and a button
 * that covers it exactly opens the list of input controls over the page,
 * each with a picture of it and a line that describes it. It is a stop for
 * Tab only while the field shows its tab. The settings of the control are
 * part of the field's settings (`FieldSettings`).
 *
 * The list offers the controls of the attribute's type, or, for a field that
 * has no attribute yet, every control, by type: the one chosen there is kept
 * on the field (`draftControl`) and decides which attributes it can be
 * given. Choosing a control for an attribute writes it to the attribute in
 * the stage's codebook (`setControl`), so it applies to every form that uses
 * the attribute; a refused write is told to `onRefusal`, and the control in
 * use is kept.
 */
export function FieldControlButton({
  variableId,
  variable,
  draftControl,
  setDraftControl,
  onOpen,
  onRefusal,
}: Readonly<{
  /** The field's attribute, or `''` while it has none. */
  variableId: string;
  /** The attribute, while the field has one. */
  variable: Readonly<Variable> | undefined;
  /** The input control chosen for the field while it has no attribute. */
  draftControl: string;
  /** Stores the input control chosen for a field without an attribute. */
  setDraftControl: (component: string) => void;
  onOpen: () => void;
  /** Told of the refusal of the control chosen, and of each new choice. */
  onRefusal: (refusal: string | undefined) => void;
}>) {
  const intl = useAppIntl();
  // The name shown is in the interface's words, drawn in the form's text in
  // the language being edited.
  const interfaceLanguage = useInterfaceLanguage();
  const stage = useFormStageEnvironment();
  const { localization, locale, interfaceText } = useFormDocumentEnvironment();
  const reachable = useBlockShowsChrome();
  const prefixId = useId();
  const nameId = useId();
  // Whether a press outside the list closed it: focus then stays where the
  // press put it, so that the control is left, rather than going back to it.
  const pressedElsewhere = useRef(false);
  const current = currentControlOf(variable, draftControl);
  const visibleName =
    current === undefined
      ? intl.formatMessage(messages.chooseInputControl)
      : variable === undefined
        ? (() => {
            const label = controlLabel(current);
            return label === undefined ? current : intl.formatMessage(label);
          })()
        : undefined;

  const options = controlGroupsFor(variable?.type).map((group) => ({
    label: intl.formatMessage(group.label),
    icon: <VariableKindMark kind={group.type} />,
    options: group.controls.map((control) => ({
      value: control.value,
      label: intl.formatMessage(control.label),
      description: intl.formatMessage(control.description),
      preview: (
        <InputControlPreview
          control={control.value}
          type={group.type}
          variable={variable}
          localization={localization}
          locale={locale}
          interfaceText={interfaceText}
        />
      ),
    })),
  }));

  const choose = async (next: unknown) => {
    if (typeof next !== 'string' || next === current) return;
    onRefusal(undefined);
    if (variable === undefined) {
      setDraftControl(next);
      return;
    }
    const outcome = await stage.writes.setControl(variableId, next);
    if (outcome.status === 'refused') onRefusal(outcome.message);
  };

  return (
    <SelectField
      options={options}
      value={current ?? ''}
      onChange={(next) => void choose(next)}
      // The rest of the page can be used while the list is open, so the
      // press that closes the list also does what it does there.
      modal={false}
      onOpenChange={(open, { reason }) => {
        pressedElsewhere.current = reason === 'outside-press';
        if (open) onOpen();
      }}
      finalFocus={() => !pressedElsewhere.current}
      // Named by what it chooses and the control in use: the prefix and the
      // English name are for a screen reader only; a field without a
      // control shows its name.
      aria-labelledby={current === undefined ? nameId : `${prefixId} ${nameId}`}
      trigger={
        <button
          type="button"
          tabIndex={reachable ? 0 : -1}
          data-field-control-trigger=""
          // Shown at once to be something to click, as the pointer reaches
          // it, and while its list is open.
          className="focusable aria-expanded:focus-styles absolute inset-0 z-10 flex cursor-pointer items-center justify-center rounded-sm text-sm text-current/80 hover:bg-current/10 aria-expanded:bg-current/10"
        >
          {current !== undefined && (
            <span id={prefixId} className="sr-only" lang="en">
              {'Input control: '}
            </span>
          )}
          {visibleName === undefined ? (
            <span id={nameId} className="sr-only" lang="en">
              {englishControlName(current)}
            </span>
          ) : (
            <span id={nameId} {...interfaceLanguage}>
              {visibleName}
            </span>
          )}
        </button>
      }
    />
  );
}
