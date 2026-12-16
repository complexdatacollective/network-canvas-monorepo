import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';

import { variableTypeForComponent } from '../../codebook/variableValidation.ts';
import { type TakeOut, takeOutNow } from '../../fields/takeOutOnClose.ts';
import { useBackToSearch } from '../../fields/useBackToSearch.ts';
import type { CreateOptionOutcome } from '../../fields/VariablePickerField.tsx';
import VariablePickerList, {
  type VariablePickerGroup,
} from '../../fields/VariablePickerList.tsx';
import { useLatest } from '../../state/useLatest.ts';
import { useSubjectVariableScope } from '../canvas/codebookChoices.ts';
import type { FieldCodebookWrites } from './fieldCodebookWrites.ts';
import {
  FIELD_PICKER_UNAVAILABLE_DISPLAY,
  type FieldBlockHandle,
  type FieldPickerTarget,
  fieldAttributeGroup,
  type FormDocumentStageEnvironment,
  formFieldsGroup,
  roleMapFor,
  useFormDocumentEnvironment,
} from './formDocumentEnvironment.ts';
import { fieldCollecting, variablesPlacedBy } from './formDocumentValue.ts';
import {
  NewAttributeTypeStep,
  useNewFieldAttribute,
} from './NewAttributeTypeStep.tsx';

type FieldInsertPickerProps = Readonly<{
  target: FieldPickerTarget;
  /** The block that the picker finishes, once its view has registered it. */
  block: () => FieldBlockHandle | undefined;
  /**
   * The picker is done: an attribute was chosen, or it was dismissed. The
   * keyboard goes back into the text unless `focus` is false: the list was
   * dismissed by moving the keyboard to something else on the page
   * (`takeOutOnClose`), which keeps it.
   */
  onClose: (
    outcome: 'chosen' | 'dismissed',
    focus: Readonly<{ focus: boolean }>,
  ) => void;
  /**
   * Given the way the list is dismissed while it is drawn, and `null` once
   * it is not, for the field's shelf to call as it closes for any other
   * reason than a choice: Escape, a press outside the field, or the
   * selection leaving the field.
   */
  registerDismissal: (dismiss: ((takeOut: TakeOut) => void) | null) => void;
}>;

/**
 * The attribute list of a field without an attribute, drawn in the field's
 * shelf (`BlockShelf`), under the field: opened from the field's "Choose an
 * attribute" pill or its settings button, and as a new field is put in, from
 * the Field button or with Mod-Shift-F. It never covers the field, so that
 * the field's question can be typed and its input control chosen before its
 * attribute. It lists the attributes of the form's subject, those that
 * cannot be chosen after them (`FIELD_PICKER_UNAVAILABLE_DISPLAY`), and a
 * row that creates an attribute from the name typed in its search box,
 * followed by a step that asks for the type of the new attribute.
 *
 * Choosing an attribute that a field of this form collects in another
 * language's document makes the new block that field. Dismissing the list
 * takes away a block that is still empty; one with a question, a hint or an
 * input control stays, without an attribute, and its pill opens the list
 * again.
 *
 * Where an input control was chosen for the field before its attribute, only
 * attributes of the type that the control collects can be chosen, a new
 * attribute is created with that type and control without asking for its
 * type, and the control is applied to an existing attribute that is chosen.
 */
export function FieldInsertPicker(props: FieldInsertPickerProps) {
  const { editing } = useFormDocumentEnvironment();
  return editing.kind === 'stage' ? (
    <StagePickerList {...props} stage={editing} />
  ) : (
    <TranslationPickerList {...props} />
  );
}

/**
 * The list in a stage editor: the subject's attributes, and a create row
 * that names new attributes against the stage's codebook.
 */
function StagePickerList({
  stage,
  ...props
}: FieldInsertPickerProps & Readonly<{ stage: FormDocumentStageEnvironment }>) {
  const intl = useAppIntl();
  const environment = useFormDocumentEnvironment();
  const nameScope = useSubjectVariableScope(stage.subject);
  const message = environment.content[environment.locale];
  const roleMap = useMemo(
    () => roleMapFor(stage.protocolContext, stage.rules.answeredFor),
    [stage.protocolContext, stage.rules.answeredFor],
  );
  // The input control chosen for the field before its attribute: it does not
  // change while the list is open.
  const control = props.block()?.control() ?? '';
  const group = useMemo(
    () =>
      fieldAttributeGroup({
        intl,
        subject: stage.subject,
        codebook: stage.protocolContext.codebook,
        variables: environment.variables,
        roleMap,
        rules: stage.rules,
        taken: variablesPlacedBy(environment.fields, message),
        held: undefined,
        control,
      }),
    [
      control,
      environment.fields,
      environment.variables,
      intl,
      message,
      roleMap,
      stage.protocolContext.codebook,
      stage.rules,
      stage.subject,
    ],
  );
  return (
    <PickerList
      {...props}
      group={group}
      creation={{ nameScope, createAttribute: stage.writes.createAttribute }}
      controlWrites={stage.writes}
      selectsChosenField={false}
    />
  );
}

