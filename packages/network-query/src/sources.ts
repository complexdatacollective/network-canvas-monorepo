import type {
  Codebook,
  Conditions,
  ContextualValues,
  DynamicValueRole,
  Functions,
  IntrinsicDynamicValue,
  Variable,
} from '@codaco/protocol-validation';
import { isUnanswered, readOwnProperty } from '@codaco/shared-consts';

import type { ConnectivityIndex } from './connectivity.ts';
import type { NetworkIndex } from './networkIndex.ts';

/**
 * What a condition is asked of, where its text is shown: the attributes of
 * each entity on screen by role (the participant's under `ego`), the id of
 * each one that is saved in the network, the node type the node roles are
 * of, and how the network's nodes are connected.
 */
export type ConditionSubjects = Readonly<{
  attributes: Readonly<
    Partial<Record<DynamicValueRole, Readonly<Record<string, unknown>>>>
  >;
  entityIds?: Readonly<Partial<Record<DynamicValueRole, string>>> | undefined;
  nodeType?: string | undefined;
  connectivity?: ConnectivityIndex | undefined;
}>;

/**
 * An attribute as its host stores it: a value, or a value that is stored
 * encrypted, with its plaintext where the host has decrypted it. Where it has
 * not, `decrypt` asks the host to decrypt it (or to report that it can never
 * be read). Reading an attribute never asks: logic chooses by whether an
 * encrypted attribute has an answer, which needs no plaintext, so only text
 * that shows the answer asks for it (`encryptionOf`).
 */
export type AttributeReading =
  | Readonly<{ kind: 'value'; value: unknown }>
  | Readonly<{
      kind: 'encrypted';
      plaintext?: string | undefined;
      decrypt?: () => void;
    }>;

/**
 * What logic can read at one place in an interview, or about one synthetic
 * participant: the attributes of each entity on screen by role, with the
 * codebook variables that describe them, the values that the interview itself
 * knows, the label that the host shows for a node on screen in place of its
 * Label, and the conditions and uses of
 * functions that logic can choose by, with what they are asked of (see
 * `ConditionSubjects`).
 *
 * A role with no attributes is not on screen, so a value about it reads as
 * missing; so does anything that a caller does not supply.
 */
export type LogicSources = ConditionSubjects &
  Readonly<{
    intrinsics?: Readonly<Partial<Record<IntrinsicDynamicValue, unknown>>>;
    /**
     * The contextual values that the place showing built-in wording supplies,
     * by the argument name the wording uses for each (see protocol-
     * validation's `contextual-values.ts`): the stage's node type, a number
     * of nodes, a family member's name. Only the wording that the place
     * shows reads them; codebook text never does.
     */
    contextual?: ContextualValues;
    /**
     * The label that the host shows for a node on screen in place of its
     * codebook Label, by role: the Family Pedigree's person form names a
     * person who is not added yet, and the participant as "You". Only the
     * text and logic of the place that shows the node read it; codebook text
     * (a node type's Label and dynamic attributes) never does, and reads the
     * node type's own Label.
     */
    labelOverrides?: Readonly<Partial<Record<DynamicValueRole, string>>>;
    /**
     * Whether each node on screen that may be the participant is. A node
     * on screen whose role has no entry is not the participant: the rule
     * "is the participant" is false of it, and "is not the participant"
     * true. Only the text and logic of the place that shows the node read
     * it; codebook text never does.
     */
    participants?: Readonly<Partial<Record<DynamicValueRole, boolean>>>;
    /** The conditions that logic can choose by, by id. */
    conditions?: Conditions | undefined;
    /**
     * Conditions already judged, by id, for a caller that judges them itself
     * (a node's label, which follows each one closely). A condition without
     * an entry is judged from `conditions`.
     */
    conditionFacts?: Readonly<Record<string, boolean>>;
    variablesFor?: (
      role: DynamicValueRole,
    ) => Readonly<Record<string, Variable>> | undefined;
    /** The uses of functions that text and rules here read, by id. */
    functions?: Functions | undefined;
    /** The network's nodes in order: what Node number and Number of nodes read. */
    network?: NetworkIndex | undefined;
    /**
     * The Node number of a node that is not in the network yet (a roster
     * item, by its place in the roster list), by role.
     */
    nodeNumbers?: Readonly<Partial<Record<DynamicValueRole, number>>>;
    /**
     * The entity type of each node and edge on screen, by role: which
     * codebook entity type's dynamic attributes and Label text reads on it.
     */
    types?: Readonly<Partial<Record<DynamicValueRole, string>>>;
    /** The codebook, whose entity types' dynamic attributes text shows. */
    codebook?: Codebook | undefined;
    /**
     * The roles whose node text shows only by its label, so their attributes
     * read as missing: the nodes a census prompt is about, on a prompt about
     * several node types (`dynamicValueLabelOnlyRolesAt`).
     */
    labelOnlyRoles?: ReadonlySet<DynamicValueRole> | undefined;
    /**
     * How the host reads an attribute, for one that may be stored
     * encrypted. Absent, an attribute is the value that `attributes` gives.
     * It is asked only about an attribute that `attributes` stores an answer
     * for (the ciphertext, for an encrypted one), so an encrypted attribute
     * that was never answered stays missing.
     */
    readAttribute?: (
      role: DynamicValueRole,
      variableId: string,
    ) => AttributeReading;
  }>;

