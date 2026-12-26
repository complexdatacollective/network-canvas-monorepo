import {
  Component,
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { createMessageError, defineMessage } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog, { type DialogProps } from '@codaco/fresco-ui/dialogs/Dialog';
import { FormWithoutProvider } from '@codaco/fresco-ui/form/Form';
import FormErrors from '@codaco/fresco-ui/form/FormErrors';
import { useFormMeta } from '@codaco/fresco-ui/form/hooks/useFormState';
import FormStoreProvider, {
  FormStoreContext,
  selectIsFormDirty,
} from '@codaco/fresco-ui/form/store/formStoreProvider';
import type {
  FieldValue,
  FormSubmissionResult,
  FormSubmitHandler,
} from '@codaco/fresco-ui/form/store/types';
import SubmitButton from '@codaco/fresco-ui/form/SubmitButton';
import { ResizableFlexPanel } from '@codaco/fresco-ui/ResizableFlexPanel';

import { useDiscardDraftGuard } from './discardDraftGuard.ts';
import {
  documentFromSubmission,
  dormantFieldsOf,
  mountedPathsOf,
} from './documentFromSubmission.ts';
import { useStagedCodebookCheckpoint } from './useStagedCodebookCheckpoint.ts';

/**
 * What a form-level check — or a save the host could not take — reports.
 * `formErrors` describe the submission as a whole and are rendered by Fresco's
 * `FormErrors` above the fields; `fieldErrors` attach to a named field, for a
 * problem a single field cannot see on its own — a value that has to be unique
 * among its siblings, say.
 */
export type DialogFormErrors = Readonly<{
  formErrors?: readonly string[];
  fieldErrors?: Readonly<Record<string, string | readonly string[]>>;
}>;

/**
 * A check over the whole draft, run after every field has validated itself and
 * before `onSubmit`. Returning nothing — or an empty result — means the draft
 * may be submitted.
 */
export type DialogFormValidate = (
  values: Record<string, FieldValue>,
) => DialogFormErrors | undefined;

export type DialogFormProps = Readonly<{
  /** Whether the dialog is on screen. */
  open: boolean;
  /**
   * Closes the dialog. Called once a submit has succeeded, and on a dismissal
   * the researcher has nothing to lose by — or has confirmed.
   */
  onClose: () => void;
  /**
   * Receives this dialog's own DISMISSAL route — the one Cancel, Escape, the
   * close button and a click outside all take, which asks before a draft the
   * researcher would lose is discarded and refuses outright while a save is
   * running.
   *
   * For an owner that has to close the dialog for a reason of its own: the row
   * it is editing left the document, the session around it ended. Setting
   * `open` to false from outside would take the editor down over unsaved work
   * without a word, which is the one thing this dialog exists to prevent — so
   * the outside route is the same route as the inside one. The dialog answers
   * with `null` as it unmounts.
   */
  requestCloseRef?: RefObject<(() => void) | null>;
  title: string;
  /** Supporting prose under the title, for a dialog whose title cannot carry it. */
  description?: ReactNode;
  /**
   * A stable, human-readable name for the `<form>` element — `'rule-editor'`,
   * `'prompt-editor'`. It is only the stem of the element's DOM id, so the
   * same name may be reused by every dialog of a kind.
   */
  formId: string;
  /**
   * The record this dialog is editing.
   *
   * Every field inside starts out holding whatever it has at the field's own
   * path, so the dialog says once what each control would otherwise be handed
   * one at a time; a field that states its own `initialValue` still decides
   * for itself. An absent value is `undefined`; there is no `null`.
   *
   * It is also what a submit is composed over — see `onSubmit`.
   */
  document?: Readonly<Record<string, unknown>>;
  validate?: DialogFormValidate;
  /**
   * Receives the draft once every field and `validate` have passed. The dialog
   * closes when this resolves with nothing to report — `undefined`, or a
   * result carrying no errors at all.
   *
   * A save the host cannot take reports it the way `validate` does, and it is
   * rendered identically: `formErrors` about the submission as a whole appear
   * above the fields, and a `fieldErrors` entry attaches to the control it
   * names and focuses it for correction. Either keeps the dialog open with the
   * draft intact, so the researcher can fix it and submit again. This is the
   * route for a refusal the host expects — a name already used by a sibling
   * only it can see, a row that left the array while the editor was open.
   *
   * Throwing also keeps it open, and reports the failure above the fields: so
   * write the thrown message for the researcher who has to act on it — 'That
   * name is already used by another rule.', not a stack trace. A failure
   * carrying no message of its own falls back to Fresco's generic, translated
   * wording; nothing is ever swallowed.
   */
  onSubmit: (
    values: Record<string, FieldValue>,
    /**
     * `document` as this submit leaves it: every field the dialog still has
     * mounted written at its own path, and every field it is holding out of
     * sight either put back where it belongs or, where the researcher emptied
     * it, removed.
     *
     * The same answer the stage form's own submit produces, through the same
     * function — so a capability switched off inside a row dialog removes its
     * key rather than leaving the value the row opened on standing. A dialog
     * whose draft is not a record — the rule editor, which assembles a rule
     * out of named fields — reads `values` and ignores this.
     */
    document: Record<string, unknown>,
  ) => void | DialogFormErrors | Promise<void | DialogFormErrors>;
  /**
   * Why this dialog cannot be submitted at the moment, encoded or as plain
   * text. The dialog stays open with its draft, shows the reason above the
   * fields and refuses the submission until this is `undefined` again.
   */
  unavailable?: string;
  /** Footer submit label — 'Save', 'Add rule'. */
  submitLabel: string;
  /**
   * Footer dismiss label, for a dialog whose dismissal is not simply Cancel.
   *
   * Left out it is the shared, translated `common.cancel` rather than an
   * English literal: every one of this package's row editors mounts this
   * dialog and none of them names its own, so a default written as a word here
   * is the one string that stays English inside an otherwise translated
   * dialog.
   */
  cancelLabel?: string;
  /** Semantic width preset, forwarded to `Dialog`. */
  size?: DialogProps['size'];
  /**
   * Names the element this dialog is the same thing as, so it morphs out of it
   * rather than appearing over it — the array row whose Edit button opened it,
   * say. The row renders the matching id; both are forwarded to Motion, which
   * pairs them.
   */
  layoutId?: DialogProps['layoutId'];
  /**
   * Inline styles for the dialog surface. What it is for here is the geometry
   * a morph interpolates — the row's own border radius, so the two edges agree
   * while they travel.
   */
  style?: DialogProps['style'];
  /**
   * Where focus RETURNS when the dialog closes. Prefer a function: it is
   * resolved after the exit animation, by which time a control that unmounted
   * while the dialog was open has been remounted as a different element.
   */
  finalFocus?: DialogProps['finalFocus'];
  /**
   * Supporting content shown BESIDE the fields — a live preview of the thing
   * being edited, most often. It is rendered outside the `<form>` element, so
   * a preview that is itself interactive can own its own form semantics
   * instead of nesting one form inside another, and the dialog widens to the
   * workspace preset unless `size` says otherwise.
   */
  aside?: ReactNode;
  children: ReactNode;
}>;

const NO_DOCUMENT: Readonly<Record<string, unknown>> = Object.freeze({});

/**
 * The DOM id of the `<form>` this dialog actually rendered.
 *
 * The caller's `formId` is only the STEM: a dialog stays mounted while it
 * animates closed, so a second dialog of the same kind opened in that window
 * would render a second `<form>` under the same name, and a `form=` attribute
 * resolves by id to the FIRST match in document order — the old, closing one.
 * The rendered id therefore carries a per-mount suffix, and anything that
 * needs to associate a control with this form has to ask for the id rather
 * than assume the stem.
 */
const DialogFormIdContext = createContext<string | null>(null);

/** The DOM id of the enclosing `DialogForm`'s `<form>`, if there is one. */
export function useDialogFormId(): string | null {
  return useContext(DialogFormIdContext);
}

/**
 * Registers a reason this dialog cannot be submitted, and answers with the
 * release. Absent outside a `DialogForm`.
 */
const DialogFormSubmissionBlockContext = createContext<
  ((reason: string) => () => void) | undefined
>(undefined);

/**
 * States that the dialog around this component may not be submitted, and why,
 * for as long as this component is mounted.
 *
 * For a part of a dialog that has failed in a way no field can express — a
 * caller's editor that threw while rendering, so the controls the researcher
 * would have filled in are not there at all. Fields report themselves; this is
 * for their ABSENCE, which nothing left on screen can validate. The dialog
 * puts the reason above the fields, where it reports every other form-level
 * problem, announces it on the submit control and refuses the submission —
 * until this unmounts, which for a boundary means the editor rendering again.
 *
 * Answers whether a dialog took it. A caller mounted outside one — which
 * nothing in this package does — has to report the problem itself, because
 * nothing else will.
 */
function useDialogFormSubmissionBlock(reason: string): boolean {
  const block = useContext(DialogFormSubmissionBlockContext);
  useEffect(() => block?.(reason), [block, reason]);
  return block !== undefined;
}

const NO_SUBMISSION_BLOCKS: ReadonlyMap<number, string> = new Map();

/** Distinguishes concurrently mounted forms — see `domFormId` below. */
let nextDialogFormInstance = 0;

const normalizeFieldErrors = (
  fieldErrors: DialogFormErrors['fieldErrors'],
): Record<string, string[]> =>
  Object.fromEntries(
    Object.entries(fieldErrors ?? {}).map(([field, messages]) => [
      field,
      typeof messages === 'string' ? [messages] : [...messages],
    ]),
  );

/**
 * What a failed save has to say for itself, or `undefined` when it says
 * nothing worth reading.
 *
 * A host throws to report that it could not take the draft — a name already
 * used by a sibling only it can see, a write that was refused — and the
 * researcher is the person who has to act on that, so the reason is put above
 * the fields rather than swallowed. A failure with no message of its own is
 * left to Fresco, whose form hook already renders one translated sentence for
 * exactly this case; duplicating that string here would be a second copy to
 * translate and to keep in step.
 */
const failureMessage = (failure: unknown): string | undefined => {
  if (!(failure instanceof Error)) return undefined;
  const message = failure.message.trim();
  return message === '' ? undefined : message;
};

/**
 * Whether a result has anything to say. `void` is in the parameter type
 * because a submit handler that saves and returns nothing is the ordinary
 * case: saying nothing and saying `{}` are the same answer, and both mean the
 * dialog may close.
 */
const hasErrors = (
  errors: void | DialogFormErrors,
): errors is DialogFormErrors =>
  errors !== undefined &&
  ((errors.formErrors?.length ?? 0) > 0 ||
    Object.keys(errors.fieldErrors ?? {}).length > 0);

/**
 * Reported the way a field's own validation is, so the errors land on Fresco's
 * invalid-submit path: the form-level ones render above the fields, and the
 * first control named by `fieldErrors` is focused for correction.
 */
const refusal = (errors: DialogFormErrors): FormSubmissionResult => ({
  success: false,
  formErrors: [...(errors.formErrors ?? [])],
  fieldErrors: normalizeFieldErrors(errors.fieldErrors),
});

function DialogFormBody({
  open,
  onClose,
  requestCloseRef,
  title,
  description,
  formId,
  document = NO_DOCUMENT,
  validate,
  onSubmit,
  unavailable,
  submitLabel,
  cancelLabel,
  size,
  layoutId,
  style,
  finalFocus,
  aside,
  children,
}: DialogFormProps) {
  const intl = useAppIntl();
  const storeApi = useContext(FormStoreContext);
  const keepCodebookChanges = useStagedCodebookCheckpoint(open);
  const { isSubmitting } = useFormMeta();

  /**
   * The footer's submit control is not a descendant of the `<form>` — it sits
   * in the dialog footer — so it associates with it through the native `form=`
   * attribute, which resolves by DOM id and takes the FIRST element with that
   * id in document order. A dialog stays mounted while it animates closed, so
   * a second dialog of the same kind opened during that window would render a
   * second `<form>` under the caller's name, and the new dialog's submit would
   * resolve to the old, closing one. The caller's name stays the stem so the
   * ids remain legible; the suffix is a per-mount counter rather than `useId`,
   * which answers by tree position and would hand a reopened dialog the same
   * id again.
   */
  const [domFormId] = useState(() => {
    nextDialogFormInstance += 1;
    return `${formId}-${nextDialogFormInstance}`;
  });

  /**
   * Why this dialog may not be submitted, keyed so that two blocks holding the
   * same sentence are still two blocks: see
   * {@link useDialogFormSubmissionBlock}.
   */
  const [submissionBlocks, setSubmissionBlocks] =
    useState(NO_SUBMISSION_BLOCKS);
  const nextBlockKey = useRef(0);
  const block = useCallback((reason: string) => {
    const key = (nextBlockKey.current += 1);
    setSubmissionBlocks((held) => new Map(held).set(key, reason));
    return () => {
      setSubmissionBlocks((held) => {
        const remaining = new Map(held);
        remaining.delete(key);
        return remaining;
      });
    };
  }, []);
  const blockedReasons = [
    ...(unavailable === undefined ? [] : [unavailable]),
    ...submissionBlocks.values(),
  ];
  const blocked = blockedReasons.length > 0;
  const blockedReasonsId = `${domFormId}-unsubmittable`;

  /**
   * A live comparison against the values the fields registered with, never the
   * store's own sticky `isDirty` flag — that never returns to false once
   * anything has been typed, and would ask about a draft the researcher had
   * already put back by hand.
   */
  const isDirty = useCallback(
    () => (storeApi ? selectIsFormDirty(storeApi.getState()) : false),
    [storeApi],
  );

  // Cancel, the close button, Escape and a click outside all arrive here, and
  // a submit still in flight refuses all four: the dialog is about to show
  // what the host made of it.
  const requestClose = useDiscardDraftGuard({
    hasDraft: isDirty,
    onClose,
    open,
    blocked: isSubmitting,
  });

  // Hands the owner's ref the current close route, and `null` as the dialog
  // unmounts.
  useImperativeHandle(requestCloseRef, () => requestClose, [requestClose]);

  /**
   * Fresco runs every field's own validation before this is reached, so the
   * form-level check only ever sees a draft whose individual fields are
   * already good. Reporting through the submission result — rather than
   * throwing — is what puts the errors on the same path as a field-level
   * failure, so the first offending control is focused for correction. A save
   * the host refuses takes the same route, in the same shape, for the same
   * reason: only a submission that SUCCEEDS reaches `onClose`.
   */
  const handleSubmit: FormSubmitHandler = async (values) => {
    // `aria-disabled` announces that this dialog cannot be submitted; it does
    // not prevent it, and a form submits on Enter from any field it still
    // has. The refusal is here, before `validate` — which is asked about the
    // fields that ARE registered, and would pass a draft whose editor never
    // rendered any. Nothing is added above the fields: the reason is already
    // standing there.
    if (blocked) return refusal({});
    const invalid = validate?.(values);
    if (hasErrors(invalid)) return refusal(invalid);

    // Composed here rather than by each caller, because only this component is
    // inside the store the dialog created: what the form is holding out of
    // sight is the difference between a capability the researcher switched off
    // and one they never opened, and neither the caller above the provider nor
    // the submitted values alone can tell the two apart.
    const edited = storeApi
      ? documentFromSubmission({
          currentFields: document,
          submittedValues: values,
          mountedPaths: mountedPathsOf(storeApi),
          dormantFields: dormantFieldsOf(storeApi),
          // A control the researcher emptied keeps its key here. What an
          // emptied key MEANS belongs to whatever this dialog is editing — a
          // content block's emptied slot is what clears the `content` it
          // collapses into — so the caller's own normaliser decides, and one
          // removed before it ran would leave the old value standing.
          emptied: 'keep',
        })
      : { ...document, ...values };

    // Inside a stage editor, the codebook changes made in this dialog stay
    // with the stage if the dialog is saved, and are taken back if it is
    // closed any other way (see `useStagedCodebookCheckpoint`). They are kept
    // from the moment the save is asked for, because the caller's save may
    // close the dialog itself before this resumes, and are handed back to the
    // dialog only if the save is refused.
    keepCodebookChanges(true);
    let refused: void | DialogFormErrors;
    try {
      refused = await onSubmit(values, edited);
    } catch (failure) {
      keepCodebookChanges(false);
      const reason = failureMessage(failure);
      // Nothing to report of its own: hand it back to Fresco's own catch,
      // which renders the generic message. The dialog stays open either way,
      // because `onClose` below is never reached.
      if (reason === undefined) throw failure;
      return { success: false, formErrors: [reason], fieldErrors: {} };
    }

    if (hasErrors(refused)) {
      keepCodebookChanges(false);
      return refusal(refused);
    }

    onClose();
    return { success: true };
  };

  /**
   * The reasons stand ABOVE the fields, where `FormWithoutProvider` renders a
   * failed submission's own form errors — one place for "something about this
   * whole draft is wrong", whether it was found on submission or, as here,
   * before the researcher could type anything at all. The id is what lets the
   * submit control name them as the reason it is unavailable.
   */
  const fields = (
    <>
      {blocked && (
        <div id={blockedReasonsId}>
          <FormErrors errors={blockedReasons} />
        </div>
      )}
      <FieldsBoundary>{children}</FieldsBoundary>
    </>
  );

  return (
    <Dialog
      open={open}
      closeDialog={requestClose}
      dismissible={!isSubmitting}
      title={title}
      description={description}
      size={size ?? (aside ? 'workspace' : undefined)}
      layoutId={layoutId}
      style={style}
      finalFocus={finalFocus}
      footer={
        <>
          <Button
            color="default"
            onClick={requestClose}
            disabled={isSubmitting}
          >
            {cancelLabel ?? intl.formatMessage(commonMessages.cancel)}
          </Button>
          <SubmitButton
            form={domFormId}
            aria-disabled={blocked || undefined}
            aria-describedby={blocked ? blockedReasonsId : undefined}
          >
            {submitLabel}
          </SubmitButton>
        </>
      }
    >
      <DialogFormIdContext value={domFormId}>
        <DialogFormSubmissionBlockContext value={block}>
          {aside ? (
            // Every responsive rule below stays anchored to `Dialog`'s own
            // container. Making this panel a container instead would have its
            // descendants query the narrower pane width while the panel itself
            // still queries the dialog, so the split and the handle's visibility
            // would answer to two different widths.
            <ResizableFlexPanel
              storageKey={`${formId}-workspace-split`}
              defaultBasis={50}
              min={30}
              max={70}
              stickyHandle
              aria-label="Resize form and preview panes"
              className="[&>button>span]:bg-text/30 @min-[60rem]:[&>button:hover>span]:bg-text/50 @min-[60rem]:[&>button:focus-visible>span]:bg-text/50 w-full min-w-0 flex-col items-start gap-8 @min-[60rem]:flex-row @min-[60rem]:gap-0 [&>button]:hidden @min-[60rem]:[&>button]:flex"
            >
              {/* Named only here. A dialog with an aside has two regions a
                  researcher moves between, and one of them is the preview's
                  named section — so the fields need a name of their own for
                  either to be worth announcing. A dialog with no aside has
                  one region, which the dialog's own title already names. */}
              <FormWithoutProvider
                id={domFormId}
                onSubmit={handleSubmit}
                aria-label="Configuration"
                className="min-w-0 @min-[60rem]:pe-4"
              >
                {fields}
              </FormWithoutProvider>
              {/* A plain box rather than an `<aside>`: a complementary
                  landmark may not be nested inside another, and this one is
                  inside the dialog's. What the aside contains names itself —
                  the preview is its own labelled region — so the wrapper has
                  nothing left to announce. */}
              <div className="z-10 min-w-0 @min-[60rem]:sticky @min-[60rem]:top-0 @min-[60rem]:ps-4">
                {aside}
              </div>
            </ResizableFlexPanel>
          ) : (
            <FormWithoutProvider id={domFormId} onSubmit={handleSubmit}>
              {fields}
            </FormWithoutProvider>
          )}
        </DialogFormSubmissionBlockContext>
      </DialogFormIdContext>
    </Dialog>
  );
}

/**
 * Said when the fields a caller renders inside this dialog cannot be shown.
 *
 * Whole, and about what the researcher can do: the fields are an interface's
 * own code, so nothing in their protocol caused this and nothing they type
 * will fix it. Naming that is what stops them hunting for a mistake they did
 * not make.
 *
 * Encoded rather than formatted, because a class component has no hook to read
 * a formatter with — and it does not need one: `FormErrors` decodes what it is
 * handed, so the sentence is resolved in the reader's language where it is
 * rendered.
 */
const editorFailedMessage = defineMessage({
  id: 'protocolBuilder.arrayField.rowEditorFailed',
  defaultMessage:
    'This editor could not be shown, so there is nothing to fill in here. Close it and try again. If it keeps happening, the problem is in this interface’s editor rather than in your protocol.',
  description:
    'Shown in place of the fields of an editing dialog when the interface’s own editor code threw while rendering. Says the fault is in the software rather than in anything the researcher wrote, so they do not go looking for a mistake in their protocol.',
});

const EDITOR_FAILED = createMessageError(editorFailedMessage);

/**
 * What is left where the fields were.
 *
 * The dialog is told, rather than only shown: a dialog whose fields never
 * rendered has nothing to save, and what it WOULD save is worse than nothing —
 * for a new row, the empty record its template made, committed as though the
 * researcher had written it. The fields that registered themselves are what is
 * validated, and none did, so nothing would have been found wrong. Registered
 * instead, the reason stands above the fields, the submit control announces
 * that it is unavailable and says why, and the submission is refused for as
 * long as this is on screen.
 */
function FieldsFailed() {
  useDialogFormSubmissionBlock(EDITOR_FAILED);
  return null;
}

/**
 * Keeps a caller's fields from taking the stage editor with them.
 *
 * Every row dialog in this package mounts controls a section wrote — a
 * prompt's variable picker, a content block's resource picker. Without a
 * boundary, one of them throwing unmounts the whole React tree: the researcher
 * loses the dialog, the stage editor around it, and every unsaved change in
 * both, and is left on a blank page with no account of why. Caught here, the
 * shell and the rest of the stage are still there, the other sections still
 * hold what was typed in them, and the dialog says what happened where it
 * reports every other form-level problem.
 *
 * Deliberately not a retry: the same fields would be mounted again with the
 * same values and throw again. Closing the dialog is the recovery, and the
 * dialog's own close is still there to do it — which is the point of catching
 * INSIDE the dialog rather than around it. Saving is not a recovery, and is
 * refused: see {@link FieldsFailed}.
 *
 * A class because that is the only thing React lets catch a render error.
 */
class FieldsBoundary extends Component<
  Readonly<{ children: ReactNode }>,
  Readonly<{ failed: boolean }>
> {
  state: Readonly<{ failed: boolean }> = { failed: false };

  static getDerivedStateFromError(): Readonly<{ failed: boolean }> {
    return { failed: true };
  }

  render(): ReactNode {
    if (this.state.failed) return <FieldsFailed />;
    return this.props.children;
  }
}

/**
 * A dialog that edits one self-contained thing — a rule, a prompt, one row of
 * an array — inside a form store of its own.
 *
 * That store is the point. The editor is opened from inside the stage form,
 * but nothing typed in it reaches that form until the researcher saves: the
 * draft is separate until it is committed, so abandoning it leaves the stage
 * exactly as it was. It is the same shape as the auxiliary sessions the
 * package already uses for nested codebook editing, one level down.
 *
 * It knows nothing about what it is editing. The values are whatever the
 * fields inside it are named, and identity — a record's id, a stage's type —
 * belongs to whatever opened the dialog, never to the draft on screen.
 */
export default function DialogForm(props: DialogFormProps) {
  return (
    <FormStoreProvider initialValues={props.document}>
      <DialogFormBody {...props} />
    </FormStoreProvider>
  );
}
