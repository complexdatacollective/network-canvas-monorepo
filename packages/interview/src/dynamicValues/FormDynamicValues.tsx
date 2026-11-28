'use client';

import { type ReactNode, useMemo } from 'react';
import { useSelector } from 'react-redux';

import type { FieldValue } from '@codaco/fresco-ui/form/Field/types';
import {
  useFormHasValue,
  useFormValue,
} from '@codaco/fresco-ui/form/hooks/useFormValue';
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
} from '@codaco/shared-consts';

import { useNodeLabel } from '../interfaces/Anonymisation/useNodeLabel';
import { getCodebook } from '../store/modules/protocol';
import type { RootState } from '../store/store';
import { readOwnProperty, writeOwnProperty } from '../utils/ownProperty';
import { DynamicValueEntity } from './DynamicValueScope';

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
 * How an interface that shows its nodes by labels of its own (a Family
 * Pedigree's) names the node a form describes, given the node's attributes
 * as the form's answers leave them: every answer, categorical ones included.
 * `answered` says, by variable, whether the form holds an answer for it, so
 * that an answer typed to match what is stored can be told from the stored
 * value itself.
 */
export type LabelNode = (
  attributes: Readonly<Record<string, unknown>>,
  answered: Readonly<Record<string, boolean>>,
) => string;

/**
 * Puts the entity a form describes on screen for its fields' text, with the
 * participant's answers so far over what is stored: a caption can name an
 * answer given in an earlier field of the same form as soon as it is given,
 * or in a control the form's interface asks before its fields. A new entity
 * starts from the attributes it will be created with. A node is also on
 * screen by its label, which follows those answers too, as the node will
 * show it.
 *
 * Only a form about the stage's own subject, or a Network Composer node
 * entry's form (`describesOwnNode`), puts its entity on screen. Validation
 * lets a field show a value of the form's entity only then, and a form about
 * another type (a Network Composer edge type's form) gets only what follows. A form about a stored edge puts the two nodes it joins on
 * screen by their labels.
 *
 * An interface that shows the node by a label of its own passes `labelNode`,
 * so the form names the node as the interface shows it rather than by the
 * codebook's label rules.
 */
export function FormDynamicValues({
  formSubject,
  stageSubject,
  entityId,
  initialValues,
  variables,
  newEntityAttributes,
  coerce,
  labelNode,
  isParticipant,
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
   * The label of the node the form describes, in place of the codebook's
   * label rules (`useNodeLabel`). Ignored unless the form describes a node
   * of the stage's own subject.
   */
  labelNode?: LabelNode;
  /**
   * Whether the node the form describes is the participant, where an
   * interface draws the participant among the nodes it asks about (a Family
   * Pedigree's person form), so its fields' text can be worded for them.
   * Ignored unless the form describes a node of the stage's own subject.
   */
  isParticipant?: boolean;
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

  // The node as it will be saved, which a new one is not yet. It is labelled
  // by the codebook's rules only when the interface has no label of its own
  // for it: those rules would otherwise ask for the passphrase, or report a
  // name unreadable, for a label the form never shows.
  const liveNode = useMemo((): NcNode | undefined => {
    if (
      labelNode !== undefined ||
      liveAttributes === undefined ||
      formSubject?.entity !== 'node'
    ) {
      return undefined;
    }
    return {
      ...storedNode,
      [entityPrimaryKeyProperty]: entityId ?? '',
      type: formSubject.type,
      [entityAttributesProperty]: storableAttributes(liveAttributes),
    };
  }, [labelNode, liveAttributes, formSubject, storedNode, entityId]);
  const ruleLabel = useNodeLabel(liveNode);
  const ownLabel = useMemo(
    () =>
      labelNode === undefined ||
      liveAttributes === undefined ||
      formSubject?.entity !== 'node'
        ? undefined
        : labelNode(liveAttributes, answered),
    [labelNode, liveAttributes, answered, formSubject],
  );
  const nodeLabel = labelNode === undefined ? ruleLabel : ownLabel;
  const fromLabel = useNodeLabel(fromNode);
  const toLabel = useNodeLabel(toNode);

  const entities = useMemo(
    () => ({
      attributes:
        liveAttributes === undefined || formSubject == null
          ? {}
          : { [ROLES[formSubject.entity]]: liveAttributes },
      // A node or edge the form is adding is not in the network yet.
      ids:
        entityId === undefined || formSubject == null
          ? {}
          : { [ROLES[formSubject.entity]]: entityId },
      labels: {
        ...(nodeLabel !== undefined && { node: nodeLabel }),
        ...(fromLabel !== undefined && { edgeFrom: fromLabel }),
        ...(toLabel !== undefined && { edgeTo: toLabel }),
      },
      participants:
        isParticipant === undefined ||
        liveAttributes === undefined ||
        formSubject?.entity !== 'node'
          ? {}
          : { node: isParticipant },
      ...(ownNodeType !== undefined && {
        node: {
          type: ownNodeType,
          variables: ownNodeVariables ?? NO_VARIABLES,
        },
      }),
    }),
    [
      ownNodeType,
      ownNodeVariables,
      liveAttributes,
      formSubject,
      entityId,
      nodeLabel,
      fromLabel,
      toLabel,
      isParticipant,
    ],
  );

  return <DynamicValueEntity {...entities}>{children}</DynamicValueEntity>;
}
