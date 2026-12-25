'use client';

import { type ReactNode, useMemo } from 'react';
import { useSelector } from 'react-redux';

import type { FieldValue } from '@codaco/fresco-ui/form/Field/types';
import {
  useFormHasValue,
  useFormValue,
} from '@codaco/fresco-ui/form/hooks/useFormValue';
import {
  type FormDocumentReading,
  formShownFields,
} from '@codaco/network-query';
import type {
  DynamicValueRole,
  ResolvedSubject,
  Variable,
} from '@codaco/protocol-validation';
import {
  edgeSourceProperty,
  edgeTargetProperty,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
  type VariableValue,
  VariableValueSchema,
  readOwnProperty,
  writeOwnProperty,
} from '@codaco/shared-consts';

import { useNodeLabel } from '../interfaces/Anonymisation/useNodeLabel';
import { getNetworkIndex } from '../selectors/networkIndex';
import { getCodebook } from '../store/modules/protocol';
import type { RootState } from '../store/store';
import { useDrawnNetwork } from './drawnNetwork';
import {
  DynamicValueEntity,
  useDynamicValueSources,
  withDynamicValueEntities,
} from './DynamicValueScope';

const NO_ATTRIBUTES: Readonly<Record<string, unknown>> = {};
const NO_VARIABLES: Readonly<Record<string, Variable>> = {};

/**
 * The answers as a node stores them: every value a node attribute can hold.
 * A node type's own label can show or test any of its attributes (a Toggle's
 * answer, the options chosen for a categorical one), so none of them is
 * dropped; only what no node could store, such as an answer still empty, is.
 */
const storableAttributes = (
  attributes: Readonly<Record<string, unknown>>,
): Record<string, VariableValue> => {
  const stored: Record<string, VariableValue> = {};
  for (const [name, value] of Object.entries(attributes)) {
    const parsed = VariableValueSchema.safeParse(value);
    // Written as its own property: an attribute stored from a roster is
    // keyed by its column's heading, which may be `__proto__`.
    if (parsed.success) writeOwnProperty(stored, name, parsed.data);
  }
  return stored;
};

const nodeWithId = (state: RootState, id: string | undefined) =>
  id === undefined
    ? undefined
    : state.session.network?.nodes.find(
        (node) => node[entityPrimaryKeyProperty] === id,
      );

const ROLES: Readonly<Record<ResolvedSubject['entity'], DynamicValueRole>> = {
  ego: 'ego',
  node: 'node',
  edge: 'edge',
};

/**
 * Fills in the answers that the interface works out for the node a form
 * describes (the words a Family Pedigree gives someone without a name), for
 * the node's Label only. The form's own text and logic read the answers as they
 * are given, so that logic asking whether the person has a name finds none.
 *
 * It is given the node's attributes as the form's answers leave them.
 * `answered` says, by variable, whether the form holds an answer for it, so
 * that an answer typed to match what is stored can be told from the stored
 * value itself.
 */
export type CompleteForLabel = (
  attributes: Readonly<Record<string, unknown>>,
  answered: Readonly<Record<string, boolean>>,
) => Readonly<Record<string, unknown>>;

/**
 * Puts the entity a form describes on screen for its fields' text, with the
 * participant's answers so far over what is stored: a caption can name an
 * answer given in an earlier field of the same form as soon as it is given,
 * or in a control the form's interface asks before its fields. A new entity
 * starts from the attributes it will be created with. A node is also on
 * screen by its label, which follows those answers too, as the node will
 * show it, and by its type, whose dynamic attributes its text can show.
 *
 * Only a form about the stage's own subject, or a Network Composer node
 * entry's form (`describesOwnNode`), puts its entity on screen. Validation
 * lets a field show a value of the form's entity only then, and a form about
 * another type (a Network Composer edge type's form) gets only what follows. A form about a stored edge puts the two nodes it joins on
 * screen by their labels.
 *
 * An interface that saves answers of its own for the node, besides the form's,
 * passes `completeForLabel`, so that the node's Label shows them as it will
 * once they are saved.
 *
 * A form with a document (`document`) shows only the fields that its logic
 * shows, and an answer to a field that logic hides is never read: not an
 * answer given before the field was hidden, which the form keeps in case it
 * is shown again, nor one that is stored (`formShownFields`). Its text, its
 * logic, the fields shown and the node's label (and the label's own
 * wording) all read the entity without those answers, as submitting saves
 * it, so an answer to a hidden field is never shown and can never show
 * another field.
 */
