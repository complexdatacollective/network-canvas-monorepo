import type {
  Conditions,
  ContextualValues,
  DynamicValueRole,
  Functions,
  LocalizedString,
  InterviewContextualAttribute,
  ValuesCodebook,
  ValuesVariable,
} from '@codaco/protocol-validation';
import { isUnanswered, readOwnProperty } from '@codaco/shared-consts';

import type { ConnectivityIndex } from './connectivity.ts';
import { isStoredEncrypted } from './encrypted.ts';
import type { NetworkIndex } from './networkIndex.ts';
import { variablesIn } from './owners.ts';
import type { ValueCache } from './valueCache.ts';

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
 * The contextual attributes of the interview that its host supplies: its ID, the
 * protocol's name, and its language, as a locale tag. Today's date is supplied
 * apart (`today`), because Years since reads it too. One that is left out reads
 * as missing.
 */
export type InterviewValues = Readonly<
  Partial<
    Record<Exclude<InterviewContextualAttribute, 'today'>, string | undefined>
  >
>;

/**
 * What values are read from at one place in an interview, or about one
 * synthetic participant: the attributes of each entity on screen by role, with
 * its entity type, the values that the interview itself knows, the codebook,
 * whose variables describe the attributes and whose dynamic attributes are
 * worked out, the label that the host shows for a node on screen in place of
 * its Label, the conditions and uses of functions that text and logic can
 * choose by, and the network that both read.
 *
 * A role with no attributes is not on screen, so a value about it reads as
 * missing; so does anything that a caller does not supply.
 */
export type LogicSources = Readonly<{
  /** The attributes of each entity on screen, the participant's under `ego`. */
  attributes: Readonly<
    Partial<Record<DynamicValueRole, Readonly<Record<string, unknown>>>>
  >;
  /** The id of each entity on screen that is saved in the network. */
  entityIds?: Readonly<Partial<Record<DynamicValueRole, string>>> | undefined;
  /**
   * How the network's nodes are connected: what rules about edges ask and
   * Number of edges counts.
   */
  connectivity?: ConnectivityIndex | undefined;
  /** What the interview itself knows, besides today's date. */
  interviewValues?: InterviewValues | undefined;
  /**
   * The contextual values that the place showing built-in wording supplies,
   * by the argument name the wording uses for each (see protocol-
   * validation's `contextual-values.ts`): the stage's node type, a number
   * of nodes, a family member's name. Only the wording that the place
   * shows reads them; codebook text never does.
   */
  contextual?: ContextualValues;
  /**
   * The Label of a node on screen as the host has already read it, by role:
   * decrypted where the node is, and with the answers of a form, or the words
   * that a Family Pedigree gives someone without a name, that are not saved
   * yet. Only the text and logic of the place that shows the node read it; the
   * codebook's definitions never do (`sourcesOfOwner`).
   */
  labelOverrides?: Readonly<Partial<Record<DynamicValueRole, string>>>;
  /** The conditions that logic can choose by, by id. */
  conditions?: Conditions | undefined;
  /** The uses of functions that text and rules here read, by id. */
  functions?: Functions | undefined;
  /**
   * Whose `conditions` and `functions` these are (`ReadOwner.key`). Absent,
   * they are the stage's. Their ids are unique only within their owner.
   */
  owner?: string | undefined;
  /**
   * Today's date, as `YYYY-MM-DD`: what Today's date and Years since read.
   * It is the same for everything that is shown together.
   */
  today?: string | undefined;
  /**
   * The values of dynamic attributes that are already worked out. Absent,
   * each reading works them out anew (`withValueCache`).
   */
  values?: ValueCache | undefined;
  /**
   * The network's nodes in order: what Existing order, Node number and Number
   * of nodes read.
   */
  networkIndex?: NetworkIndex | undefined;
  /**
   * The Node number of a node that is not in the network yet (a roster
   * item, by its place in the roster list), by role.
   */
  nodeNumbers?: Readonly<Partial<Record<DynamicValueRole, number>>>;
  /**
   * The entity type of each node and edge on screen, by role: the codebook
   * entity type whose variables describe its attributes (`variablesIn`), and
   * whose dynamic attributes and Label are read on it.
   */
  types?: Readonly<Partial<Record<DynamicValueRole, string>>>;
  /** The codebook, whose variables, dynamic attributes and Labels are read. */
  codebook?: ValuesCodebook | undefined;
  /**
   * The roles whose node text shows only by its label, so their attributes
   * read as missing: the nodes a census prompt is about, on a prompt about
   * several node types (`dynamicValueLabelOnlyRolesAt`).
   */
  labelOnlyRoles?: ReadonlySet<DynamicValueRole> | undefined;
  /**
   * How the host reads an attribute, for one that may be stored
   * encrypted. Absent, an attribute is the value that `attributes` gives,
   * and one that is stored encrypted (`isStoredEncrypted`) is an answer that
   * cannot be read.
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
 * What a value is, for showing it and for choosing cases by it: its type, and
 * its options where it has them. An attribute of the codebook and the
 * definition of a dynamic attribute both are one.
 * So is a node's type, whose options are node types and have no labels.
 */
export type ValueDescription = Readonly<{
  type: ValuesVariable['type'];
  options?:
    | readonly Readonly<{
        id?: unknown;
        value: unknown;
        label?: LocalizedString;
      }>[]
    | undefined;
}>;

/**
 * A value as it is read: missing, or present, with the raw value and what it
 * is (what describes an attribute, a dynamic attribute, a contextual attribute or
 * a function's result). Text shows it, rules compare it and exports write it. Text
 * shows a value by its `name` where it has one, and one marked `language` by the
 * name of the language. A value read from an encrypted attribute is
 * marked `encrypted`; while it is not decrypted, its value is undefined, but it
 * is still an answer.
 */
export type DynamicValueReading =
  | Readonly<{ missing: true }>
  | Readonly<{
      missing: false;
      value: unknown;
      variable?: ValueDescription;
      name?: string;
      language?: true;
      encrypted?: EncryptedReading;
    }>;

export const MISSING: DynamicValueReading = { missing: true };

/** `value` as a reading that nothing describes: missing where it is undefined. */
export const present = (value: unknown): DynamicValueReading =>
  value === undefined ? MISSING : { missing: false, value };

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
  const variable = readOwnProperty(variablesIn(role, sources), variableId);
  const stored: AttributeReading =
    sources.readAttribute?.(role, variableId) ??
    (isStoredEncrypted(value, variable)
      ? { kind: 'encrypted' }
      : { kind: 'value', value });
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
