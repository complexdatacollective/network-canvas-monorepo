import { type ReactNode, useId } from 'react';

import { createAppIntl } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import type { Variable } from '@codaco/protocol-validation';

import type { Box } from '../../fields/assetBlocks/settingsPlacement.ts';
import { BlockSettingsPopover } from '../../fields/BlockSettingsPopover.tsx';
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

/**
 * Whether a field's input control popup is open, and the refusal of the
 * last control chosen in it, which it shows under the list until the next
 * choice or until it closes. Kept by the field's block, which shows its
 * actions while the popup is open and opens the popup with a refusal made as
 * the attribute was chosen.
 */
export type ControlMenuState = Readonly<{
  open: boolean;
  refusal?: string;
}>;

export const CONTROL_MENU_CLOSED: ControlMenuState = { open: false };

export type FieldControlPickerProps = Readonly<{
  fieldId: string;
  /** The field's attribute, or `''` while it has none. */
  variableId: string;
  /** The attribute, while the field has one. */
  variable: Readonly<Variable> | undefined;
  /** The input control chosen for the field while it has no attribute. */
  draftControl: string;
  /** Stores the input control chosen for a field without an attribute. */
  setDraftControl: (component: string) => void;
  /** Selects the field and leaves focus where it is, as the popup opens. */
  selectKeepingFocus: () => void;
  /**
   * Whether the field's actions are shown: only then is the control a stop
   * for Tab, after the settings and delete buttons.
   */
  showsTab: boolean;
  /** Whether the popup is open, and the refusal it shows. */
  menu: ControlMenuState;
  onMenuChange: (menu: ControlMenuState) => void;
  /** The control as the participant meets it, drawn as a picture. */
  children: ReactNode;
}>;

/** The drawn control that the popup of `button` never covers. */
const drawnControlOf = (button: HTMLElement): readonly Box[] => {
  const control = button.closest('[data-field-control]');
  return control === null ? [] : [control.getBoundingClientRect()];
};

/**
 * The input control of a field in the form editor, as the button that
 * chooses it: the control drawn in the block stays a picture, and a button
 * that covers it exactly opens the field's input control popup beside it
 * (placed as a block's settings are, `BlockSettingsPopover`). The popup has
 * the "Input control" select, whose list shows each control with a picture
 * of it and a line that describes it, and under it the chosen control's own
 * settings (`InputControlSettings`). It stays open after a choice, so the
 * new control's settings can be set; Escape closes the list first, then the
 * popup.
 *
 * The list offers the controls of the attribute's type, or, for a field that
 * has no attribute yet, every control, by type: the one chosen there is kept
 * on the field (`draftControl`) and decides which attributes it can be
 * given. Choosing a control for an attribute writes it to the attribute in
 * the stage's codebook (`setControl`), so it applies to every form that uses
 * the attribute; a refused write is shown under the select, which keeps the
 * control in use.
 */
export function FieldControlPicker({
  fieldId,
  variableId,
  variable,
  draftControl,
  setDraftControl,
  selectKeepingFocus,
  showsTab,
  menu,
  onMenuChange,
  children,
}: FieldControlPickerProps) {
  const intl = useAppIntl();
  const prefixId = useId();
  const nameId = useId();

  // The control the field is collected with: the attribute's, as stored,
  // or the one kept on a field without an attribute.
  const current =
    variable === undefined
      ? draftControl === ''
        ? undefined
        : draftControl
      : storedControlOf(variable);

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
    <>
      <BlockSettingsPopover
        name="Input control"
        open={menu.open}
        onOpenChange={(next) =>
          onMenuChange(next ? { ...menu, open: true } : CONTROL_MENU_CLOSED)
        }
        select={selectKeepingFocus}
        // The control stays in sight, so that a choice shows on it.
        keepOut={drawnControlOf}
        popupProps={{ 'data-field-control-popup': fieldId }}
        trigger={
          <button
            type="button"
            tabIndex={showsTab ? 0 : -1}
            data-field-control-trigger=""
            // Named by what it chooses and the control in use: the prefix
            // and the English name are for a screen reader only; a field
            // without a control shows its name.
            aria-labelledby={
              current === undefined ? nameId : `${prefixId} ${nameId}`
            }
            // Shown at once to be something to click, as the pointer
            // reaches it, and while its popup is open.
            className="focusable data-popup-open:focus-styles absolute inset-0 flex cursor-pointer items-center justify-center rounded-sm text-sm text-current/70 hover:bg-current/10 data-popup-open:bg-current/10"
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
              <span id={nameId}>{visibleName}</span>
            )}
          </button>
        }
      >
        {menu.open && (
          <ControlPopupBody
            fieldId={fieldId}
            variableId={variableId}
            variable={variable}
            current={current}
            setDraftControl={setDraftControl}
            menu={menu}
            onMenuChange={onMenuChange}
          />
        )}
      </BlockSettingsPopover>
      {children}
    </>
  );
}

/**
 * What the input control popup contains while it is open: the select, and
 * the settings of the control chosen.
 */
function ControlPopupBody({
  fieldId,
  variableId,
  variable,
  current,
  setDraftControl,
  menu,
  onMenuChange,
}: Readonly<{
  fieldId: string;
  variableId: string;
  variable: Readonly<Variable> | undefined;
  current: string | undefined;
  setDraftControl: (component: string) => void;
  menu: ControlMenuState;
  onMenuChange: (menu: ControlMenuState) => void;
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
    onMenuChange({ open: true });
    const outcome = await stage.writes.setControl(variableId, next);
    if (outcome.status === 'refused') {
      onMenuChange({ open: true, refusal: outcome.message });
    }
  };

  // The fields are spaced by their own margins, as every list of fields is.
  return (
    <div className="w-[30rem] max-w-full">
      <UnconnectedField
        name={`${fieldId}-input-control`}
        component={SelectField}
        label={intl.formatMessage(inputControlLabel)}
        placeholder={intl.formatMessage(messages.chooseInputControl)}
        options={options}
        value={current ?? ''}
        onChange={(next) => void choose(next)}
        {...(menu.refusal !== undefined && {
          'errors': [menu.refusal],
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
