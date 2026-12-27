import type {
  DynamicValueRole,
  ValuesOwner,
  ValuesVariable,
} from '@codaco/protocol-validation';
import {
  definitionContextualAttributes,
  isContextualAttribute,
} from '@codaco/protocol-validation/label-reading';
import { readOwnProperty } from '@codaco/shared-consts';

import type { InterviewValues, LogicSources } from './sources.ts';

/**
 * Whose definitions are read: a node type, an edge type, the participant or
 * the interview.
 */
export type ReadOwner = Readonly<{
  /** Its key among the owners: `ego`, `interview`, `node <type>`, `edge <type>`. */
  key: string;
  /**
   * The role by which its definitions name its own entity. Undefined for the
   * interview, which is not an entity.
   */
  self: 'node' | 'edge' | 'ego' | undefined;
  definition: ValuesOwner;
}>;

const NO_DEFINITION: ValuesOwner = {};

/**
 * The owner of the definitions that are read on the entity in `role`, or
 * undefined where the entity is not on screen, or the sources give no codebook
 * or do not say of which type it is.
 */
export const ownerInRole = (
  role: DynamicValueRole,
  sources: LogicSources,
): ReadOwner | undefined => {
  const { codebook } = sources;
  // A role with no attributes is not on screen.
  if (codebook === undefined || sources.attributes[role] === undefined) {
    return undefined;
  }
  if (role === 'ego') {
    return {
      key: 'ego',
      self: 'ego',
      definition: codebook.ego ?? NO_DEFINITION,
    };
  }
  const type = sources.types?.[role];
  if (type === undefined) return undefined;
  const self = role === 'edge' ? 'edge' : 'node';
  return {
    key: `${self} ${type}`,
    self,
    definition: readOwnProperty(codebook[self], type) ?? NO_DEFINITION,
  };
};

/**
 * The codebook variables that describe the attributes of the entity in `role`,
 * or undefined where `ownerInRole` finds no owner.
 */
export const variablesIn = (
  role: DynamicValueRole,
  sources: LogicSources,
): Readonly<Record<string, ValuesVariable>> | undefined =>
  ownerInRole(role, sources)?.definition.variables;

/** The interview as an owner, or undefined where the sources give no codebook. */
export const interviewOwner = ({
  codebook,
}: LogicSources): ReadOwner | undefined =>
  codebook === undefined
    ? undefined
    : {
        key: 'interview',
        self: undefined,
        definition: codebook.interview ?? NO_DEFINITION,
      };

/** `value` as the entry of `role`, or no entries where either is undefined. */
const entryFor = <T>(
  role: DynamicValueRole | undefined,
  value: T | undefined,
): Readonly<Partial<Record<DynamicValueRole, T>>> =>
  role === undefined || value === undefined ? {} : { [role]: value };

const RECORDED = definitionContextualAttributes('interview');

/**
 * The interview's values that definitions can read: those that an export can
 * work out again, so not its language.
 */
const recordedValues = (values: InterviewValues | undefined): InterviewValues =>
  Object.fromEntries(
    Object.entries(values ?? {}).filter(
      ([attribute]) =>
        isContextualAttribute(attribute) && RECORDED.has(attribute),
    ),
  );

/**
 * What the definitions of `owner` read on the entity in `role` (undefined for
 * the interview): the entity itself, under the owner's own role, with its
 * attributes, id, type and Node number; the owner's conditions and functions;
 * the interview's dynamic attributes, through the codebook; the network; the
 * interview's ID and the protocol's name; and today's date. Nothing else of the
 * place where they are read: no other entity, not the interview's language, not
 * whether the entity is the participant,
 * and not a label that the host shows for the node in place of its Label
 * (`labelOverrides`). So a definition gives the same value on every stage.
 */
export const sourcesOfOwner = (
  owner: ReadOwner,
  role: DynamicValueRole | undefined,
  sources: LogicSources,
): LogicSources => {
  const { self, definition } = owner;
  const { readAttribute } = sources;
  const ofEntity = <T>(
    values: Readonly<Partial<Record<DynamicValueRole, T>>> | undefined,
  ) => entryFor(self, role === undefined ? undefined : values?.[role]);
  return {
    owner: owner.key,
    attributes: ofEntity(sources.attributes),
    entityIds: ofEntity(sources.entityIds),
    types: ofEntity(sources.types),
    nodeNumbers: ofEntity(sources.nodeNumbers),
    conditions: definition.conditions,
    functions: definition.functions,
    codebook: sources.codebook,
    networkIndex: sources.networkIndex,
    connectivity: sources.connectivity,
    today: sources.today,
    interviewValues: recordedValues(sources.interviewValues),
    values: sources.values,
    ...(readAttribute !== undefined &&
      role !== undefined && {
        readAttribute: (asked: DynamicValueRole, variableId: string) =>
          asked === self
            ? readAttribute(role, variableId)
            : { kind: 'value' as const, value: undefined },
      }),
  };
};
