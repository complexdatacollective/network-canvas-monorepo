'use client';

import {
  type ReactNode,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSelector } from 'react-redux';

import type { FieldValue } from '@codaco/fresco-ui/form/Field/types';
import FieldNamespace, {
  resolveFieldName,
  resolveFieldPath,
} from '@codaco/fresco-ui/form/FieldNamespace';
import type { ValidationContext } from '@codaco/fresco-ui/form/store/types';
import { ALLOWED_MARKDOWN_SECTION_TAGS } from '@codaco/fresco-ui/RenderMarkdown';
import {
  type ComposerFormField,
  type ContentNodes,
  type FormField,
  type LocalizedString,
  type ProtocolObjectId,
  type ResolvedSubject,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
  readOwnProperty,
  writeOwnProperty,
} from '@codaco/shared-consts';

import { assetBlockImages } from '../components/AssetBlock';
import { ContentDocument } from '../content/ContentDocument';
import {
  useDynamicValueSources,
  useStageShowsDynamicValues,
} from '../dynamicValues/DynamicValueScope';
import {
  FormDynamicValues,
  type LabelNode,
} from '../dynamicValues/FormDynamicValues';
import { useStageSelector } from '../hooks/useStageSelector';
import { readEncryptedAttribute } from '../interfaces/Anonymisation/decryptionScope';
import {
  type LockedAnswer,
  type LockedAnswers,
  useProtectedFormValues,
} from '../interfaces/Anonymisation/useProtectedFormValues';
import {
  getCodebookVariablesForProvidedSubject,
  getValidationContext,
  selectFieldMetadataFromVariables,
  selectFieldMetadataWithSubject,
} from '../selectors/forms';
import { getCodebookVariablesForSubjectType } from '../selectors/protocol';
import { getNetwork } from '../selectors/session';
import type { RootState } from '../store/store';
import { useVariableLabels } from './buildVariableLabels';
import { coerceFormValues } from './coerceFormValues';
import { formValuesToAttributePatch } from './formValuesToAttributePatch';
import { settleLockedLogic } from './lockedLogic';
import type { ProtocolFieldDefinition } from './ProtocolField';
import ProtocolFormField from './ProtocolFormField';
import { useFormDocument } from './useFormDocument';
import {
  useValidationNetwork,
  type ValidationNetwork,
} from './useValidationNetwork';

const NO_VARIABLES: readonly string[] = [];
const NO_FIELDS: ReadonlySet<string> = new Set();

const lockedAnswerOf = (locked: LockedAnswers, variable: string) =>
  Object.hasOwn(locked, variable) ? locked[variable] : undefined;

/** A form's validation context, without the network its fields compare with. */
type FormValidationContext = Omit<ValidationContext, keyof ValidationNetwork>;

type FieldDefinition = ProtocolFieldDefinition & { id: ProtocolObjectId };

/**
 * The context a form's fields validate in, with the captions the
 * variable-comparison validators name their target with. Those are resolved
 * where this is called, inside `FormDynamicValues` where the form has one,
 * so a caption showing an earlier answer reads the answer as typed and a
 * validation message names the question as it is on screen.
 */
function useFieldValidationContext(
  fields: readonly FieldDefinition[],
  validationContext: FormValidationContext | null,
): FormValidationContext | undefined {
  /**
   * The participant-facing text for each variable this form asks about, for
   * the variable-comparison validators to name their target with. Shared with
   * the screens that render a field without going through this hook (a
   * categorical "other" input, a quick-add popover, the pedigree's side
   * panel), so one comparison rule reads the same way wherever it is asked —
   * see `buildVariableLabels` for what may and may not go in it.
   *
   * Read off the SAME metadata the fields are rendered from, rather than
   * recomputed from the authored fields, so a validator can only name a field
   * by the caption the participant is reading on this screen.
   * `useVariableLabels` keys on content, so the fresh array mapped here does
   * not destabilise `validationContext`.
   */
  const variableLabels = useVariableLabels(
    fields.map((field) => ({ variable: field.variable, label: field.label })),
  );
  return useMemo(
    () =>
      validationContext === null
        ? undefined
        : { ...validationContext, variableLabels },
    [validationContext, variableLabels],
  );
}

