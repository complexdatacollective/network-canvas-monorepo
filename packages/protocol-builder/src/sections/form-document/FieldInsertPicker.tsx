import {
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Popover, PopoverContent } from '@codaco/fresco-ui/Popover';
import { prefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';

import { variableTypeForComponent } from '../../codebook/variableValidation.ts';
import {
  boundaryOf,
  COVERED_PROBE_PROPS,
  popupOwnSize,
  roomOverThePage,
  scrollerOf,
} from '../../fields/assetBlocks/settingsPlacement.ts';
import {
  DROPDOWN_COLLISIONS,
  KEPT_ON_ITS_SIDE,
} from '../../fields/popupCollisions.ts';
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
}>;

/**
 * The attribute list of a field without an attribute, which opens from the
 * field's "Choose an attribute" pill: under the field, from the pill's start,
 * or above the field where there is more room there (`useListPlacement`), as
 * a new field is put in, from the Field button or with Mod-Shift-F, or from
 * the pill itself. It
 * never covers the field, so that the field's question can be typed and its
 * input control chosen before its attribute, as a press in the field closes
 * the list and keeps the field. It lists the attributes of the form's
 * subject, those that cannot be chosen after them
 * (`FIELD_PICKER_UNAVAILABLE_DISPLAY`), and a row that creates an attribute
 * from the name typed in its search box, followed by a step that asks for
 * the type of the new attribute.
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

  // A press in the new block itself (on its question, to type it, or on its
  // input control, to choose that first) closes the list and leaves the
  // block, still without an attribute, with the caret where the press put
  // it: its pill opens the list again. The keyboard goes back into the text
  // unless `focus` is false: the press is still moving it there.
  const leaveForBlock = (focus: boolean) => {
    if (settled.current) return;
    settled.current = true;
    onClose('dismissed', { focus });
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

  // While the codebook's own editor creates the attribute, the list is
  // closed: the editor is a dialog over it.
  const open = newAttribute.editor === null;
  const pressed = usePressedElement(open);

  // What the list stands against: the field's box, from the start of its
  // pill to the pill's end, so that the list opens under the field (or above
  // it), lined up with the pill, and never over the field's question, hint
  // and input control.
  const latestBlock = useLatest(block);
  const placedAgainst = useMemo(
    () => ({
      contextElement: target.anchor,
      getBoundingClientRect: () => {
        const pill = target.anchor.getBoundingClientRect();
        const box = latestBlock()()?.element()?.getBoundingClientRect();
        return box === undefined
          ? pill
          : new DOMRect(pill.left, box.top, pill.width, box.height);
      },
    }),
    [latestBlock, target.anchor],
  );

  // The keyboard goes back to the search box as the type step closes (the
  // step itself takes it as it opens).
  const { container: searchContainer, back: backToSearch } = useBackToSearch(
    creating !== undefined,
  );
  // The keyboard's Undo and Redo close the list (`useHistoryKeysClose`).
  useHistoryKeysClose(
    open,
    () => searchContainer.current?.closest('[role="dialog"]') ?? null,
    () => dismiss(takeOutNow),
  );

  // Where the host's bars over the page are read (`COVERED_PROBE_PROPS`).
  const probeRef = useRef<HTMLSpanElement>(null);
  const placement = useListPlacement(
    target,
    latestBlock,
    environment.editing.kind === 'stage',
    probeRef,
    () => searchContainer.current?.closest('[role="dialog"]') ?? null,
  );

  return (
    <>
      <span ref={probeRef} {...COVERED_PROBE_PROPS} />
      <Popover
        open={open}
        onOpenChange={(next, details) => {
          if (next) return;
          // Where the press, or the focus, went: a press on the field, or
          // focus that moves into it (its pill takes focus as it is
          // pressed), leaves the list for the field. Focus that a press
          // moves goes to the nearest element that can take it, which for
          // the field's question or box is the text as a whole: there, the
          // element pressed is where it went, and the press itself takes
          // the keyboard into the text, where it puts the caret.
          const { event } = details;
          const field = block()?.element() ?? null;
          const focusedTo =
            details.reason === 'focus-out' && event instanceof FocusEvent
              ? event.relatedTarget
              : null;
          const pressedTo = pressed();
          const toTheText =
            focusedTo instanceof Node &&
            field !== null &&
            focusedTo.contains(field);
          const to =
            details.reason === 'outside-press'
              ? event.target
              : toTheText && pressedTo !== null && focusedTo.contains(pressedTo)
                ? pressedTo
                : focusedTo;
          if (to instanceof Node && field?.contains(to) === true) {
            leaveForBlock(!toTheText);
            return;
          }
          dismiss(
            takeOutOnClose(
              details.reason,
              event,
              searchContainer.current?.closest('[role="dialog"]') ?? null,
            ),
          );
        }}
      >
        <PopoverContent
          anchor={placedAgainst}
          side="bottom"
          sideOffset={LIST_OFFSET}
          align="start"
          collisionAvoidance={placement.collisionAvoidance}
          {...(placement.room !== undefined && {
            collisionBoundary: placement.room,
            collisionPadding: 0,
          })}
          aria-labelledby={nameId}
          keepsFocus
          // The search box takes focus without scrolling the page: a new
          // field is being scrolled to the middle of the page as the list
          // opens under it, and a focus that scrolled would cut that short.
          initialFocus={() => {
            searchContainer.current
              ?.querySelector<HTMLElement>('input')
              ?.focus({ preventScroll: true });
            return false;
          }}
          finalFocus={false}
          spacing="xs"
          className="flex max-h-(--available-height) w-[28rem] max-w-full flex-col"
          data-field-insert-picker={target.fieldId}
        >
          <span id={nameId} className="sr-only" lang="en">
            {target.repair === true
              ? 'Attribute of the field'
              : 'Attribute of the new field'}
          </span>
          <div ref={searchContainer} className="contents">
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
                    dismiss(takeOutNow);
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
 * The element that the last press went down on while `active`, until a key
 * is pressed: what a focus-out during the press cannot tell, as focus goes
 * only to the nearest element that can take it.
 */
