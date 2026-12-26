import { isRecord } from '@codaco/shared-consts';

import {
  attributeIdNamed,
  optionIdFromCaseKey,
  type ParsedDynamicValuePath,
  parseDynamicValueName,
} from '../schemas/9/dynamic-values.ts';
// The protocol's structure, imported from its own module rather than through
// the schema index, which imports this package's validators.
import { ProtocolStructureSchema } from '../schemas/9/protocol-structure.ts';
import { setValueAt, valueAt } from '../utils/protocolObjectIdRewrite.ts';
import {
  isAttributeHit,
  isDynamicAttributeHit,
  walkSchemaReferences,
} from '../utils/schemaReferenceWalk.ts';
import { codebookOwnersIn } from '../utils/textOwners.ts';
import {
  flatMapMessageNodes,
  type MessageNode,
  messageStructure,
  printMessageStructure,
} from './messageStructure.ts';

/**
 * `nodes` without the versions that a select on a value that `isChosenBy`
 * accepts gives an option in `optionIds`, at any depth.
 */
const withoutOptionVersions = (
  nodes: readonly MessageNode[],
  isChosenBy: (value: ParsedDynamicValuePath) => boolean,
  optionIds: ReadonlySet<string>,
): MessageNode[] =>
  flatMapMessageNodes(nodes, (node) => {
    if (node.kind !== 'switch' || node.type !== 'select') return [node];
    const parsed = parseDynamicValueName(node.argument);
    if (parsed === undefined || !isChosenBy(parsed)) return [node];
    const versions = node.versions.filter(({ key }) => {
      const optionId = optionIdFromCaseKey(key);
      return optionId === undefined || !optionIds.has(optionId);
    });
    return [{ ...node, versions }];
  });

/** `message` rewritten by `withoutOptionVersions`, or as it is if it cannot be read. */
const messageWithoutOptionVersions = (
  message: string,
  isChosenBy: (value: ParsedDynamicValuePath) => boolean,
  optionIds: ReadonlySet<string>,
): string => {
  const structure = messageStructure(message);
  return 'nodes' in structure
    ? printMessageStructure(
        withoutOptionVersions(structure.nodes, isChosenBy, optionIds),
      )
    : message;
};

/**
 * One translation without the versions that its choices by a node's type give the
 * node type `typeId`, for a host that deletes the type
 * (`collectEntityTypeReferences` finds the translations). As with an option, a
 * choice left with only its `other` version is kept.
 */
export const messageWithoutNodeTypeVersions = (
  message: string,
  typeId: string,
): string =>
  messageWithoutOptionVersions(
    message,
    (value) =>
      value.kind === 'contextualAttribute' && value.attribute === 'nodeType',
    new Set([typeId]),
  );

/**
 * The records of `codebook` that contain attributes or dynamic attributes with
 * options: every node and edge type, the participant, and the interview. What
 * `withoutVersionsForRemovedOptions` compares of a codebook before and after a
 * change.
 */
export const codebookOptionOwners = (codebook: unknown): unknown[] =>
  codebookOwnersIn(codebook).map(({ definition }) => definition);

/**
 * The ids of the options of each attribute and dynamic attribute, by its id,
 * across `owners` (`codebookOptionOwners`), read loosely. The ids of attributes
 * and dynamic attributes are unique across a codebook. Option rows
 * without an id (a yes/no variable's) are left out: text chooses those by
 * `true` and `false`, never by an option id.
 */
const optionIdsByVariable = (
  owners: Iterable<unknown>,
): Map<string, Set<string>> => {
  const byVariable = new Map<string, Set<string>>();
  for (const owner of owners) {
    if (!isRecord(owner)) continue;
    for (const [variableId, variable] of [
      owner.variables,
      owner.dynamicAttributes,
    ].flatMap((record) => Object.entries(isRecord(record) ? record : {}))) {
      const options =
        isRecord(variable) && Array.isArray(variable.options)
          ? variable.options
          : [];
      byVariable.set(
        variableId,
        new Set(
          options.flatMap((option: unknown) =>
            isRecord(option) && typeof option.id === 'string'
              ? [option.id]
              : [],
          ),
        ),
      );
    }
  }
  return byVariable;
};

