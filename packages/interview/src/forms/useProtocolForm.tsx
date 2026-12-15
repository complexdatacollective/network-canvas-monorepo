'use client';

import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';

import type { FieldValue } from '@codaco/fresco-ui/form/Field/types';
import FieldNamespace, {
  resolveFieldName,
  resolveFieldPath,
} from '@codaco/fresco-ui/form/FieldNamespace';
import type { ValidationContext } from '@codaco/fresco-ui/form/store/types';
import type {
  ComposerFormField,
  FormField,
  ProtocolObjectId,
  StageSubject,
} from '@codaco/protocol-validation';
import {
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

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
  type LockedAnswers,
  useProtectedFormValues,
} from '../interfaces/Anonymisation/useProtectedFormValues';
import {
  getCodebookVariablesForProvidedSubject,
  getValidationContext,
  type Subject,
  selectFieldMetadataFromVariables,
  selectFieldMetadataWithSubject,
} from '../selectors/forms';
import { getCodebookVariablesForSubjectType } from '../selectors/protocol';
import { getNetwork } from '../selectors/session';
import type { RootState } from '../store/store';
import { writeOwnProperty } from '../utils/ownProperty';
import { useVariableLabels } from './buildVariableLabels';
import { coerceFormValues } from './coerceFormValues';
import { formValuesToAttributePatch } from './formValuesToAttributePatch';
import type { ProtocolFieldDefinition } from './ProtocolField';
import ProtocolFormField from './ProtocolFormField';
import {
  useValidationNetwork,
  type ValidationNetwork,
} from './useValidationNetwork';

const NO_VARIABLES: readonly string[] = [];

const lockedAnswerOf = (locked: LockedAnswers, variable: string) =>
  Object.hasOwn(locked, variable) ? locked[variable] : undefined;

/** A form's validation context, without the network its fields compare with. */
type FormValidationContext = Omit<ValidationContext, keyof ValidationNetwork>;

/**
 * Narrow a loosely-typed form Subject into a valid StageSubject for the
 * validation context. Returns null when the subject is absent or a node/edge
 * subject lacks a type (which can't identify a codebook entity).
 */
function subjectToStageSubject(subject?: Subject): StageSubject | null {
  if (!subject) return null;
  if (subject.entity === 'ego') return { entity: 'ego' };
  if (subject.type === undefined) return null;
  return { entity: subject.entity, type: subject.type };
}

/**
 * A form's fields, with the captions the variable-comparison validators name
 * their target with. Those are resolved here, inside `FormDynamicValues`
 * where the form has one, so a caption showing an earlier answer reads the
 * answer as typed and a validation message names the question as it is on
 * screen.
 */
function ProtocolFormFields({
  fields,
  unavailableVariables,
  lockedVariables,
  initialValues,
  autoFocus,
  entityId,
  validationContext,
  validationNetworkFor,
}: {
  fields: readonly (ProtocolFieldDefinition & { id: ProtocolObjectId })[];
  unavailableVariables: readonly string[];
  lockedVariables: LockedAnswers;
  initialValues: Record<string, FieldValue> | undefined;
  autoFocus: boolean;
  /** The entity the form describes, if it is stored. */
  entityId: string | undefined;
  /**
   * Everything but `variableLabels`, which is added here, and the network,
   * which `validationNetworkFor` gives for each field.
   */
  validationContext: FormValidationContext | null;
  /** The network the rules of the field for a variable compare with. */
  validationNetworkFor: (variable: string) => ValidationNetwork;
}) {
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
  const fieldContext = useMemo(
    () =>
      validationContext === null
        ? undefined
        : { ...validationContext, variableLabels },
    [validationContext, variableLabels],
  );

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
      {fields.map((field) => {
        const initialValue =
          initialValues &&
          Object.hasOwn(initialValues, field.variable) &&
          initialValues[field.variable] !== undefined
            ? initialValues[field.variable]
            : undefined;

        return (
          <ProtocolFormField
            key={field.id}
            field={field}
            unavailable={unavailableVariables.includes(field.variable)}
            locked={lockedAnswerOf(lockedVariables, field.variable)}
            initialValue={initialValue}
            autoFocus={field.variable === focusTarget.variable}
            validationContext={fieldContext}
            // A field waits for or fails from the network only when its own
            // rules compare with a value stored encrypted.
            validationNetwork={validationNetworkFor(field.variable)}
          />
        );
      })}
    </>
  );
}

/**
 * Hook to automatically convert protocol form definitions into the new form
 * system by generating Field components with validation props.
 *
 * @param fields - The form field definitions from the protocol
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
 * @param newEntityAttributes - What a new entity is created with besides the
 *                    form's answers (a Name Generator prompt's additional
 *                    attributes), which the fields' text can show while the
 *                    entity is being created.
 * @param labelNode - How the interface names the node the form describes,
 *                    when it shows its nodes by labels of its own (Family
 *                    Pedigree's), given the node's attributes as the form's
 *                    answers leave them. The fields' text, the text
 *                    `withFormValues` scopes, and validation messages naming
 *                    a field then show the node's label as the interface
 *                    shows it, in place of the codebook's label rules.
 * @param isParticipant - Whether the node the form describes is the
 *                    participant, where the interface draws the participant
 *                    among its nodes (Family Pedigree's person form), so the
 *                    fields' text can choose its wording by it.
 */
