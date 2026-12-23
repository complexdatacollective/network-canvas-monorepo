import { type RefObject, useEffect, useRef, useState } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import {
  BlockDeleteButton,
  BlockSettingsButton,
  BlockTab,
  type RichTextFieldBlockViewProps,
  useBlockSettingsOpen,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import { Popover, PopoverTrigger } from '@codaco/fresco-ui/Popover';
import type { Variable } from '@codaco/protocol-validation';

import { PillPopoverContent } from '../../fields/dynamicText/PillPopoverContent.tsx';
import {
  BESIDE_COLLISIONS,
  DROPDOWN_COLLISIONS,
} from '../../fields/popupCollisions.ts';
import {
  type TakeOut,
  takeOutNow,
  takeOutOnClose,
} from '../../fields/takeOutOnClose.ts';
import { useSideWithRoom } from '../../fields/useSideWithRoom.ts';
import { VARIABLE_PICKER_POPUP_MARKER } from '../../fields/VariablePickerList.tsx';
import {
  VariablePill,
  variablePillKindOf,
} from '../../fields/VariablePill.tsx';
import {
  useFinishStageStep,
  useJoinStageStep,
} from '../../form/StageHistoryProvider.tsx';
import { useLatest } from '../../state/useLatest.ts';
import { TranslationFieldSettings } from './FieldAttributePicker.tsx';
import { FieldSettings } from './FieldSettings.tsx';
import { useFormDocumentEnvironment } from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';

/**
 * The name of a field's settings and of the button that opens them. Read
 * only by a screen reader, so plain English.
 */
const SETTINGS_NAME = 'Field settings';

/** How wide the settings are, where there is room, as in their class name. */
const SETTINGS_WIDTH_IN_REM = 36;

/**
 * What a field's tab says of the field: the attribute that it collects, that
 * it has none yet, or that its attribute was deleted. A label: the attribute
 * is chosen in the field's settings.
 */
function FieldAttribute({
  chosen,
  variable,
}: Readonly<{
  /** Whether an attribute was chosen, which the codebook may no longer have. */
  chosen: boolean;
  variable: Readonly<Variable> | undefined;
}>) {
  const intl = useAppIntl();
  // What the field lacks is said in the interface's words, drawn in the
  // form's text in the language being edited.
  const interfaceLanguage = useInterfaceLanguage();
  return (
    // As wide as its name, up to a limit, and cut short where the field is
    // too narrow for the name and the buttons.
    <div className="flex max-w-60 min-w-0 ps-1" data-field-attribute="">
      {variable !== undefined ? (
        <>
          <span className="sr-only" lang="en">
            {'Attribute: '}
          </span>
          <VariablePill
            name={variable.name}
            size="sm"
            kind={variablePillKindOf(variable.type)}
          />
        </>
      ) : chosen ? (
        <VariablePill
          name={intl.formatMessage(messages.missingAttribute)}
          {...interfaceLanguage}
          size="sm"
          missing
        />
      ) : (
        <VariablePill
          name={intl.formatMessage(messages.chooseAttribute)}
          {...interfaceLanguage}
          size="sm"
          dashed
        />
      )}
    </div>
  );
}

/**
 * The tab of a field (`BlockTab`), on the top edge of the field while the
 * field shows its chrome (the pointer is over it, or it is selected):
 * the attribute's pill, the button that opens the field's settings, where it
 * has any here (`hasSettings`), and the button that deletes the field. The
 * settings open in a popover at their button, on its left or its right where
 * there is room for them, and otherwise below or above it: in a stage editor
 * `FieldSettings`, and in the translation table only the choice of the
 * field's attribute (`TranslationFieldSettings`). They open by themselves as
 * a field is put in, from the Insert menu or with Mod-Shift-F.
 *
 * Changes made in the settings apply at once. Dismissing them takes away a
 * field that has nothing in it, without an attribute, an input control, a
 * question or a hint, unless they were dismissed by a press in the field's
 * own block, to write its question first, say, or on their button. Once they
 * close, the keyboard goes to the question of a field just put in, or else
 * back to the button, unless the researcher moved it elsewhere, which keeps
 * it (`takeOutOnClose`).
 */
export function FieldTab({
  field,
  variable,
  hasSettings,
}: Readonly<{
  field: RichTextFieldBlockViewProps;
  variable: Readonly<Variable> | undefined;
  hasSettings: boolean;
}>) {
  const environment = useFormDocumentEnvironment();
  const { attributes, remove, selectKeepingFocus, element } = field;
  const { fieldId } = attributes;
  // The popover opens once the tab has drawn the button that it stands at.
  const [button, setButton] = useState<HTMLElement | null>(null);
  const settings =
    hasSettings && environment.settings?.fieldId === fieldId
      ? environment.settings
      : undefined;
  const open = settings !== undefined;
  const side = useSideWithRoom(button, open, SETTINGS_WIDTH_IN_REM);
  const popup = useRef<HTMLDivElement>(null);
  const latest = useLatest({ field, settings, button });
  const pressedInBlock = usePressedInBlock(element);
  // Set while a dismissal waits for the press that made it to land, so that
  // it is answered once.
  const dismissing = useRef(false);

  const join = useJoinStageStep();
  useFinishStageStep(
    settings?.justPutIn === true && attributes.variable === '',
  );

  const dismiss = (takeOut: TakeOut) => {
    if (dismissing.current) return;
    dismissing.current = true;
    takeOut(({ focus }) => {
      dismissing.current = false;
      const now = latest();
      if (now.settings === undefined) return;
      const { variable: held, component } = now.field.attributes;
      const nothingInIt = now.field.empty && held === '' && component === '';
      if (nothingInIt && (focus || !pressedInBlock.current)) {
        // Part of putting the field in, for the stage's Undo, not a deletion.
        join(() => remove({ focus }));
        environment.closeSettings({ focusText: focus });
        return;
      }
      if (focus && !now.settings.justPutIn) now.button?.focus();
      environment.closeSettings({
        focusText: focus && now.settings.justPutIn,
      });
    });
  };

  // The field keeps its tab, which the popover stands at, and its ring.
  useBlockSettingsOpen(open, () =>
    environment.closeSettings({ focusText: false }),
  );
  // Until the field has an attribute, the keyboard's Undo and Redo close the
  // settings (`useHistoryKeysClose`).
  useHistoryKeysClose(open && attributes.variable === '', element, () =>
    dismiss(takeOutNow),
  );

  return (
    <Popover
      open={open && button !== null}
      onOpenChange={(next, { reason, event }) => {
        if (next) {
          // The field is drawn as the one being worked on.
          selectKeepingFocus();
          environment.openSettings(fieldId);
          return;
        }
        if (inDialogOver(event, popup.current, element())) return;
        if (reason === 'trigger-press') {
          // Closed at their own button: the field stays, even a new one that
          // is still empty, as its question may be written first.
          button?.focus();
          environment.closeSettings({ focusText: false });
          return;
        }
        dismiss(takeOutOnClose(reason, event, settingsElements(popup)));
      }}
    >
      <BlockTab place="top-edge">
        <FieldAttribute
          chosen={attributes.variable !== ''}
          variable={variable}
        />
        {hasSettings && (
          <PopoverTrigger asChild nativeButton ref={setButton}>
            <BlockSettingsButton name={SETTINGS_NAME} />
          </PopoverTrigger>
        )}
        <BlockDeleteButton name="Delete field" onClick={() => remove()} />
      </BlockTab>
      <PillPopoverContent
        ref={popup}
        aria-label={SETTINGS_NAME}
        side={side}
        collisionAvoidance={
          side === undefined ? DROPDOWN_COLLISIONS : BESIDE_COLLISIONS
        }
        className="w-[min(36rem,var(--available-width))]"
        data-field-settings={fieldId}
        // The attribute list of a field that has no attribute opens at once,
        // and takes the keyboard itself.
        {...(variable === undefined && { initialFocus: false })}
        // The close says where the keyboard goes (`dismiss`).
        finalFocus={false}
      >
        {environment.editing.kind === 'stage' ? (
          <FieldSettings block={field} variable={variable} />
        ) : (
          <TranslationFieldSettings block={field} />
        )}
      </PillPopoverContent>
    </Popover>
  );
}

/** Whether `element` is in the settings, or in an attribute list they opened. */
const settingsElements = (popup: RefObject<HTMLElement | null>) => ({
  contains: (element: Element) =>
    popup.current?.contains(element) === true ||
    element.closest(`[${VARIABLE_PICKER_POPUP_MARKER}]`) !== null,
});

/**
 * Whether what would close the settings (`event`) happened in a dialog that
 * they opened over the page: a question that asks first, or the codebook's
 * own editor of a new attribute, in which Escape, a press and the keyboard
 * are the dialog's own. The dialog is drawn outside the popover, so Base UI
 * does not know that it belongs to it. A dialog that the form itself is in
 * is not one.
 */
const inDialogOver = (
  event: Event,
  popup: HTMLElement | null,
  block: HTMLElement | null,
): boolean => {
  const at = [
    event.target,
    event instanceof FocusEvent ? event.relatedTarget : null,
    popup?.ownerDocument.activeElement ?? null,
  ];
  return at.some((target) => {
    if (!(target instanceof Element)) return false;
    const dialog = target.closest('[role="dialog"], [role="alertdialog"]');
    return (
      dialog !== null &&
      dialog !== popup &&
      !dialog.contains(block) &&
      !dialog.hasAttribute(VARIABLE_PICKER_POPUP_MARKER)
    );
  });
};

/**
 * Whether the last press on the page was in the field's own block: a press
 * that closes the settings there goes on working on the field (writing its
 * question, choosing its input control), so the field is kept.
 */
function usePressedInBlock(element: () => HTMLElement | null) {
  const latestElement = useLatest(element);
  const pressed = useRef(false);
  useEffect(() => {
    const press = ({ target }: PointerEvent) => {
      pressed.current =
        target instanceof Node && latestElement()()?.contains(target) === true;
    };
    document.addEventListener('pointerdown', press, true);
    return () => document.removeEventListener('pointerdown', press, true);
  }, [latestElement]);
  return pressed;
}

/**
 * The keyboard's Undo or Redo, pressed in the settings, closes them as
 * Escape does, and does nothing more: a field that is still empty is taken
 * out, as a press on the toolbar's Undo or Redo takes it out. Undo in the
 * search box first undoes what was typed there. Once nothing is left to undo
 * in it, Chrome sends the key to the text that was edited last, as a
 * `beforeinput` event (`historyUndo` or `historyRedo`), which is read here,
 * while `active`, before it reaches the text. The text never takes that step
 * itself: it refuses Undo and Redo while the keyboard is outside it
 * (`HistoryKeysFromTheText` in fresco-ui's RichTextEditor), so without this
 * the key would do nothing and the settings would stay open.
 */
function useHistoryKeysClose(
  active: boolean,
  element: () => HTMLElement | null,
  close: () => void,
) {
  const latest = useLatest({ element, close });
  useEffect(() => {
    if (!active) return undefined;
    const step = (event: InputEvent) => {
      if (
        event.inputType !== 'historyUndo' &&
        event.inputType !== 'historyRedo'
      ) {
        return;
      }
      const text = latest()
        .element()
        ?.parentElement?.closest('[contenteditable="true"]');
      if (!(event.target instanceof Node) || !text?.contains(event.target)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      latest().close();
    };
    document.addEventListener('beforeinput', step, true);
    return () => document.removeEventListener('beforeinput', step, true);
  }, [active, latest]);
}
