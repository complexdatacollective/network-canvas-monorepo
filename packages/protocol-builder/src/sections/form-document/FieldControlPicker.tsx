import { useId } from 'react';

import { createAppIntl } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import {
  useBlockShelfOpener,
  useBlockShowsChrome,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import type { Variable } from '@codaco/protocol-validation';

import { VariableKindMark } from '../../fields/VariablePill.tsx';
import {
  controlGroupsFor,
  controlLabel,
  inputControlLabel,
} from '../collectableTypes.ts';
import { storedControlOf } from './fieldDefinition.ts';
import {
  useFormDocumentEnvironment,
  useFormStageEnvironment,
} from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';
import { InputControlPreview } from './InputControlPreview.tsx';
import { InputControlSettings } from './InputControlSettings.tsx';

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
 * that covers it exactly opens the field's shelf (`BlockShelf`) on the
 * input control (`FieldControlSettings`), under the field, or closes it
 * again. It is a disclosure button: it says whether the shelf shows the
 * input control (`aria-expanded`) and names the shelf (`aria-controls`).
 * It is a stop for Tab only while the field shows its tab.
 */
export function FieldControlButton({
  variable,
  draftControl,
  expanded,
  onPress,
}: Readonly<{
  /** The attribute, while the field has one. */
  variable: Readonly<Variable> | undefined;
  /** The input control chosen for the field while it has no attribute. */
  draftControl: string;
  /** Whether the shelf shows the input control now. */
  expanded: boolean;
  onPress: () => void;
}>) {
  const intl = useAppIntl();
  // The name shown is in the interface's words, drawn in the form's text in
  // the language being edited.
  const interfaceLanguage = useInterfaceLanguage();
  const shelf = useBlockShelfOpener();
  const reachable = useBlockShowsChrome();
  const prefixId = useId();
  const nameId = useId();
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
  return (
    <button
      type="button"
      tabIndex={reachable ? 0 : -1}
      data-field-control-trigger=""
      aria-expanded={expanded}
      aria-controls={expanded ? shelf?.panelId : undefined}
      // Named by what it chooses and the control in use: the prefix and the
      // English name are for a screen reader only; a field without a
      // control shows its name.
      aria-labelledby={current === undefined ? nameId : `${prefixId} ${nameId}`}
      onClick={(event) => {
        shelf?.opened(event.currentTarget);
        onPress();
      }}
      // Shown at once to be something to click, as the pointer reaches it,
      // and while the shelf shows the input control.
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
  );
}

/**
 * What a field's shelf shows on its input control: the "Input control"
 * select, whose list shows each control with a picture of it and a line that
 * describes it, and under it the chosen control's own settings
 * (`InputControlSettings`). The shelf stays open after a choice, so the new
 * control's settings can be set; Escape closes the list first, then the
 * shelf.
 *
 * The list offers the controls of the attribute's type, or, for a field that
 * has no attribute yet, every control, by type: the one chosen there is kept
 * on the field (`draftControl`) and decides which attributes it can be
 * given. Choosing a control for an attribute writes it to the attribute in
 * the stage's codebook (`setControl`), so it applies to every form that uses
 * the attribute; a refused write is shown under the select (`refusal`),
 * which keeps the control in use.
 */
export function FieldControlSettings({
  fieldId,
  variableId,
  variable,
  draftControl,
  setDraftControl,
  refusal,
  onRefusal,
}: Readonly<{
  fieldId: string;
  /** The field's attribute, or `''` while it has none. */
  variableId: string;
  variable: Readonly<Variable> | undefined;
  draftControl: string;
  /** Stores the input control chosen for a field without an attribute. */
  setDraftControl: (component: string) => void;
  /** The refusal of the last control chosen, shown until the next choice. */
  refusal: string | undefined;
  onRefusal: (refusal: string | undefined) => void;
}>) {
  return (
    <ControlPopupBody
      fieldId={fieldId}
      variableId={variableId}
      variable={variable}
      current={currentControlOf(variable, draftControl)}
      setDraftControl={setDraftControl}
      refusal={refusal}
      onRefusal={onRefusal}
    />
  );
}

/** The select, and the settings of the control chosen. */
function ControlPopupBody({
  fieldId,
  variableId,
  variable,
  current,
  setDraftControl,
  refusal,
  onRefusal,
}: Readonly<{
  fieldId: string;
  variableId: string;
  variable: Readonly<Variable> | undefined;
  current: string | undefined;
  setDraftControl: (component: string) => void;
  refusal: string | undefined;
  onRefusal: (refusal: string | undefined) => void;
}>) {
  const intl = useAppIntl();
  const stage = useFormStageEnvironment();
  const { localization, locale, interfaceText } = useFormDocumentEnvironment();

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
    if (variable === undefined) {
      setDraftControl(next);
      return;
    }
    onRefusal(undefined);
    const outcome = await stage.writes.setControl(variableId, next);
    if (outcome.status === 'refused') onRefusal(outcome.message);
  };

  // The fields are spaced by their own margins, as every list of fields is.
  return (
    <div>
      <UnconnectedField
        name={`${fieldId}-input-control`}
        component={SelectField}
        label={intl.formatMessage(inputControlLabel)}
        placeholder={intl.formatMessage(messages.chooseInputControl)}
        options={options}
        value={current ?? ''}
        onChange={(next) => void choose(next)}
        {...(refusal !== undefined && {
          'errors': [refusal],
          'showErrors': true,
          'aria-invalid': true,
        })}
      />
      {variable !== undefined && current !== undefined && (
        <InputControlSettings
          variableId={variableId}
          variable={variable}
          component={current}
        />
      )}
    </div>
  );
}