export default function useProtocolForm({
  fields,
  autoFocus = false,
  initialValues,
  subject,
  namespace,
  currentEntityId,
  formValueAliases,
  precedingVariables = NO_VARIABLES,
  newEntityAttributes,
  labelNode,
  isParticipant,
}: {
  fields: Array<FormField | ComposerFormField>;
  autoFocus?: boolean;
  initialValues?: Record<string, FieldValue>;
  subject?: Subject;
  namespace?: string;
  currentEntityId?: string;
  formValueAliases?: Readonly<Record<string, string>>;
  precedingVariables?: readonly string[];
  newEntityAttributes?: Readonly<Record<string, unknown>>;
  labelNode?: LabelNode;
  isParticipant?: boolean;
}) {
  const stageValidationContext = useStageSelector(getValidationContext);
  const baseValidationContext =
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a stage without a subject (Information) has a null stageSubject, which ValidationContext does not allow; the form's own subject replaces it below whenever fields name one
    stageValidationContext as ValidationContext | null;

  // Callers routinely pass `subject` as an inline literal, so key on its
  // VALUES rather than its identity. A per-render subject identity would give
  // validationContext a new identity every render, which re-registers every
  // field (see useField's register effect) — and when an ancestor is
  // subscribed to the form store (e.g. the FamilyPedigree wizard steps), each
  // re-registration re-renders that ancestor, looping infinitely.
  const subjectEntity = subject?.entity;
  const subjectType = subject?.type;
  const stableSubject = useMemo<Subject | undefined>(
    () =>
      subjectEntity !== undefined
        ? {
            entity: subjectEntity,
            ...(subjectType !== undefined ? { type: subjectType } : {}),
          }
        : undefined,
    [subjectEntity, subjectType],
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
      subjectToStageSubject(stableSubject) ??
        stageValidationContext.stageSubject,
      // A locked question is not checked, so its rules compare with nothing.
      fieldsMetadata.flatMap((field) =>
        lockedAnswerOf(lockedVariables, field.variable) === undefined
          ? [field.variable]
          : [],
      ),
      currentEntityId,
    );

  const validationContext = useMemo<FormValidationContext | null>(() => {
    if (!baseValidationContext) return null;

    // Stages without a top-level subject (e.g. Information) leave
    // stageSubject null, which the context-dependent validators
    // (unique/sameAs/differentFrom/greaterThanVariable) dereference. When the
    // caller supplies a concrete subject for the rendered fields, use it as the
    // stageSubject so those validators resolve against the right entity type.
    const resolvedSubject = subjectToStageSubject(stableSubject);
    const stageSubject = resolvedSubject ?? baseValidationContext.stageSubject;

    const {
      network: _network,
      resolveNetwork: _resolveNetwork,
      ...formContext
    } = baseValidationContext;
    return {
      ...formContext,
      stageSubject,
      ...(currentEntityId !== undefined ? { currentEntityId } : {}),
      ...(formValueAliases !== undefined ? { formValueAliases } : {}),
    };
  }, [baseValidationContext, currentEntityId, formValueAliases, stableSubject]);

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

  /**
   * The change a submission of `values` makes to the entity's attributes, for
   * the form's fields or the given `variables` among them. A stored answer
   * the form could not show is never part of it unless the participant
   * entered a new one, and a locked answer is never part of it.
   */
  const toAttributePatch = useCallback(
    (
      values: Record<string, FieldValue>,
      variables: readonly string[] = fields.map((field) => field.variable),
    ) =>
      formValuesToAttributePatch(coerceValues(values), variables, {
        keepWhenUnanswered: unavailableVariables,
        locked: Object.keys(lockedVariables),
      }),
    [coerceValues, fields, unavailableVariables, lockedVariables],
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

  const variableByFieldPath = useMemo(() => {
    const namespacePath = namespace ? resolveFieldPath([], namespace) : [];
    return Object.fromEntries(
      fieldsMetadata.map((field) => [
        resolveFieldName(namespacePath, field.variable, 'opaque'),
        field.variable,
      ]),
    );
  }, [fieldsMetadata, namespace]);

  const dynamicValueSources = useDynamicValueSources();
  const stageShowsDynamicValues = useStageShowsDynamicValues();
  const formVariables = useMemo(
    () => [
      ...precedingVariables,
      ...fieldsMetadata.map((field) => field.variable),
    ],
    [precedingVariables, fieldsMetadata],
  );

  const renderedFields = (
    <ProtocolFormFields
      fields={fieldsMetadata}
      unavailableVariables={unavailableVariables}
      lockedVariables={lockedVariables}
      initialValues={formInitialValues}
      autoFocus={autoFocus}
      entityId={currentEntityId}
      validationContext={validationContext}
      validationNetworkFor={validationNetworkFor}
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
        formSubject={
          subjectToStageSubject(stableSubject) ??
          stageValidationContext.stageSubject
        }
        stageSubject={stageValidationContext.stageSubject}
        entityId={currentEntityId}
        initialValues={formInitialValues}
        variables={formVariables}
        {...(newEntityAttributes !== undefined && { newEntityAttributes })}
        {...(labelNode !== undefined && { labelNode })}
        {...(isParticipant !== undefined && { isParticipant })}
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

  const fieldComponents: ReactNode = inFormScope(renderedFields);

  return {
    fieldComponents,
    /**
     * Puts other text about the form (an Ego Form's title) in the same scope
     * as its fields, so it shows the participant's answers as they are given.
     * Must be rendered inside the form's store.
     */
    withFormValues: inFormScope,
    coerceValues,
    toAttributePatch,
    componentByVariable,
    variableByFieldPath,
    passphraseNeeded,
    /**
     * The questions whose stored answer cannot be shown or changed yet (see
     * `useProtectedFormValues`), by variable.
     */
    locked: lockedVariables,
    /**
     * Whether a question is locked until the passphrase is entered. A modal
     * form offers the passphrase while it is, as the navigation's prompter
     * cannot be reached.
     */
    lockedForPassphrase,
  };
}
