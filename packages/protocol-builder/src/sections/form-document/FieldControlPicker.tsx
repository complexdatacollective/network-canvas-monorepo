import { type ReactNode, useId } from 'react';

import { createAppIntl } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@codaco/fresco-ui/DropdownMenu';
import type { Variable } from '@codaco/protocol-validation';

import { VariableKindMark } from '../../fields/VariablePill.tsx';
import { controlGroupsFor, controlLabel } from '../collectableTypes.ts';
import { controlOf } from './fieldDefinition.ts';
import { useFormStageEnvironment } from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';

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
 * Whether a field's list of input controls is open, and the refusal of the
 * last control chosen in it, which it shows until the next choice or until it
 * closes. Kept by the field's block, which shows its tab while the list is
 * open and opens the list with a refusal made as the attribute was chosen.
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
  /** Selects the field and leaves focus where it is, as the list opens. */
  selectKeepingFocus: () => void;
  /** Whether the field's tab is shown: only then does Tab stop here. */
  showsTab: boolean;
  menu: ControlMenuState;
  onMenuChange: (menu: ControlMenuState) => void;
  /** The control as the participant meets it, drawn as a picture. */
  children: ReactNode;
}>;

/**
 * The input control of a field in the form editor, as the button that
 * chooses it: the control drawn in the block stays a picture, and a button
 * that covers it exactly opens the list of input controls beside it. The list
 * offers the controls of the attribute's type, the one in use checked, or,
 * for a field that has no attribute yet, every control, by type: the one
 * chosen there is kept on the field (`draftControl`) and decides which
 * attributes it can be given.
 *
 * Choosing a control for an attribute writes it to the attribute in the
 * stage's codebook (`setControl`), so it applies to every form that uses the
 * attribute. A refused write keeps the list open, with the reason and the
 * control in use still checked.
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
  const stage = useFormStageEnvironment();
  const prefixId = useId();
  const nameId = useId();
  const menuNameId = useId();

  const current =
    variable === undefined
      ? draftControl === ''
        ? undefined
        : draftControl
      : controlOf(variable);
  const groups = controlGroupsFor(variable?.type);

  const changeOpen = (next: boolean) => {
    onMenuChange(next ? { ...menu, open: true } : CONTROL_MENU_CLOSED);
    if (next) selectKeepingFocus();
  };

  const choose = async (next: string) => {
    if (next === current) {
      changeOpen(false);
      return;
    }
    if (variable === undefined) {
      setDraftControl(next);
      changeOpen(false);
      return;
    }
    onMenuChange({ open: true });
    const outcome = await stage.writes.setControl(variableId, next);
    if (outcome.status === 'refused') {
      onMenuChange({ open: true, refusal: outcome.message });
      return;
    }
    changeOpen(false);
  };

  const visibleName =
    variable === undefined
      ? current === undefined
        ? intl.formatMessage(messages.chooseInputControl)
        : (() => {
            const label = controlLabel(current);
            return label === undefined ? current : intl.formatMessage(label);
          })()
      : undefined;

  return (
    <DropdownMenu open={menu.open} onOpenChange={changeOpen}>
      <DropdownMenuTrigger
        tabIndex={showsTab ? 0 : -1}
        data-field-control-trigger=""
        // Named by what it chooses and the control in use: the prefix and the
        // English name are for a screen reader only; a field without an
        // attribute shows its name.
        aria-labelledby={
          variable === undefined && current === undefined
            ? nameId
            : `${prefixId} ${nameId}`
        }
        className="focusable data-popup-open:focus-styles absolute inset-0 flex cursor-pointer items-center justify-center rounded-sm text-sm text-current/70"
      >
        {(variable !== undefined || current !== undefined) && (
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
      </DropdownMenuTrigger>
      {children}
      <DropdownMenuContent
        side="bottom"
        align="start"
        sideOffset={4}
        showArrow={false}
        aria-labelledby={menuNameId}
        className="min-w-56"
        data-field-control-menu={fieldId}
      >
        <span id={menuNameId} className="sr-only" lang="en">
          {'Input control'}
        </span>
        {groups.map((group) => (
          <DropdownMenuGroup key={group.type}>
            <DropdownMenuLabel className="flex items-center gap-2">
              <VariableKindMark kind={group.type} />
              {intl.formatMessage(group.label)}
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup value={current ?? null}>
              {group.controls.map((control) => (
                <DropdownMenuRadioItem
                  key={control.value}
                  value={control.value}
                  closeOnClick={false}
                  onClick={() => void choose(control.value)}
                >
                  {intl.formatMessage(control.label)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
        ))}
        {menu.refusal !== undefined && (
          <p role="alert" className="text-destructive px-4 py-1.5 text-sm">
            {menu.refusal}
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
