import {
  type RefObject,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Popover, PopoverContent } from '@codaco/fresco-ui/Popover';

import { variableTypeForComponent } from '../../codebook/variableValidation.ts';
import { DROPDOWN_COLLISIONS } from '../../fields/popupCollisions.ts';
import {
  type TakeOut,
  takeOutNow,
  takeOutOnClose,
} from '../../fields/takeOutOnClose.ts';
import { useBackToSearch } from '../../fields/useBackToSearch.ts';
import type { CreateOptionOutcome } from '../../fields/VariablePickerField.tsx';
import VariablePickerList, {
  type VariablePickerGroup,
} from '../../fields/VariablePickerList.tsx';
import { useLatest } from '../../state/useLatest.ts';
import { useSubjectVariableScope } from '../canvas/codebookChoices.ts';
import type { FieldCodebookWrites } from './fieldCodebookWrites.ts';
import {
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
  /** The attribute that the field has now, which the list marks, if any. */
  held: string | undefined;
  /** What the popover stands under: the field's pill. */
  anchor: RefObject<HTMLElement | null>;
  /** The block that the picker finishes, once its view has registered it. */
  block: () => FieldBlockHandle | undefined;
  /**
   * The picker is done: an attribute was chosen, or it was dismissed. The
   * keyboard goes back into the text unless `focus` is false: the list was
   * dismissed by moving the keyboard to something else on the page
   * (`takeOutOnClose`), which keeps it.
   */
  onClose: (focus: Readonly<{ focus: boolean }>) => void;
}>;

/** What the popover is called. Read only by a screen reader. */
const POPOVER_NAME = 'Choose an attribute';

/**
 * The attribute list of a field, in a popover at the field's pill: opened
 * from the pill, from the tab's button of a field without an attribute, and
 * as a new field is put in, from the Field button or with Mod-Shift-F. It
 * lists the attributes of the form's subject, with a mark on the one that
 * the field has and those that cannot be chosen among them, and a row that
 * creates an attribute from the name typed in its search box, followed by a
 * step that asks for the type of the new attribute.
 *
 * Choosing an attribute that a field of this form collects in another
 * language's document makes the block that field. Dismissing the list
 * takes away a new block that is still empty, unless it was dismissed by a
 * press in the block itself, to write its question first, say; one with a
 * question, a hint or an input control stays, without an attribute, and its
 * pill opens the list again.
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
  const { held } = props;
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
        taken: variablesPlacedBy(environment.fields, message).filter(
          (placed) => placed !== held,
        ),
        held,
        control,
      }),
    [
      control,
      held,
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
  held,
  anchor,
  block,
  onClose,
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
    if (handle === undefined || variableId === held) {
      onClose({ focus: true });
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
      if (target.replaces !== true) environment.startField(fieldId);
      environment.takeField(handle, fieldId, variableId);
    }
    if (selectsChosenField) handle.select();
    onClose({ focus: true });
    // Writes nothing where the attribute already uses the control (or, with
    // no control chosen first, already has one). A refusal is shown under the
    // block's input control, with the attribute kept and its own control
    // still in use. An attribute created here is already collected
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

  const pressedInBlock = usePressedInBlock(block);
  // Taken back with the keyboard in the text (Escape), or left where the
  // researcher moved it (`takeOutOnClose`): a press on the stage's name, say,
  // keeps what they type next out of the form. A press that has yet to land
  // is waited for, so that it lands where it was made.
  const dismiss = (takeOut: TakeOut) => {
    if (settled.current) return;
    settled.current = true;
    takeOut((focus) => {
      const handle = block();
      if (
        target.replaces !== true &&
        handle?.isEmpty() === true &&
        (focus.focus || !pressedInBlock.current)
      ) {
        handle.remove(focus);
      }
      onClose(focus);
    });
  };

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
    () => searchContainer.current,
    () => dismiss(takeOutNow),
  );

  return (
    <>
      <Popover
        open
        onOpenChange={(next, { reason, event }) => {
          // The dialog that creates an attribute takes the keyboard while it
          // is open, and gives it back.
          if (next || newAttribute.editor !== null) return;
          if (reason === 'outside-press' && pressedOpener(event, block)) {
            return;
          }
          dismiss(takeOutOnClose(reason, event, searchContainer.current));
        }}
      >
        <PopoverContent
          anchor={anchor}
          side="bottom"
          align="start"
          collisionAvoidance={DROPDOWN_COLLISIONS}
          spacing="xs"
          aria-label={POPOVER_NAME}
          className="flex max-h-[min(32rem,var(--available-height))] w-[min(28rem,var(--available-width))] flex-col"
          keepsFocus
          // The close says where the keyboard goes (`onClose`).
          finalFocus={false}
        >
          <span id={nameId} className="sr-only" lang="en">
            {target.replaces === true
              ? 'Attribute of the field'
              : 'Attribute of the new field'}
          </span>
          <div
            ref={searchContainer}
            className="flex min-h-0 flex-col"
            data-field-insert-picker={target.fieldId}
          >
            {creating === undefined ? (
              <VariablePickerList
                aria-labelledby={nameId}
                groups={[group]}
                {...(held !== undefined && { value: held })}
                fillsHeight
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
                    const list = searchContainer.current;
                    // Escape in the list. Focus that left the list is
                    // answered by the popover.
                    if (
                      list === null ||
                      list.contains(list.ownerDocument.activeElement)
                    ) {
                      dismiss(takeOutNow);
                    }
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
        </PopoverContent>
      </Popover>
      {newAttribute.editor}
    </>
  );
}

/**
 * Whether the press `event` is on a button of the block that opens the list
 * (its pill, or its tab's button), which closes the list itself.
 */
const pressedOpener = (
  event: Event,
  block: () => FieldBlockHandle | undefined,
): boolean => {
  const opener =
    event.target instanceof Element
      ? event.target.closest('[data-block-action]')
      : null;
  return opener !== null && block()?.element()?.contains(opener) === true;
};

/**
 * Whether the last press on the page, while the list is open, was in the
 * field's own block: a press that closes the list there goes on working on
 * the field (writing its question, choosing its input control), so the field
 * is kept.
 */
function usePressedInBlock(block: () => FieldBlockHandle | undefined) {
  const latestBlock = useLatest(block);
  const pressed = useRef(false);
  useEffect(() => {
    const press = ({ target }: PointerEvent) => {
      pressed.current =
        target instanceof Node &&
        latestBlock()()?.element()?.contains(target) === true;
    };
    document.addEventListener('pointerdown', press, true);
    return () => document.removeEventListener('pointerdown', press, true);
  }, [latestBlock]);
  return pressed;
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