/**
 * The options that each attribute or dynamic attribute had in `before` and no
 * longer has in `after`, by its id, where both are lists of the owners of
 * options (`codebookOptionOwners`). One with no option removed is left out, and
 * so is one that `after` no longer has at all: an attribute that text uses
 * cannot be deleted.
 */
export const removedOptionIds = (
  before: Iterable<unknown>,
  after: Iterable<unknown>,
): Map<string, string[]> => {
  const kept = optionIdsByVariable(after);
  const removed = new Map<string, string[]>();
  for (const [variableId, options] of optionIdsByVariable(before)) {
    const now = kept.get(variableId);
    if (now === undefined) continue;
    const gone = [...options].filter((optionId) => !now.has(optionId));
    if (gone.length > 0) removed.set(variableId, gone);
  }
  return removed;
};

/**
 * `protocol` without the versions that its text writes for options that the
 * attribute or dynamic attribute `variableId` no longer has (`optionIds`): in
 * every translation of every string that can show values, wherever it is (a
 * stage's text, a form field's question, a panel's title, a node type's Label,
 * interface text), including the versions of its conditional sections.
 *
 * A version is written for an option by its id (`optionCaseKey`), so once
 * the option is deleted nothing could ever choose it, and validation refuses
 * text that names an option the variable does not have. Removing those
 * versions keeps the protocol valid when an option is deleted.
 *
 * The rest of the text is kept as it is. A select left with only its
 * `missing` and `other` versions is kept too: it is still valid, and its
 * `other` version is what the participant reads for every answer. The
 * researcher decides whether to keep it.
 *
 * Returns `protocol` itself when no text has a version for any of these
 * options, and otherwise a copy with that text rewritten.
 */
export const withoutRemovedOptionVersions = <T>(
  protocol: T,
  variableId: string,
  optionIds: Iterable<string>,
): T => {
  const removed = new Set(optionIds);
  if (removed.size === 0) return protocol;
  // One rewrite for each translation, however many hits name the variable.
  const paths = new Map<string, (string | number)[]>();
  for (const hit of walkSchemaReferences(ProtocolStructureSchema, protocol, {
    readAssetBlocks: false,
  })) {
    if (!isAttributeHit(hit) && !isDynamicAttributeHit(hit)) continue;
    const id = isAttributeHit(hit) ? hit.variableId : hit.dynamicAttributeId;
    if (
      id === variableId &&
      hit.inMessage?.optionIds.some((optionId) => removed.has(optionId)) ===
        true
    ) {
      paths.set(JSON.stringify(hit.path), hit.path);
    }
  }
  if (paths.size === 0) return protocol;

  const copy = structuredClone(protocol);
  for (const path of paths.values()) {
    const message = valueAt(copy, path);
    if (typeof message !== 'string') continue;
    setValueAt(
      copy,
      path,
      messageWithoutOptionVersions(
        message,
        (value) => attributeIdNamed(value) === variableId,
        removed,
      ),
    );
  }
  return copy;
};

/**
 * `protocol` without the versions that its text writes for the options that
 * an attribute or a dynamic attribute had in `before` and no longer has in
 * `after` (`removedOptionIds`), wherever that text is
 * (`withoutRemovedOptionVersions`). `before` and `after` are lists of the owners
 * of options (`codebookOptionOwners`), read loosely.
 *
 * Every tool that stores a codebook change stores it this way, so that
 * deleting an option never leaves a version for it that validation would
 * refuse: Architect for every change to its protocol, and the stage editor's
 * check for the protocol that a save of a stage would leave.
 *
 * Returns `protocol` itself when no text has a version for a removed option.
 */
export const withoutVersionsForRemovedOptions = <T>(
  protocol: T,
  before: Iterable<unknown>,
  after: Iterable<unknown>,
): T => {
  let pruned = protocol;
  for (const [variableId, optionIds] of removedOptionIds(before, after)) {
    pruned = withoutRemovedOptionVersions(pruned, variableId, optionIds);
  }
  return pruned;
};