type FieldRendering = Readonly<{
  unavailableVariables: readonly string[];
  lockedVariables: LockedAnswers;
  initialValues: Record<string, FieldValue> | undefined;
  /**
   * Everything but `variableLabels`, which is added here, and the network,
   * which `validationNetworkFor` gives for each field.
   */
  validationContext: FormValidationContext | null;
  /** The network the rules of the field for a variable compare with. */
  validationNetworkFor: (variable: string) => ValidationNetwork;
}>;

const initialValueOf = (
  initialValues: Record<string, FieldValue> | undefined,
  variable: string,
): FieldValue | undefined =>
  initialValues &&
  Object.hasOwn(initialValues, variable) &&
  initialValues[variable] !== undefined
    ? initialValues[variable]
    : undefined;

/** A Network Composer's fields: a list, each field in turn. */
function ProtocolFormFields({
  fields,
  unavailableVariables,
  lockedVariables,
  initialValues,
  autoFocus,
  entityId,
  validationContext,
  validationNetworkFor,
}: FieldRendering & {
  fields: readonly FieldDefinition[];
  autoFocus: boolean;
  /** The entity the form describes, if it is stored. */
  entityId: string | undefined;
}) {
  const fieldContext = useFieldValidationContext(fields, validationContext);

  // A locked question cannot take the focus, so the first one that can is
  // given it. It is chosen once, when the form opens for its entity: a
  // question that becomes answerable later (its answer decrypted, or the
  // passphrase entered) mounts a new input, which must not take the focus
  // from wherever the participant is.
  const firstFocusable = (): string | undefined =>
    autoFocus
      ? fields.find(
          (field) =>
            lockedAnswerOf(lockedVariables, field.variable) === undefined,
        )?.variable
      : undefined;
  const [focusTarget, setFocusTarget] = useState(() => ({
    entityId,
    variable: firstFocusable(),
  }));
  if (focusTarget.entityId !== entityId) {
    setFocusTarget({ entityId, variable: firstFocusable() });
  }

  return (
    <>
      {fields.map((field) => (
        <ProtocolFormField
          key={field.id}
          field={field}
          unavailable={unavailableVariables.includes(field.variable)}
          locked={lockedAnswerOf(lockedVariables, field.variable)}
          initialValue={initialValueOf(initialValues, field.variable)}
          autoFocus={field.variable === focusTarget.variable}
          validationContext={fieldContext}
          // A field waits for or fails from the network only when its own
          // rules compare with a value stored encrypted.
          validationNetwork={validationNetworkFor(field.variable)}
        />
      ))}
    </>
  );
}

/**
 * Records, for as long as a field is on screen, that it is: a field in a
 * version of a logic block that is not shown is not mounted. While the field
 * is locked too, it says so through `showLocked`, which returns what undoes
 * that.
 */
function ShownField({
  fieldId,
  shown,
  locked,
  showLocked,
  children,
}: {
  fieldId: string;
  shown: RefObject<Set<string>>;
  locked: boolean;
  showLocked: (fieldId: string) => () => void;
  children: ReactNode;
}) {
  useLayoutEffect(() => {
    const fields = shown.current;
    fields.add(fieldId);
    return () => {
      fields.delete(fieldId);
    };
  }, [fieldId, shown]);
  useLayoutEffect(
    () => (locked ? showLocked(fieldId) : undefined),
    [fieldId, locked, showLocked],
  );
  return children;
}

/**
 * A form's text as the participant reads it, with each of its fields where
 * the text places it, in the version of each logic block that the answers so
 * far choose (see `ContentDocument`).
 */
