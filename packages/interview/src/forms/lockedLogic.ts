import type { FormDocumentReading } from '@codaco/network-query';
import {
  attributesReadByFunction,
  type Conditions,
  type ContentLogic,
  type ContentNode,
  type ContentNodes,
  fieldIdsIn,
  type Functions,
  type Logic,
  logicReads,
  logicVersions,
  parseDynamicValueName,
  type Variable,
} from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

/**
 * What a form's logic is read with: the role of the entity that the form
 * describes, the variables of its entity type, and the conditions and
 * functions of the stage that the form is on.
 */
export type FormLogicPlace = Readonly<{
  role: 'ego' | 'node' | 'edge';
  variables: Readonly<Record<string, Variable>>;
  conditions?: Conditions | undefined;
  functions?: Functions | undefined;
}>;

/**
 * A form's document with its logic settled for the answers that are locked
 * (`settleLockedLogic`).
 */
export type SettledFormDocument = Readonly<{
  /**
   * The document, with each logic block that cannot be decided showing every
   * one of its versions.
   */
  reading: FormDocumentReading;
  /**
   * The ids of the fields inside a logic block that cannot be decided, at
   * any depth and in any of its versions. Each is a locked question.
   */
  undecided: ReadonlySet<string>;
}>;

const NO_FIELDS: ReadonlySet<string> = new Set();

/**
 * The variables of the form's entity that `logic` chooses by: those that
 * the rules of its conditions compare, those that the functions those rules
 * compare read (`attributesReadByFunction`), and the attribute whose answers
 * or number it reads, directly or through a function. An edge rule about a
 * node asks about the node's edges, not its answers, so it reads none.
 */
const variablesReadBy = (
  logic: ContentLogic,
  place: FormLogicPlace,
): ReadonlySet<string> => {
  const read = new Set<string>();
  const functions = place.functions ?? {};
  const variablesFor = (role: string) =>
    role === place.role ? [place.variables] : [];
  const readFunction = (functionId: string) => {
    for (const attribute of attributesReadByFunction(
      functionId,
      functions,
      variablesFor,
    )) {
      if (attribute.role === place.role) read.add(attribute.variableId);
    }
  };
  const readConditions = new Set<string>();
  const readCondition = (conditionId: string) => {
    if (readConditions.has(conditionId)) return;
    readConditions.add(conditionId);
    const condition =
      place.conditions === undefined
        ? undefined
        : readOwnProperty(place.conditions, conditionId);
    if (condition === undefined) return;
    for (const rule of condition.rules) {
      if (rule.type === 'function') {
        readFunction(rule.options.function);
        continue;
      }
      if (rule.type === 'participant') continue;
      const attribute =
        'attribute' in rule.options ? rule.options.attribute : undefined;
      if (typeof attribute !== 'string') continue;
      const about =
        rule.type === 'ego'
          ? 'ego'
          : rule.type === 'edge'
            ? condition.about === 'edge'
              ? 'edge'
              : undefined
            : condition.about;
      if (about === place.role) read.add(attribute);
    }
  };
  const { conditionIds, values } = logicReads(logic);
  conditionIds.forEach(readCondition);
  for (const { name } of values) {
    const parsed = parseDynamicValueName(name);
    if (parsed?.kind === 'attribute' && parsed.role === place.role) {
      read.add(parsed.variableId);
    } else if (parsed?.kind === 'function') {
      readFunction(parsed.id);
    } else if (parsed?.kind === 'condition') {
      readCondition(parsed.conditionId);
    }
  }
  return read;
};

/** `logic` with the content of each of its versions replaced by `map`'s. */
const mapVersions = <T>(logic: Logic<T>, map: (content: T) => T): Logic<T> => {
  switch (logic.kind) {
    case 'conditions':
      return {
        ...logic,
        versions: logic.versions.map((version) => ({
          ...version,
          content: map(version.content),
        })),
        otherwise: map(logic.otherwise),
      };
    case 'answers':
      return {
        ...logic,
        ...(logic.missing !== undefined && { missing: map(logic.missing) }),
        versions: logic.versions.map((version) => ({
          ...version,
          content: map(version.content),
        })),
        other: map(logic.other),
      };
    case 'number':
    default:
      return {
        ...logic,
        ...(logic.missing !== undefined && { missing: map(logic.missing) }),
        counted: {
          versions: logic.counted.versions.map((version) => ({
            ...version,
            content: map(version.content),
          })),
          other: map(logic.counted.other),
        },
      };
  }
};

