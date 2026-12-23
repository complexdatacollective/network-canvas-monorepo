import { type ReactNode, useEffect, useRef } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import {
  BlockDeleteButton,
  BlockSettingsButton,
  BlockShelf,
  BlockShelfRoot,
  BlockTab,
  type RichTextFieldBlockViewProps,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import type { Variable } from '@codaco/protocol-validation';

import { type TakeOut, takeOutNow } from '../../fields/takeOutOnClose.ts';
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
 * field shows its chrome (the pointer is over it, or it is selected): the
 * attribute's pill, the button that opens the field's settings
 * (`FieldSettingsShelf`), where it has any here (`hasSettings`), and the
 * button that deletes the field. Drawn inside a `FieldSettingsRoot`.
 */
export function FieldTab({
  field: { attributes, remove },
  variable,
  hasSettings,
}: Readonly<{
  field: RichTextFieldBlockViewProps;
  variable: Readonly<Variable> | undefined;
  hasSettings: boolean;
}>) {
  return (
    <BlockTab place="top-edge">
      <FieldAttribute chosen={attributes.variable !== ''} variable={variable} />
      {hasSettings && <BlockSettingsButton name={SETTINGS_NAME} />}
      <BlockDeleteButton name="Delete field" onClick={() => remove()} />
    </BlockTab>
  );
}

/**
 * Keeps whether the settings of a field are open (`BlockShelfRoot`), round
 * everything that the field's view draws. They open from the button in the
 * field's tab, and by themselves as a field is put in, from the Insert menu
 * or with Mod-Shift-F.
 *
 * Changes made in the settings apply at once. As they close, a field that has
 * nothing in it, without an attribute, an input control, a question or a
 * hint, is taken away, unless they were closed from their own button, as its
 * question may be written first. A press anywhere outside such a field closes
 * them too. Closed with Escape, they give the keyboard to the question of a
 * field just put in, or else back to what opened them.
 */
export function FieldSettingsRoot({
  field,
  hasSettings,
  children,
}: Readonly<{
  field: RichTextFieldBlockViewProps;
  hasSettings: boolean;
  children: ReactNode;
}>) {
  const environment = useFormDocumentEnvironment();
  const { attributes, empty, remove, selectKeepingFocus, element } = field;
  const { fieldId, variable, component } = attributes;
  const settings =
    hasSettings && environment.settings?.fieldId === fieldId
      ? environment.settings
      : undefined;
  const open = settings !== undefined;
  const nothingInIt = empty && variable === '' && component === '';
  // Set while a close waits for the press that made it to land, so that it is
  // answered once.
  const closing = useRef(false);
  const latest = useLatest({ settings, nothingInIt });

  const join = useJoinStageStep();
  useFinishStageStep(settings?.justPutIn === true && variable === '');

  const close = (takeOut: TakeOut) => {
    if (closing.current) return;
    closing.current = true;
    takeOut(({ focus }) => {
      closing.current = false;
      const now = latest();
      if (now.settings === undefined) return;
      // Part of putting the field in, for the stage's Undo, not a deletion.
      if (now.nothingInIt) join(() => remove({ focus }));
      environment.closeSettings({
        focusText: focus && (now.nothingInIt || now.settings.justPutIn),
      });
    });
  };

  // Until the field has an attribute, the keyboard's Undo and Redo close the
  // settings (`useHistoryKeysClose`).
  useHistoryKeysClose(open && variable === '', element, () =>
    close(takeOutNow),
  );

  return (
    <BlockShelfRoot
      open={open}
      onOpenChange={(next, { takeOut, reason }) => {
        if (next) {
          // The field is drawn as the one being worked on.
          selectKeepingFocus();
          environment.openSettings(fieldId);
        } else if (reason === 'trigger' || reason === 'picked-up') {
          environment.closeSettings({ focusText: false });
        } else {
          close(takeOut);
        }
      }}
      closesOnOutsidePress={nothingInIt}
    >
      {children}
    </BlockShelfRoot>
  );
}

/**
 * The settings of a field, under the field and inside its ring
 * (`BlockShelf`), as the settings of a picture are: in a stage editor
 * `FieldSettings`, and in the translation table only the choice of the
 * field's attribute (`TranslationFieldSettings`).
 */
export function FieldSettingsShelf({
  field,
  variable,
}: Readonly<{
  field: RichTextFieldBlockViewProps;
  variable: Readonly<Variable> | undefined;
}>) {
  const { editing } = useFormDocumentEnvironment();
  return (
    <BlockShelf
      name={SETTINGS_NAME}
      className="rounded-sm"
      margins={{ top: '0.5rem' }}
    >
      {editing.kind === 'stage' ? (
        <FieldSettings block={field} variable={variable} />
      ) : (
        <TranslationFieldSettings block={field} />
      )}
    </BlockShelf>
  );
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