function ProtocolFormDocument({
  content,
  nodes,
  fields,
  shown,
  showLocked,
  unavailableVariables,
  lockedVariables,
  initialValues,
  autoFocus,
  validationContext,
  validationNetworkFor,
  onEmptyChange,
}: FieldRendering & {
  content: LocalizedString;
  /**
   * The document as `content` reads in the language shown, with its logic
   * settled for the locked answers (`settleLockedLogic`).
   */
  nodes?: ContentNodes;
  /** The fields the document places, in the language shown. */
  fields: readonly FieldDefinition[];
  shown: RefObject<Set<string>>;
  /** Records that a locked field is on screen (see `ShownField`). */
  showLocked: (fieldId: string) => () => void;
  autoFocus: boolean;
  onEmptyChange: (empty: boolean) => void;
}) {
  const fieldContext = useFieldValidationContext(fields, validationContext);
  const byId = useMemo(
    () =>
      new Map<string, FieldDefinition>(
        fields.map((field) => [field.id, field]),
      ),
    [fields],
  );

  const renderField = useCallback(
    (fieldId: string, { first }: Readonly<{ first: boolean }>) => {
      const field = byId.get(fieldId);
      if (field === undefined) return null;
      const locked = lockedAnswerOf(lockedVariables, field.variable);
      return (
        <ShownField
          fieldId={fieldId}
          shown={shown}
          locked={locked !== undefined}
          showLocked={showLocked}
        >
          <ProtocolFormField
            field={field}
            unavailable={unavailableVariables.includes(field.variable)}
            locked={locked}
            initialValue={initialValueOf(initialValues, field.variable)}
            autoFocus={autoFocus && first}
            validationContext={fieldContext}
            // A field waits for or fails from the network only when its own
            // rules compare with a value stored encrypted.
            validationNetwork={validationNetworkFor(field.variable)}
          />
        </ShownField>
      );
    },
    [
      byId,
      shown,
      showLocked,
      unavailableVariables,
      lockedVariables,
      initialValues,
      autoFocus,
      fieldContext,
      validationNetworkFor,
    ],
  );

  // A locked question cannot take the focus, so the first one shown that can
  // is given it when the document is first drawn (see `ContentDocument`).
  const canTakeFocus = useCallback(
    (fieldId: string) => {
      const field = byId.get(fieldId);
      return (
        field !== undefined &&
        lockedAnswerOf(lockedVariables, field.variable) === undefined
      );
    },
    [byId, lockedVariables],
  );

  return (
    <ContentDocument
      value={content}
      {...(nodes !== undefined && { nodes })}
      allowedElements={ALLOWED_MARKDOWN_SECTION_TAGS}
      blockImages={assetBlockImages}
      renderField={renderField}
      canTakeFocus={canTakeFocus}
      onEmptyChange={onEmptyChange}
    />
  );
}