/**
 * The list in the translation table: the form's own fields. New attributes
 * are made in the stage editor, and a chosen field is selected, since its
 * question is not typed in its block.
 */
function TranslationPickerList(props: FieldInsertPickerProps) {
  const intl = useAppIntl();
  const environment = useFormDocumentEnvironment();
  const message = environment.content[environment.locale];
  const group = useMemo(
    () =>
      formFieldsGroup({
        intl,
        variables: environment.variables,
        fields: environment.fields,
        placed: variablesPlacedBy(environment.fields, message),
      }),
    [environment.fields, environment.variables, intl, message],
  );
  return (
    <PickerList
      {...props}
      group={group}
      creation={undefined}
      controlWrites={undefined}
      selectsChosenField
    />
  );
}

function PickerList({
  target,
  block,
  onClose,
  registerDismissal,
  group,
  creation,
  controlWrites,
  selectsChosenField,
}: FieldInsertPickerProps &
  Readonly<{
    group: VariablePickerGroup;
    /**
     * Applies the input control chosen for the field before its attribute
     * to the attribute that is chosen, or else gives an attribute stored
     * with no control the first its type offers; absent where controls are
     * not written (the translation table).
     */
    controlWrites:
      | Pick<FieldCodebookWrites, 'setControl' | 'setDefaultControl'>
      | undefined;
    /** How the list's create row names and makes a new attribute. */
    creation:
      | Readonly<{
          nameScope: ReturnType<typeof useSubjectVariableScope>;
          createAttribute: FieldCodebookWrites['createAttribute'];
        }>
      | undefined;
    /** Whether the chosen field is selected, rather than its question. */
    selectsChosenField: boolean;
  }>) {
  const environment = useFormDocumentEnvironment();
  const nameId = useId();
  const [creating, setCreating] = useState<string | undefined>(undefined);
  // Set as a create starts, before the list asks to close.
  const stepping = useRef(false);

  // Whether the picker has finished: a choice, a create or a dismissal. The
  // list asks to close after a choice as well as on Escape, in either order.
  const settled = useRef(false);

  // Created for the type that the control collects, without asking for it.
  const control = block()?.control() ?? '';
  const controlType =
    control === '' ? undefined : variableTypeForComponent(control);

  /**
   * `created` for an attribute created here, which is already collected
   * with the chosen control.
   */
  const choose = (variableId: string, created = false) => {
    settled.current = true;
    const handle = block();
    if (handle === undefined) {
      onClose('dismissed', { focus: true });
      return;
    }
    const existing = fieldCollecting(environment.fields, variableId);
    const fieldId =
      existing === undefined || existing.id === target.fieldId
        ? target.fieldId
        : existing.id;
    if (fieldId === target.fieldId) {
      // The control chosen before the attribute is the attribute's from now
      // on, and no longer the field's.
      handle.update({ variable: variableId, component: '' });
    } else {
      // The new block is that field from now on, still being put in.
      if (target.repair !== true) environment.startField(fieldId);
      environment.takeField(handle, fieldId, variableId);
    }
    if (selectsChosenField) handle.select();
    onClose('chosen', { focus: true });
    // Writes nothing where the attribute already uses the control (or, with
    // no control chosen first, already has one). A refusal is shown in the
    // block's input control popup, with the attribute kept and its own
    // control still in use. An attribute created here is already collected
    // with the chosen control, or with its type's first.
    if (!created && controlWrites !== undefined) {
      void (async () => {
        const outcome =
          control === ''
            ? await controlWrites.setDefaultControl(variableId)
            : await controlWrites.setControl(variableId, control);
        if (outcome.status === 'refused') {
          environment.showControlRefusal(fieldId, outcome.message);
        }
      })();
    }
  };

  // Taken back with the keyboard in the text (Escape), or left where the
  // researcher moved it (`takeOutOnClose`): a press on the stage's name, say,
  // keeps what they type next out of the form. A press that has yet to land
  // is waited for, so that it lands where it was made.
  const dismiss = (takeOut: TakeOut) => {
    if (settled.current) return;
    settled.current = true;
    takeOut((focus) => {
      const handle = block();
      if (target.repair !== true && handle?.isEmpty() === true) {
        handle.remove(focus);
      }
      onClose('dismissed', focus);
    });
  };

  useLayoutEffect(() => {
    registerDismissal(dismiss);
    return () => registerDismissal(null);
  });

  const newAttribute = useNewFieldAttribute(creation?.createAttribute, (id) =>
    choose(id, true),
  );

  const startCreate = async (name: string): Promise<CreateOptionOutcome> => {
    stepping.current = true;
    if (controlType === undefined) {
      setCreating(name);
      return { status: 'created' };
    }
    // Every input control collects exactly one type, so there is no type to
    // ask for.
    const outcome = await newAttribute.createAs(name, controlType, control);
    if (outcome.status === 'refused') stepping.current = false;
    return outcome;
  };

  // The keyboard goes back to the search box as the type step closes (the
  // step itself takes it as it opens).
  const { container: searchContainer, back: backToSearch } = useBackToSearch(
    creating !== undefined,
  );
  // The keyboard's Undo and Redo close the list (`useHistoryKeysClose`).
  useHistoryKeysClose(
    newAttribute.editor === null,
    () => searchContainer.current?.closest('[data-block-shelf]') ?? null,
    () => dismiss(takeOutNow),
  );

  return (
    <>
      <span id={nameId} className="sr-only" lang="en">
        {target.repair === true
          ? 'Attribute of the field'
          : 'Attribute of the new field'}
      </span>
      <div
        ref={searchContainer}
        className="mb-3"
        data-field-insert-picker={target.fieldId}
      >
        {creating === undefined ? (
          <VariablePickerList
            aria-labelledby={nameId}
            groups={[group]}
            unavailableDisplay={FIELD_PICKER_UNAVAILABLE_DISPLAY}
            onSelect={(variableId) => choose(variableId)}
            {...(creation !== undefined && {
              onCreateOption: startCreate,
              ...(creation.nameScope !== undefined && {
                nameScope: creation.nameScope,
              }),
            })}
            onOpenChange={(next) => {
              if (next) return;
              // Asked after a choice or a create too: only a close that
              // nothing else answers is a dismissal.
              queueMicrotask(() => {
                if (stepping.current) {
                  stepping.current = false;
                  return;
                }
                const shelf =
                  searchContainer.current?.closest('[data-block-shelf]') ??
                  null;
                const active = shelf?.ownerDocument.activeElement ?? null;
                // Escape in the list.
                if (active === null || shelf?.contains(active) === true) {
                  dismiss(takeOutNow);
                }
                // Focus that left the list for anything else (the field's
                // question, to type it, say) leaves the shelf open: it
                // closes as the selection leaves the field.
              });
            }}
          />
        ) : (
          <NewAttributeTypeStep
            name={creating}
            refusal={newAttribute.refusal}
            onBack={() => {
              backToSearch();
              setCreating(undefined);
              newAttribute.clearRefusal();
            }}
            onChoose={(type) => void newAttribute.createAs(creating, type)}
          />
        )}
      </div>
      {newAttribute.editor}
    </>
  );
}