/**
 * A form's document as the form shows it while some of the answers that its
 * logic reads are locked (see `useProtectedFormValues`).
 *
 * Logic that reads a locked answer cannot be decided: the answer may be
 * anything, and the form leaves it out. So nothing that such logic shows or
 * hides may change. A logic block that reads a locked answer, through its
 * conditions, the functions they compare or the value it chooses by, even
 * beside answers that are not locked, shows every one of its versions, and
 * every field inside it, at any depth and in any version, is a locked
 * question (`undecided`): shown as a locked answer, never checked, and never
 * set or cleared when the form is saved. The answer to such a question is
 * locked in turn, so logic that reads it cannot be decided either.
 *
 * `lockedVariables` are the answers that the form shows as locked: its own
 * questions (`useProtectedFormValues`) and the controls that its interface
 * shows before them (Family Pedigree's name). Only these count, because the
 * form leaves them out, so its logic would read them as unanswered. Any other
 * encrypted answer that logic reads, such as one given on an earlier stage,
 * or the participant's answer read on a node's form, is read as it is
 * stored. That can be decided: the schema lets logic ask only whether an
 * encrypted answer exists, and stored ciphertext is an answer even before it
 * is decrypted.
 *
 * Every reader of a form's logic in the interview reads the settled
 * document: what the form shows (`ContentDocument`), which of its fields are
 * shown (`formShownFields`), and which answers a submission changes. With no
 * locked answer, the document is returned as it is.
 */
export function settleLockedLogic(
  reading: FormDocumentReading,
  place: FormLogicPlace,
  lockedVariables: Iterable<string>,
): SettledFormDocument {
  const locked = new Set(lockedVariables);
  if (locked.size === 0) return { reading, undecided: NO_FIELDS };

  const reads = new Map<ContentLogic, ReadonlySet<string>>();
  const undecidable = (logic: ContentLogic) => {
    let read = reads.get(logic);
    if (read === undefined) {
      read = variablesReadBy(logic, place);
      reads.set(logic, read);
    }
    return [...read].some((variable) => locked.has(variable));
  };
  const fieldsInUndecidable = (nodes: ContentNodes, into: Set<string>) => {
    for (const node of nodes) {
      if (node.kind !== 'logic') continue;
      if (undecidable(node.logic)) {
        for (const fieldId of fieldIdsIn([node])) into.add(fieldId);
        continue;
      }
      for (const { content } of logicVersions(node.logic)) {
        fieldsInUndecidable(content, into);
      }
    }
  };

  // Locking a question can make more logic undecidable, so this is read
  // again until no more questions are locked. It only ever adds questions,
  // so it stops.
  let undecided: ReadonlySet<string> = NO_FIELDS;
  for (;;) {
    const next = new Set<string>();
    fieldsInUndecidable(reading.nodes, next);
    if (next.size === undecided.size) break;
    undecided = next;
    for (const fieldId of next) {
      const variable = reading.fieldVariables.get(fieldId);
      if (variable !== undefined) locked.add(variable);
    }
  }
  if (undecided.size === 0) return { reading, undecided };

  // Logic with no conditions chooses nothing, and shows its `otherwise`
  // content: here, every version of the logic it stands for, in order.
  const settle = (nodes: ContentNodes): ContentNodes =>
    nodes.map((node): ContentNode => {
      if (node.kind !== 'logic') return node;
      if (!undecidable(node.logic)) {
        return { ...node, logic: mapVersions(node.logic, settle) };
      }
      return {
        ...node,
        logic: {
          kind: 'conditions',
          versions: [],
          otherwise: logicVersions(node.logic).flatMap(({ content }) =>
            settle(content),
          ),
        },
      };
    });
  return { reading: { ...reading, nodes: settle(reading.nodes) }, undecided };
}