/**
 * Hook to automatically convert protocol form definitions into the new form
 * system by generating Field components with validation props.
 *
 * @param form - The form from the protocol: its text, one document per
 *                language, which places its fields and may show some only
 *                under logic, and its fields. The form asks the fields that
 *                the document in the participant's language places.
 * @param fields - The fields of a form without text (a Network Composer's),
 *                 asked in turn.
 * @param autoFocus - Whether to auto-focus the first field
 * @param initialValues - Initial values for the form fields
 * @param subject - Optional subject to use for looking up codebook variables.
 *                  If provided, uses subject from props instead of Redux state.
 *                  Required for SlidesForm where subject comes from item props.
 * @param namespace - Optional prefix for field names (e.g. "partner-0") to
 *                    avoid collisions when multiple instances share a form store.
 * @param formValueAliases - Maps codebook variable IDs to interface-owned form
 *                    keys while preserving the original ID for metadata lookup.
 * @param currentEntityId - The entity the form describes, when it is stored.
 *                    The form reads that entity's answers to its questions
 *                    from the interview, as `useProtectedFormValues` reads
 *                    them, and starts from those when no `initialValues` are
 *                    given. Either way, an encrypted answer is decrypted; a
 *                    question whose answer cannot be shown or changed yet
 *                    is shown as a disabled password field that is never
 *                    checked or submitted, and `toAttributePatch` never sets
 *                    or clears it; and a question whose answer can never be
 *                    shown is shown as unavailable and kept as stored unless
 *                    the participant enters a new answer. Every form that
 *                    edits a stored person therefore protects their answers,
 *                    without anything from the host.
 * @param precedingVariables - Variables the interface's own controls ask in
 *                    the same form before these fields (Family Pedigree's
 *                    name, gender identity and sex assigned at birth). The
 *                    fields' text can show their answers as they are given,
 *                    as validation allows.
 * @param lockedPrecedingVariables - Variables that the interface's own
 *                    controls show as locked answers before these fields,
 *                    which are left out of `precedingVariables` (Family
 *                    Pedigree's name, while the passphrase that protects it
 *                    has not been entered). The interface shows them; the
 *                    form treats them as it treats its own locked answers
 *                    when it reads its logic (`settleLockedLogic`).
 * @param newEntityAttributes - What a new entity is created with besides the
 *                    form's answers (a Name Generator prompt's additional
 *                    attributes), which the fields' text can show while the
 *                    entity is being created, and which the fields' rules
 *                    compare with, as a quick-add field's do
 *                    (`QuickNodeForm`).
 * @param labelNode - How the interface names the node the form describes,
 *                    when it shows its nodes by labels of its own (Family
 *                    Pedigree's), given the node's attributes as the form's
 *                    answers leave them. The form's text and validation messages naming
 *                    a field then show the node's label as the interface
 *                    shows it, in place of the codebook's label rules.
 * @param isParticipant - Whether the node the form describes is the
 *                    participant, where the interface draws the participant
 *                    among its nodes (Family Pedigree's person form), so the
 *                    fields' text can choose its wording by it.
 * @param describesOwnNode - Whether a node form's fields can show its own node
 *                    although that node is not of the stage's subject (a
 *                    Network Composer node entry's form).
 */