/**
 * An encrypted attribute whose plaintext a reading still needs: its id, and
 * how its host asks for it to be decrypted (`AttributeReading`'s `decrypt`).
 */
export type LockedAttribute = Readonly<{
  variableId: string;
  decrypt?: () => void;
}>;

/**
 * Where a reading comes from an encrypted attribute: the attributes whose
 * plaintext it still needs. Empty once each is decrypted, when the reading's
 * value is read from the plaintext.
 */
export type EncryptedReading = Readonly<{
  waitingFor: readonly LockedAttribute[];
}>;

/**
 * A value as it is read: missing, or present, with the raw value and what it
 * is (the codebook variable of an attribute; the intrinsic of a value that
 * the interview knows). A value read from an encrypted attribute is marked
 * `encrypted`; while it is not decrypted, its value is undefined, but it is
 * still an answer.
 */
export type DynamicValueReading =
  | Readonly<{ missing: true }>
  | Readonly<{
      missing: false;
      value: unknown;
      variable?: Variable;
      intrinsic?: IntrinsicDynamicValue;
      encrypted?: EncryptedReading;
    }>;

export const MISSING: DynamicValueReading = { missing: true };

/** Whether a reading still needs the plaintext of an encrypted attribute. */
export const isLocked = (reading: DynamicValueReading): boolean =>
  !reading.missing && (reading.encrypted?.waitingFor.length ?? 0) > 0;

/**
 * The attribute `variableId` of the entity in `role`, as the host reads it
 * (`readAttribute`), with its codebook variable. Missing when the role is not
 * on screen and when the attribute that `attributes` stores is unanswered
 * (`isUnanswered`); an encrypted attribute is an answer, even before it is
 * decrypted.
 */
export const readAttributeOf = (
  sources: LogicSources,
  role: DynamicValueRole,
  variableId: string,
): DynamicValueReading => {
  // A node whose text shows only its label has no attributes to read.
  if (sources.labelOnlyRoles?.has(role) === true) return MISSING;
  // An entity's attributes can be keyed by a roster column's heading as
  // well as by variable ids, so only an own value counts.
  const attributes = sources.attributes[role];
  if (attributes === undefined) return MISSING;
  const value = readOwnProperty(attributes, variableId);
  if (isUnanswered(value)) return MISSING;
  const stored: AttributeReading = sources.readAttribute?.(
    role,
    variableId,
  ) ?? { kind: 'value', value };
  const variables = sources.variablesFor?.(role);
  const variable =
    variables === undefined
      ? undefined
      : readOwnProperty(variables, variableId);
  const described = variable === undefined ? {} : { variable };
  if (stored.kind === 'encrypted') {
    const { plaintext, decrypt } = stored;
    return {
      missing: false,
      value: plaintext,
      ...described,
      encrypted: {
        waitingFor:
          plaintext === undefined
            ? [{ variableId, ...(decrypt !== undefined && { decrypt }) }]
            : [],
      },
    };
  }
  return isUnanswered(stored.value)
    ? MISSING
    : { missing: false, value: stored.value, ...described };
};
