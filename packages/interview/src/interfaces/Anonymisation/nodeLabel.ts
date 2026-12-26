import {
  type AttributeReading,
  type ConnectivityIndex,
  type DynamicValueFormatters,
  evaluateNodeLabel,
  type InterviewValues,
  type NetworkIndex,
  type ValueCache,
} from '@codaco/network-query';
import type { Codebook, LocaleTag } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  type NcNode,
  readOwnProperty,
} from '@codaco/shared-consts';

import { plainSentenceOf } from '../../dynamicValues/resolveDynamicText';
import {
  type EncryptedValue,
  type OutcomeOf,
  readEncryptedAttribute,
  type StoredEncryptedAttribute,
  type UnreadableReason,
} from './decryptionScope';

/**
 * How screen-reader text names a node whose Label is blank: on its own (an
 * accessible name), and inside a sentence. Screen-reader text stays English.
 */
export const NAMELESS_NODE = 'Item without a name';
export const NAMELESS_NODE_IN_SENTENCE = 'this item';

/** What a node's Label is read with, besides the node. */
export type NodeLabelContext = Readonly<{
  codebook: Codebook | undefined;
  /** The language the Label is read in. */
  locale: LocaleTag;
  /** How values are written; `encryptedValue` gives the lock. */
  formatters: DynamicValueFormatters;
  /** What an answer that can never be read shows. */
  unavailable: string;
  networkIndex: NetworkIndex | undefined;
  connectivity: ConnectivityIndex | undefined;
  /** The outcome of decrypting each encrypted answer, as far as it is known. */
  outcomeOf: OutcomeOf;
  /** Today's date (`YYYY-MM-DD`), for a Label that reads it. */
  today: string;
  /** The interview's ID and the protocol's name, for a Label that reads them. */
  interviewValues: InterviewValues;
  /**
   * The values of dynamic attributes that are already worked out, for a
   * reader of many Labels of this network on this date.
   */
  values?: ValueCache;
}>;

export type NodeLabelOptions = Readonly<{
  /**
   * The Node number of a node that is not in the network yet: a roster item,
   * by its place in the roster list, or a node a form is adding.
   */
  nodeNumber?: number;
}>;

/** A node's Label as it is shown, with what showing it still needs. */
export type NodeLabelOutcome = Readonly<{
  /** The Label as one line of text; empty where it comes out blank. */
  text: string;
  /** Whether it shows the answer of an encrypted attribute. */
  showsEncrypted: boolean;
  /**
   * The encrypted answers it shows whose decryption has no outcome yet: it
   * shows the lock in their place until they are decrypted.
   */
  pending: readonly EncryptedValue[];
  /** Why each encrypted answer it shows that can never be read cannot be. */
  unreadable: readonly UnreadableReason[];
}>;

const NO_CODEBOOK: Codebook = {};

/**
 * The Label of `node`, its type's (`evaluateNodeLabel`), as it is shown: an
 * encrypted answer it shows is its plaintext once it has decrypted readable,
 * and never anything derived from it otherwise, so the lock while it is
 * locked or still decrypting, and `unavailable` where it can never be read.
 * First letters and Initials are taken from the plaintext.
 *
 * Which words the Label's conditional text chooses never waits for decryption:
 * an encrypted answer is an answer. Only the answers that the chosen words
 * show are decrypted (`pending`).
 */
export function readNodeLabel(
  node: NcNode,
  context: NodeLabelContext,
  { nodeNumber }: NodeLabelOptions = {},
): NodeLabelOutcome {
  const codebook = context.codebook ?? NO_CODEBOOK;
  const definition = readOwnProperty(codebook.node, node.type);
  const variables = definition?.variables ?? {};
  const attributes = node[entityAttributesProperty];
  // Read as `readEncryptedAttribute` reads them: a value stored encrypted
  // under a variable the codebook no longer encrypts is still decrypted.
  const stored = new Map<string, StoredEncryptedAttribute>();
  const readAttribute = (
    _role: 'node',
    variableId: string,
  ): AttributeReading => {
    const encrypted = readEncryptedAttribute(node, variableId, variables);
    if (encrypted === undefined) {
      return { kind: 'value', value: readOwnProperty(attributes, variableId) };
    }
    stored.set(variableId, encrypted);
    if (encrypted.status === 'unreadable') return { kind: 'encrypted' };
    const outcome = context.outcomeOf(encrypted.value);
    return {
      kind: 'encrypted',
      plaintext: outcome?.readable === true ? outcome.plaintext : undefined,
    };
  };
  const evaluate = (formatters: DynamicValueFormatters) =>
    evaluateNodeLabel({
      node,
      codebook,
      locale: context.locale,
      formatters,
      networkIndex: context.networkIndex,
      connectivity: context.connectivity,
      readAttribute,
      today: context.today,
      interviewValues: context.interviewValues,
      values: context.values,
      // Each value is bidi-isolated, as in any text the interview shows as
      // one string, so that a Latin name keeps its place in an Arabic Label.
      wordsOf: (parts) => plainSentenceOf(parts, context.locale),
      ...(nodeNumber !== undefined && { nodeNumber }),
    });

  const reading = evaluate(context.formatters);
  const pending: EncryptedValue[] = [];
  const unreadable: UnreadableReason[] = [];
  for (const variableId of reading.waitingFor) {
    const source = stored.get(variableId);
    if (source === undefined) continue;
    if (source.status === 'unreadable') {
      unreadable.push(source.reason);
      continue;
    }
    const outcome = context.outcomeOf(source.value);
    if (outcome === undefined) pending.push(source.value);
    else if (!outcome.readable) unreadable.push('decryption-failed');
  }
  // An answer that can never be read shows as unavailable rather than
  // locked, since no passphrase will open it.
  const text =
    unreadable.length === 0
      ? reading.text
      : evaluate({
          ...context.formatters,
          encryptedValue: () => context.unavailable,
        }).text;
  return { text, showsEncrypted: reading.showsEncrypted, pending, unreadable };
}