/**
 * The keyboard's Undo or Redo, pressed in the list, closes the list as
 * Escape does, and does nothing more: a field that is still empty is taken
 * out, as a press on the toolbar's Undo or Redo takes it out. Undo in the
 * search box first undoes what was typed there. Once nothing is left to undo
 * in the list, Chrome sends the key to the text that was edited last,
 * as a `beforeinput` event (`historyUndo` or `historyRedo`), which is
 * read here, while `active`, before it reaches the text. The text never
 * takes that step itself: it refuses Undo and Redo while the keyboard is
 * outside it (`HistoryKeysFromTheText` in fresco-ui's RichTextEditor), so
 * without this the key would do nothing and the list would stay open.
 */
function useHistoryKeysClose(
  active: boolean,
  /** The field's shelf, which the list is drawn in. */
  listOf: () => Element | null,
  close: () => void,
) {
  const latestListOf = useLatest(listOf);
  const latestClose = useLatest(close);
  useEffect(() => {
    if (!active) return undefined;
    const step = (event: InputEvent) => {
      if (
        event.inputType !== 'historyUndo' &&
        event.inputType !== 'historyRedo'
      ) {
        return;
      }
      const { target } = event;
      if (target instanceof Node && latestListOf()()?.contains(target)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      latestClose()();
    };
    document.addEventListener('beforeinput', step, true);
    return () => document.removeEventListener('beforeinput', step, true);
  }, [active, latestClose, latestListOf]);
}