export default function useProtocolForm({
  form,
  fields: listedFields,
  autoFocus = false,
  initialValues,
  subject,
  namespace,
  currentEntityId,
  formValueAliases,
  precedingVariables = NO_VARIABLES,
  lockedPrecedingVariables = NO_VARIABLES,
  newEntityAttributes,
  labelNode,
  isParticipant,
  describesOwnNode,
}: (
  | {
      /**
       * A form: its text, which places its fields, and its fields. Undefined
       * where an interface asks no form of its own (a Family Pedigree
       * without one).
       */
      form:
        | Readonly<{
            content: LocalizedString;
            fields: readonly FormField[];
          }>
        | undefined;
      fields?: never;
    }
  | {
      /** A form without text (a Network Composer's): its fields in turn. */
      fields: readonly ComposerFormField[];
      form?: never;
    }
) & {
  autoFocus?: boolean;
  initialValues?: Record<string, FieldValue>;
  subject?: ResolvedSubject;
  namespace?: string;
  currentEntityId?: string;
  formValueAliases?: Readonly<Record<string, string>>;
  precedingVariables?: readonly string[];
  lockedPrecedingVariables?: readonly string[];
  newEntityAttributes?: Readonly<
    NonNullable<ValidationContext['currentEntityAttributes']>
  >;
  labelNode?: LabelNode;
  isParticipant?: boolean;
  describesOwnNode?: boolean;
}) {
  const stageValidationContext = useStageSelector(getValidationContext);

  // Callers routinely pass `subject` as an inline literal, so key on its
  // VALUES rather than its identity. A per-render subject identity would give
  // validationContext a new identity every render, which re-registers every
  // field (see useField's register effect) — and when an ancestor is
  // subscribed to the form store (e.g. the FamilyPedigree wizard steps), each
  // re-registration re-renders that ancestor, looping infinitely.
  const subjectEntity = subject?.entity;
  const subjectType = subject?.entity === 'ego' ? undefined : subject?.type;
  const stableSubject = useMemo<ResolvedSubject | undefined>(() => {
    if (subjectEntity === undefined) return undefined;
    if (subjectEntity === 'ego') return { entity: 'ego' };
    return subjectType === undefined
      ? undefined
      : { entity: subjectEntity, type: subjectType };
  }, [subjectEntity, subjectType]);

  // The fields the form asks in the language the participant reads, and
  // what its logic is read against: its document, and the variable each of
  // the fields that it places writes (see `FormDynamicValues`).
  const { reading: documentReading, fields: documentFields } =
    useFormDocument(form);
  const fields = useMemo(
    (): Array<FormField | ComposerFormField> =>
      form === undefined ? [...(listedFields ?? [])] : [...documentFields],
    [form, listedFields, documentFields],
  );

  const stageVariables = useStageSelector(getCodebookVariablesForSubjectType);
  const subjectFieldsMetadata = useSelector((state) =>
    stableSubject !== undefined
      ? selectFieldMetadataWithSubject(state, stableSubject, fields)
      : null,
  );
  const fieldsMetadata = useMemo(
    () =>
      subjectFieldsMetadata ??
      selectFieldMetadataFromVariables(stageVariables, fields),
    [subjectFieldsMetadata, stageVariables, fields],
  );

  // The stored entity the form describes, and its answers to the form's
  // questions as they can be shown now.
  const entity = useSelector((state: RootState): NcNode | NcEdge | null => {
    if (currentEntityId === undefined) return null;
    const { nodes, edges } = getNetwork(state);
    const isEntity = (candidate: NcNode | NcEdge) =>
      candidate[entityPrimaryKeyProperty] === currentEntityId;
    return nodes.find(isEntity) ?? edges.find(isEntity) ?? null;
  });
  const subjectVariables = useSelector((state: RootState) =>
    stableSubject !== undefined
      ? getCodebookVariablesForProvidedSubject(state, stableSubject)
      : null,
  );
  const codebookVariables = subjectVariables ?? stageVariables;
  const {
    values: storedValues,
    unavailable: unavailableVariables,
    locked: lockedVariables,
    needsPassphrase: lockedForPassphrase,
  } = useProtectedFormValues(entity, fieldsMetadata, codebookVariables);

  // The form's document with its logic settled for the locked answers, its
  // own and those of the interface's controls before it: logic that reads one
  // cannot be decided, so it shows every version, and each question inside
  // it is locked too (`settleLockedLogic`). Every reader of the form's logic
  // reads this document.
  const dynamicValueSources = useDynamicValueSources();
  const formSubject = stableSubject ?? stageValidationContext.stageSubject;
  const formRole = formSubject?.entity;
  const stageConditions = dynamicValueSources?.conditions;
  const stageFunctions = dynamicValueSources?.functions;
  const settledDocument = useMemo(
    () =>
      documentReading === undefined || formRole === undefined
        ? undefined
        : settleLockedLogic(
            documentReading,
            {
              role: formRole,
              variables: codebookVariables,
              conditions: stageConditions,
              functions: stageFunctions,
            },
            [...Object.keys(lockedVariables), ...lockedPrecedingVariables],
          ),
    [
      documentReading,
      formRole,
      codebookVariables,
      stageConditions,
      stageFunctions,
      lockedVariables,
      lockedPrecedingVariables,
    ],
  );

  // The questions that are locked: those whose stored answer cannot be shown
  // or changed yet, and those inside logic that reads such an answer, which
  // are shown as locked answers whether or not one is stored.
  const storedAttributes = entity?.[entityAttributesProperty];
  const locked = useMemo((): LockedAnswers => {
    const undecided = settledDocument?.undecided;
    if (undecided === undefined || undecided.size === 0) {
      return lockedVariables;
    }
    const all: Record<string, LockedAnswer> = { ...lockedVariables };
    for (const fieldId of undecided) {
      const variable = settledDocument?.reading.fieldVariables.get(fieldId);
      if (variable === undefined || Object.hasOwn(all, variable)) continue;
      const stored =
        storedAttributes === undefined
          ? undefined
          : readOwnProperty(storedAttributes, variable);
      writeOwnProperty(
        all,
        variable,
        stored === null || stored === undefined ? 'unanswered' : 'answered',
      );
    }
    return all;
  }, [settledDocument, lockedVariables, storedAttributes]);

  // The variables whose answers this form gives: its fields' in the language
  // shown, whether or not logic shows them now, and those of the controls its
  // interface asks before them. While the form is on screen their answers are
  // the form's alone: one that logic hides has none, whatever is stored. The
  // form's text, logic and labels read them so (`FormDynamicValues`).
  const formVariables = useMemo(
    () => [
      ...precedingVariables,
      ...fieldsMetadata.map((field) => field.variable),
    ],
    [precedingVariables, fieldsMetadata],
  );

  // The locked fields on screen, by id (see `ShownField`). A form without
  // text shows every field.
  const [shownLockedFields, setShownLockedFields] =
    useState<ReadonlySet<string>>(NO_FIELDS);
  const showLocked = useCallback((fieldId: string) => {
    const record = (shown: boolean) =>
      setShownLockedFields((current) => {
        if (current.has(fieldId) === shown) return current;
        const next = new Set(current);
        if (shown) next.add(fieldId);
        else next.delete(fieldId);
        return next;
      });
    record(true);
    return () => record(false);
  }, []);

  // The variables whose answer, for the form's validation rules, is the one
  // on the form: `formVariables`, except a question shown locked, whose
  // stored answer is its answer and is kept when the form is saved. A rule
  // naming one of these never compares with its stored answer
  // (`getComparisonValue`), so it never waits for that answer to be
  // decrypted, nor fails for want of the passphrase
  // (`useValidationNetwork`): both are given this one list.
  const answeredOnForm = useMemo(() => {
    const shownLocked = new Set(
      fieldsMetadata.flatMap((field) =>
        lockedAnswerOf(locked, field.variable) !== undefined &&
        (form === undefined || shownLockedFields.has(field.id))
          ? [field.variable]
          : [],
      ),
    );
    return formVariables.filter((variable) => !shownLocked.has(variable));
  }, [form, fieldsMetadata, locked, shownLockedFields, formVariables]);

  // The form starts from the host's values, or from the entity's stored
  // answers to its questions when the host gives none. Whichever it is, a
  // question whose answer is stored encrypted starts from the decrypted
  // answer, and one whose answer is locked or unavailable starts empty, so
  // ciphertext never reaches a field.
  const formInitialValues = useMemo(() => {
    if (entity === null) return initialValues;
    const protectedQuestions = new Set(
      fieldsMetadata.flatMap(({ variable }) =>
        Object.hasOwn(lockedVariables, variable) ||
        unavailableVariables.includes(variable) ||
        (!('from' in entity) &&
          readEncryptedAttribute(entity, variable, codebookVariables) !==
            undefined)
          ? [variable]
          : [],
      ),
    );
    const values: Record<string, FieldValue> = {};
    if (initialValues !== undefined) {
      for (const [variable, value] of Object.entries(initialValues)) {
        if (!protectedQuestions.has(variable)) {
          writeOwnProperty(values, variable, value);
        }
      }
    }
    for (const { variable } of fieldsMetadata) {
      const fromStore =
        initialValues === undefined || protectedQuestions.has(variable);
      if (fromStore && Object.hasOwn(storedValues, variable)) {
        writeOwnProperty(values, variable, storedValues[variable]);
      }
    }
    return values;
  }, [
    entity,
    initialValues,
    fieldsMetadata,
    lockedVariables,
    unavailableVariables,
    codebookVariables,
    storedValues,
  ]);

  const { contextFor: validationNetworkFor, passphraseNeeded } =
    useValidationNetwork(
      stageValidationContext,
      stableSubject ?? stageValidationContext.stageSubject,
      // A locked question is not checked, so its rules compare with nothing.
      fieldsMetadata.flatMap((field) =>
        lockedAnswerOf(locked, field.variable) === undefined
          ? [field.variable]
          : [],
      ),
      currentEntityId,
      answeredOnForm,
    );

  const validationContext = useMemo<FormValidationContext | null>(() => {
    // Stages without a top-level subject (e.g. Information) leave
    // stageSubject null, which the context-dependent validators
    // (unique/sameAs/differentFrom/greaterThanVariable) dereference. When the
    // caller supplies a concrete subject for the rendered fields, use it as the
    // stageSubject so those validators resolve against the right entity type;
    // with neither there is nothing to validate against.
    const stageSubject = stableSubject ?? stageValidationContext.stageSubject;
    if (!stageSubject) return null;

    const { network: _network, ...formContext } = stageValidationContext;
    return {
      ...formContext,
      stageSubject,
      formVariables: answeredOnForm,
      ...(currentEntityId !== undefined ? { currentEntityId } : {}),
      // A new entity is created with these values, so the rules of the
      // fields compare with them while it is being created.
      ...(currentEntityId === undefined && newEntityAttributes !== undefined
        ? { currentEntityAttributes: newEntityAttributes }
        : {}),
      ...(formValueAliases !== undefined ? { formValueAliases } : {}),
    };
  }, [
    stageValidationContext,
    currentEntityId,
    newEntityAttributes,
    formValueAliases,
    answeredOnForm,
    stableSubject,
  ]);

  // Names of fields whose codebook variable is a number, so the submit
  // boundary can coerce their raw string values back to real numbers.
  const numberFieldNames = useMemo(
    () =>
      new Set(
        fieldsMetadata
          .filter((field) => field.type === 'number')
          .map((field) => field.variable),
      ),
    [fieldsMetadata],
  );

  const coerceValues = useCallback(
    (values: Record<string, FieldValue>): Record<string, FieldValue> =>
      coerceFormValues(values, numberFieldNames),
    [numberFieldNames],
  );

  // The fields on screen: a field in a version of a logic block that is not
  // shown is not mounted (see `ShownField`).
  const shownFieldIds = useRef(new Set<string>());

  /**
   * The change a submission of `values` makes to the entity's attributes, for
   * the form's fields or the given `variables` among them. A stored answer
   * the form could not show is never part of it unless the participant
   * entered a new one, while the question is shown, and a locked answer is
   * never part of it, nor is the answer to a question shown inside logic that
   * reads a locked answer. A question that logic hides is cleared; a question
   * only another language's text asks is left as it is.
   */
  const toAttributePatch = useCallback(
    (
      values: Record<string, FieldValue>,
      variables: readonly string[] = fields.map((field) => field.variable),
    ) =>
      formValuesToAttributePatch(coerceValues(values), {
        fields: variables,
        shown: new Set(
          fields
            .filter(
              (field) =>
                form === undefined || shownFieldIds.current.has(field.id),
            )
            .map((field) => field.variable),
        ),
        keepWhenUnanswered: unavailableVariables,
        locked: [
          ...Object.keys(lockedVariables),
          // A question inside logic that cannot be decided keeps its answer
          // while it is shown. Hidden by other logic that is decided, it is
          // cleared as any hidden question is.
          ...fields.flatMap((field) =>
            settledDocument?.undecided.has(field.id) === true &&
            shownFieldIds.current.has(field.id)
              ? [field.variable]
              : [],
          ),
        ],
      }),
    [
      coerceValues,
      fields,
      form,
      unavailableVariables,
      lockedVariables,
      settledDocument,
    ],
  );

  // Audit sweep: the input control each field actually renders with, keyed by
  // variable and resolved exactly as the rendered Field resolves it (stage
  // field first, then codebook variable). Analytics needs the real control
  // name, and the shared `FormFieldSchema` is a strictObject with no
  // `component` key — only NetworkComposer fields carry their own — so the
  // form interfaces' `'component' in field` test recorded 'unknown' for every
  // field of every non-composer form.
  const componentByVariable = useMemo(
    () =>
      Object.fromEntries(
        fieldsMetadata.map((field) => [field.variable, field.component]),
      ),
    [fieldsMetadata],
  );
  // The input control of each field the form asks in the language shown, in
  // the order its document places them: what analytics counts. A field only
  // another language's document places is not asked, so it is not counted.
  const fieldComponents = useMemo(
    () => fieldsMetadata.map((field) => field.component),
    [fieldsMetadata],
  );

  const variableByFieldPath = useMemo(() => {
    const namespacePath = namespace ? resolveFieldPath([], namespace) : [];
    return Object.fromEntries(
      fieldsMetadata.map((field) => [
        resolveFieldName(namespacePath, field.variable, 'opaque'),
        field.variable,
      ]),
    );
  }, [fieldsMetadata, namespace]);

  const stageShowsDynamicValues = useStageShowsDynamicValues();

  // Whether the form shows nothing: its document, read as it is drawn, shows
  // no field and no words (see `showsNothing`), so every field is hidden by
  // its logic. Told by the document before it is painted.
  const [isEmpty, setIsEmpty] = useState(false);

  const renderedFields =
    form === undefined ? (
      <ProtocolFormFields
        fields={fieldsMetadata}
        unavailableVariables={unavailableVariables}
        lockedVariables={locked}
        initialValues={formInitialValues}
        autoFocus={autoFocus}
        entityId={currentEntityId}
        validationContext={validationContext}
        validationNetworkFor={validationNetworkFor}
      />
    ) : (
      <ProtocolFormDocument
        content={form.content}
        {...(settledDocument !== undefined && {
          nodes: settledDocument.reading.nodes,
        })}
        fields={fieldsMetadata}
        shown={shownFieldIds}
        showLocked={showLocked}
        unavailableVariables={unavailableVariables}
        lockedVariables={locked}
        initialValues={formInitialValues}
        autoFocus={autoFocus}
        validationContext={validationContext}
        validationNetworkFor={validationNetworkFor}
        onEmptyChange={setIsEmpty}
      />
    );

  // The fields' captions can show values of the entity the form describes,
  // including answers given in its earlier fields (see `FormDynamicValues`).
  // A stage whose text shows no values leaves the fields as they are.
  const showsDynamicValues =
    dynamicValueSources !== null && stageShowsDynamicValues;
  const inFormScope = (children: ReactNode): ReactNode => {
    const scoped = showsDynamicValues ? (
      <FormDynamicValues
        formSubject={formSubject}
        stageSubject={stageValidationContext.stageSubject}
        entityId={currentEntityId}
        initialValues={formInitialValues}
        variables={formVariables}
        {...(newEntityAttributes !== undefined && { newEntityAttributes })}
        {...(labelNode !== undefined && { labelNode })}
        {...(isParticipant !== undefined && { isParticipant })}
        {...(settledDocument !== undefined && {
          document: settledDocument.reading,
        })}
        {...(describesOwnNode !== undefined && { describesOwnNode })}
        coerce={coerceValues}
      >
        {children}
      </FormDynamicValues>
    ) : (
      children
    );
    return namespace ? (
      <FieldNamespace prefix={namespace}>{scoped}</FieldNamespace>
    ) : (
      scoped
    );
  };

  return {
    /**
     * The form as the participant answers it: its text and fields, with the
     * answers so far read by its logic and its values (see
     * `FormDynamicValues`). Must be rendered inside the form's store.
     */
    formContent: inFormScope(renderedFields),
    /**
     * Whether `formContent` shows nothing, because logic hides every field
     * of the form. The interface then leaves out the card it draws the form
     * in, but still renders `formContent`, inside the form's store: the
     * form is submitted as ever, which clears the hidden answers.
     */
    isEmpty: form !== undefined && isEmpty,
    coerceValues,
    toAttributePatch,
    componentByVariable,
    fieldComponents,
    variableByFieldPath,
    passphraseNeeded,
    /**
     * The variables whose answer, for validation, is the one on the form, for
     * a control that the interface renders in the same form (Family
     * Pedigree's name). Give them both to that control's validation context,
     * as its `formVariables`, and to `useValidationNetwork`, as this form
     * gives its own fields: a rule naming one of them compares only with the
     * form's answer, and one naming a question shown locked compares with
     * its stored answer, decrypted.
     */
    answeredOnForm,
    /**
     * The questions whose stored answer cannot be shown or changed yet (see
     * `useProtectedFormValues`), and those inside logic that reads such an
     * answer (`settleLockedLogic`), by variable.
     */
    locked,
    /**
     * Whether a question is locked until the passphrase is entered. A modal
     * form offers the passphrase while it is, as the navigation's prompter
     * cannot be reached.
     */
    lockedForPassphrase,
  };
}