export function FormDynamicValues({
  formSubject,
  stageSubject,
  entityId,
  initialValues,
  variables,
  newEntityAttributes,
  coerce,
  completeForLabel,
  document,
  describesOwnNode = false,
  children,
}: {
  formSubject: ResolvedSubject | null | undefined;
  /** Absent where the form is not on a stage. */
  stageSubject: ResolvedSubject | null | undefined;
  /** The node or edge the form edits, when it edits a stored one. */
  entityId: string | undefined;
  initialValues: Readonly<Record<string, FieldValue>> | undefined;
  /**
   * The variables the form writes: its fields', and those of any control
   * its interface asks before them.
   */
  variables: readonly string[];
  /**
   * What a new entity is created with besides the form's answers (a Name
   * Generator prompt's additional attributes). Ignored for a stored one.
   */
  newEntityAttributes?: Readonly<Record<string, unknown>>;
  /** Turns raw answers into stored values, as submitting does. */
  coerce: (values: Record<string, FieldValue>) => Record<string, FieldValue>;
  /**
   * The answers that the interface works out for the node the form describes,
   * for its Label only. Ignored unless the form describes a node of the
   * stage's own subject.
   */
  completeForLabel?: CompleteForLabel;
  /**
   * The form's document in the language shown, with the variable of each
   * field that it places, for a form whose fields its logic shows.
   */
  document?: FormDocumentReading;
  /**
   * Whether a node form describes its own node although that node is not of
   * the stage's subject: a Network Composer node entry's form, whose fields
   * can show the node's label and its own type's attributes.
   */
  describesOwnNode?: boolean;
  children: ReactNode;
}) {
  const ownNodeType =
    describesOwnNode && formSubject?.entity === 'node'
      ? formSubject.type
      : undefined;
  const describesStageSubject =
    ownNodeType !== undefined ||
    (formSubject != null &&
      stageSubject != null &&
      formSubject.entity === stageSubject.entity &&
      (formSubject.entity === 'ego' ||
        (stageSubject.entity !== 'ego' &&
          formSubject.type === stageSubject.type)));
  const ownNodeVariables = useSelector((state: RootState) =>
    ownNodeType === undefined
      ? undefined
      : getCodebook(state)?.node?.[ownNodeType]?.variables,
  );
  // The node's own type and its variables, which its text and logic read in
  // place of the stage subject's.
  const ownNode = useMemo(
    () =>
      ownNodeType === undefined
        ? undefined
        : { type: ownNodeType, variables: ownNodeVariables ?? NO_VARIABLES },
    [ownNodeType, ownNodeVariables],
  );

  const storedNode = useSelector((state: RootState) =>
    formSubject?.entity === 'node' ? nodeWithId(state, entityId) : undefined,
  );
  const storedEdge = useSelector((state: RootState): NcEdge | undefined =>
    formSubject?.entity === 'edge' && entityId !== undefined
      ? state.session.network?.edges.find(
          (edge) => edge[entityPrimaryKeyProperty] === entityId,
        )
      : undefined,
  );
  const storedEgo = useSelector((state: RootState) =>
    formSubject?.entity === 'ego'
      ? state.session.network?.ego?.[entityAttributesProperty]
      : undefined,
  );
  const stored =
    (formSubject?.entity === 'ego'
      ? storedEgo
      : (storedNode ?? storedEdge)?.[entityAttributesProperty]) ??
    NO_ATTRIBUTES;
  const fromNode = useSelector((state: RootState) =>
    nodeWithId(state, storedEdge?.[edgeSourceProperty]),
  );
  const toNode = useSelector((state: RootState) =>
    nodeWithId(state, storedEdge?.[edgeTargetProperty]),
  );
  const live = useFormValue(variables, 'opaque');
  const answered = useFormHasValue(variables, 'opaque');

  const liveAttributes = useMemo(() => {
    if (!describesStageSubject || formSubject == null) return undefined;
    // The stored attributes can be keyed by a roster column's heading, which
    // may be `__proto__`, so every key is written as the record's own.
    const merged: Record<string, unknown> = {
      ...(entityId === undefined ? newEntityAttributes : undefined),
      ...stored,
      ...initialValues,
    };
    const answers: Record<string, FieldValue> = {};
    const cleared: string[] = [];
    for (const variable of variables) {
      if (readOwnProperty(answered, variable) !== true) continue;
      const answer = readOwnProperty(live, variable);
      if (answer === undefined) cleared.push(variable);
      else writeOwnProperty(answers, variable, answer);
    }
    for (const [variable, value] of Object.entries(coerce(answers))) {
      writeOwnProperty(merged, variable, value);
    }
    // An answer the participant has emptied is missing, not what is stored.
    for (const variable of cleared) {
      writeOwnProperty(merged, variable, undefined);
    }
    return merged;
  }, [
    describesStageSubject,
    formSubject,
    stored,
    entityId,
    newEntityAttributes,
    initialValues,
    variables,
    live,
    answered,
    coerce,
  ]);

  const role = formSubject == null ? undefined : ROLES[formSubject.entity];
  // A node or edge the form is adding is not in the network yet, unless the
  // stage draws the node before it is saved.
  const drawn = useDrawnNetwork();
  const networkId =
    entityId ?? (formSubject?.entity === 'node' ? drawn?.addedId : undefined);
  // The nodes that an edge connects are on screen with it, as its First
  // node and Second node.
  const fromId = fromNode?.[entityPrimaryKeyProperty];
  const toId = toNode?.[entityPrimaryKeyProperty];
  const ids = useMemo(
    () => ({
      ...(networkId !== undefined &&
        role !== undefined && { [role]: networkId }),
      ...(fromId !== undefined && { edgeFrom: fromId }),
      ...(toId !== undefined && { edgeTo: toId }),
    }),
    [networkId, role, fromId, toId],
  );
  const fromAttributes = fromNode?.[entityAttributesProperty];
  const toAttributes = toNode?.[entityAttributesProperty];
  const endAttributes = useMemo(
    () => ({
      ...(fromAttributes !== undefined && { edgeFrom: fromAttributes }),
      ...(toAttributes !== undefined && { edgeTo: toAttributes }),
    }),
    [fromAttributes, toAttributes],
  );
  // The ends of an edge are nodes of any type, whose attributes and dynamic
  // attributes their types describe.
  const fromType = fromNode?.type;
  const toType = toNode?.type;
  const endTypes = useMemo(
    () => ({
      ...(fromType !== undefined && { edgeFrom: fromType }),
      ...(toType !== undefined && { edgeTo: toType }),
    }),
    [fromType, toType],
  );
  const fromLabel = useNodeLabel(fromNode);
  const toLabel = useNodeLabel(toNode);

  // A node the form is adding has the next Node number of its type, as it
  // will have once it is saved. Only the form's own node is on screen with
  // it (`liveAttributes`), the node of a Family Pedigree person form
  // included.
  const newNodeNumber = useSelector((state: RootState) =>
    entityId === undefined && formSubject?.entity === 'node'
      ? (drawn?.network.positionOf(drawn.addedId) ??
        getNetworkIndex(state).countOf(formSubject.type) + 1)
      : undefined,
  );
  // Each entity's type, so that its text shows its type's dynamic
  // attributes.
  const types = useMemo(
    () => ({
      ...(liveAttributes !== undefined &&
        role !== undefined &&
        formSubject != null &&
        formSubject.entity !== 'ego' && { [role]: formSubject.type }),
      ...endTypes,
    }),
    [liveAttributes, role, formSubject, endTypes],
  );
  const nodeNumbers = useMemo(
    () =>
      newNodeNumber === undefined ||
      liveAttributes === undefined ||
      formSubject?.entity !== 'node'
        ? {}
        : { node: newNodeNumber },
    [newNodeNumber, liveAttributes, formSubject],
  );

  // The entity as the form shows it: without the answers of the fields that
  // logic hides, which submitting clears. Logic reads the entity this way
  // (`formShownFields`), and so does everything below that is worked out
  // from the answers: the values its text shows, and the node's label.
  //
  // The node's label is worked out from these answers, so logic cannot be
  // given it first: `formShownFields` gives logic the labels of the form's
  // nodes, and today's date, as present, as it does for every reader of a
  // form's logic.
  const parentSources = useDynamicValueSources();
  const shown = useMemo(() => {
    if (
      document === undefined ||
      parentSources === null ||
      liveAttributes === undefined ||
      role === undefined
    ) {
      return undefined;
    }
    return formShownFields(
      document,
      // The entities as the form's document is rendered with them below,
      // but for their labels, which follow from what is shown.
      withDynamicValueEntities(parentSources, {
        attributes: { ...endAttributes, [role]: liveAttributes },
        ids,
        types,
        nodeNumbers,
        node: ownNode,
      }),
      role,
    );
  }, [
    document,
    parentSources,
    liveAttributes,
    endAttributes,
    role,
    ids,
    types,
    nodeNumbers,
    ownNode,
  ]);
  const shownAttributes = shown?.attributes ?? liveAttributes;
  // A question that logic hides has no answer, whatever is stored or was
  // typed before it was hidden: the form decides it, as it does an answer.
  const shownAnswered = useMemo(() => {
    if (shown === undefined || document === undefined) return answered;
    const showing = new Set(shown.shown);
    const decided: Record<string, boolean> = { ...answered };
    for (const [fieldId, variable] of document.fieldVariables) {
      if (!showing.has(fieldId)) writeOwnProperty(decided, variable, true);
    }
    return decided;
  }, [shown, document, answered]);

  // The node as its Label reads it: as it will be saved, which a new one is not
  // yet.
  const liveNode = useMemo((): NcNode | undefined => {
    if (shownAttributes === undefined || formSubject?.entity !== 'node') {
      return undefined;
    }
    return {
      ...storedNode,
      [entityPrimaryKeyProperty]: networkId ?? '',
      type: formSubject.type,
      [entityAttributesProperty]: storableAttributes(
        completeForLabel?.(shownAttributes, shownAnswered) ?? shownAttributes,
      ),
    };
  }, [
    completeForLabel,
    shownAttributes,
    shownAnswered,
    formSubject,
    storedNode,
    networkId,
  ]);
  const nodeLabel = useNodeLabel(liveNode, {
    ...(newNodeNumber !== undefined && { nodeNumber: newNodeNumber }),
  });

  const entities = useMemo(
    () => ({
      attributes:
        shownAttributes === undefined || role === undefined
          ? endAttributes
          : { ...endAttributes, [role]: shownAttributes },
      ids,
      types,
      nodeNumbers,
      labels: {
        ...(nodeLabel !== undefined && { node: nodeLabel }),
        ...(fromLabel !== undefined && { edgeFrom: fromLabel }),
        ...(toLabel !== undefined && { edgeTo: toLabel }),
      },
      node: ownNode,
    }),
    [
      shownAttributes,
      endAttributes,
      role,
      ids,
      types,
      nodeNumbers,
      nodeLabel,
      fromLabel,
      toLabel,
      ownNode,
    ],
  );

  return <DynamicValueEntity {...entities}>{children}</DynamicValueEntity>;
}