function usePressedElement(active: boolean): () => Node | null {
  const pressed = useRef<Node | null>(null);
  useEffect(() => {
    if (!active) return undefined;
    const press = (event: PointerEvent) => {
      pressed.current = event.target instanceof Node ? event.target : null;
    };
    const key = () => {
      pressed.current = null;
    };
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('keydown', key, true);
    return () => {
      pressed.current = null;
      document.removeEventListener('pointerdown', press, true);
      document.removeEventListener('keydown', key, true);
    };
  }, [active]);
  return () => pressed.current;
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
  /** The list's popup, while it is drawn. */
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

/** How far from the middle of the page a field shown there may be drawn. */
const MIDDLE_TOLERANCE = 4;

/** How far under (or above) the field the list stands. */
const LIST_OFFSET = 10;

type ListPlacement = Readonly<{
  collisionAvoidance: typeof KEPT_ON_ITS_SIDE | typeof DROPDOWN_COLLISIONS;
  /** The part of the window the list stands in, where it is over the page. */
  room: ReturnType<typeof boundaryOf> | undefined;
}>;

/**
 * Where the attribute list of a field stands.
 *
 * In a stage editor the list stands in what the page's scroller shows,
 * clear of the host's bars over it (`roomOverThePage`), as a block's
 * settings do: never over what the host draws outside the page, such as a
 * banner above it.
 *
 * The list of a field just put in stays under the field while the page is
 * scrolled to show the field in the middle, and it stays there once the
 * field is shown in the middle. Where the list does not fit under the field
 * there, the page then scrolls on until it does, as far as the top of the
 * field stays in sight: the field moves up, and the list shows all of its
 * rows, or as many as the page has room for. Only the scroll
 * of the page itself counts: a scroll that ends in something else on the
 * page (a toolbar that scrolls as a button is added to it) is not that
 * scroll. Where the page cannot scroll far enough to show the field in its
 * middle (near the end of the form), the list opens above the field once the
 * scroll has ended, if there is more room there. A list opened from the
 * pill of a field that is not scrolled anywhere opens on whichever side has
 * more room. Where the browser does not report the end of a scroll, the list
 * stays under the field.
 */
function useListPlacement(
  target: FieldPickerTarget,
  latestBlock: () => () => FieldBlockHandle | undefined,
  overThePage: boolean,
  /** Where the host's bars are read (`COVERED_PROBE_PROPS`). */
  probeRef: RefObject<HTMLSpanElement | null>,
  /** The list's popup, while it is drawn. */
  listOf: () => Element | null,
): ListPlacement {
  const [room, setRoom] = useState<ListPlacement['room']>(undefined);
  useLayoutEffect(() => {
    if (!overThePage) return undefined;
    const scroller = scrollerOf(target.anchor);
    const measure = () => {
      const next = boundaryOf(roomOverThePage(scroller, probeRef.current));
      setRoom((current) =>
        current !== undefined &&
        current.x === next.x &&
        current.y === next.y &&
        current.width === next.width &&
        current.height === next.height
          ? current
          : next,
      );
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [overThePage, probeRef, target.anchor]);

  const [heldUnderTheField, setHeldUnderTheField] = useState(
    target.revealing === true,
  );
  // Until the scroll that shows the field has ended.
  const [revealing, setRevealing] = useState(target.revealing === true);
  const latestListOf = useLatest(listOf);
  useEffect(() => {
    if (!revealing) return undefined;
    const { anchor } = target;
    const scroller = scrollerOf(anchor);
    // What scrolls the page: its scroller, or the document where the
    // window itself scrolls.
    const page: EventTarget = scroller ?? anchor.ownerDocument;
    const openedAt = anchor.getBoundingClientRect().top;
    const ended = (event: Event) => {
      if (event.target !== page) return;
      // A scroll that ends without moving the pill (one that was already
      // ending as the list opened) is not the one that shows the field.
      if (Math.abs(anchor.getBoundingClientRect().top - openedAt) < 1) return;
      const field =
        latestBlock()()?.element()?.getBoundingClientRect() ??
        anchor.getBoundingClientRect();
      const shown = scroller?.getBoundingClientRect() ?? {
        top: 0,
        bottom: window.innerHeight,
      };
      const middle = (shown.top + shown.bottom) / 2;
      const fieldMiddle = (field.top + field.bottom) / 2;
      setRevealing(false);
      if (Math.abs(fieldMiddle - middle) > MIDDLE_TOLERANCE) {
        setHeldUnderTheField(false);
        return;
      }
      // Shown in the middle: the page scrolls on as far as the list needs
      // to fit under the field, and as the field's top allows.
      const list = latestListOf()();
      if (!(list instanceof HTMLElement)) return;
      const { tall } = popupOwnSize(list);
      const roomNow = roomOverThePage(scroller, probeRef.current);
      const by = Math.min(
        field.bottom + LIST_OFFSET + tall - roomNow.bottom,
        field.top - roomNow.top,
      );
      if (by < 1) return;
      const scrolls = scroller ?? anchor.ownerDocument.scrollingElement;
      scrolls?.scrollBy({
        top: by,
        behavior: prefersReducedMotion(anchor) ? 'auto' : 'smooth',
      });
    };
    // A scroll of the document reaches the window; one of an element ends
    // on the element alone.
    const listener = scroller ?? window;
    listener.addEventListener('scrollend', ended);
    return () => listener.removeEventListener('scrollend', ended);
  }, [latestBlock, latestListOf, probeRef, revealing, target]);

  return {
    collisionAvoidance: heldUnderTheField
      ? KEPT_ON_ITS_SIDE
      : DROPDOWN_COLLISIONS,
    room,
  };
}
