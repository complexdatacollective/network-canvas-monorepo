import type {
  Condition,
  FilterRule,
  Functions,
  FunctionUse,
  ValuesCodebook,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNetwork,
} from '@codaco/shared-consts';

import { createInterviewReads, type RuleReads } from '../interviewReads.ts';
import { conditionMet, readDynamicValue } from '../logicInputs.ts';
import type {
  DynamicValueReading,
  InterviewValues,
  LogicSources,
} from '../sources.ts';
import {
  type LogicEntities,
  stageLogicSources,
  type StageLogicSources,
  withLogicEntities,
} from '../stageSources.ts';
import { testId } from './textFixtures.ts';

export const getEntityGenerator = () => {
  const counts = {
    node: 0,
    edge: 0,
  };

  return (
    attributes = {},
    modelData = {},
    entity: 'node' | 'edge' = 'node',
    type = 'person',
  ) => {
    const entityId = counts[entity] + 1;
    counts[entity] = entityId;

    return {
      [entityPrimaryKeyProperty]: entityId,
      type,
      [entityAttributesProperty]: attributes,
      ...modelData,
    };
  };
};

/**
 * What the rules of a stage with `functions` read of an interview whose whole
 * network is `network`.
 */
export const readsOf = (
  network: NcNetwork,
  codebook?: ValuesCodebook,
  functions?: Functions,
  today = '2026-12-24',
  interviewValues: InterviewValues = {},
): RuleReads => ({
  interview: createInterviewReads({
    network,
    codebook,
    today,
    interviewValues,
  }),
  functions,
});

/**
 * What the text and logic of a stage read with `entities` on screen, where its
 * rules read `reads`.
 */
export const stageSourcesOf = (
  { interview, functions }: RuleReads,
  entities: LogicEntities,
): StageLogicSources => {
  const {
    network,
    codebook,
    networkIndex,
    connectivity,
    today,
    interviewValues,
  } = interview;
  return withLogicEntities(
    stageLogicSources(
      {
        id: testId('stage'),
        type: 'Information',
        label: 'Information',
        content: { en: 'Hello' },
        functions,
      },
      {
        codebook,
        egoAttributes: network.ego[entityAttributesProperty],
        interviewValues,
        networkIndex,
        connectivity,
        today,
      },
    ),
    entities,
  );
};

const TESTED_CONDITION = testId('condition under test');
const TESTED_FUNCTION = testId('function under test');

/** Whether `condition` is met where `sources` declares it beside its own. */
export const holds = (condition: Condition, sources: LogicSources): boolean =>
  conditionMet(TESTED_CONDITION, {
    ...sources,
    conditions: { ...sources.conditions, [TESTED_CONDITION]: condition },
  }) === true;

/** What `use` gives where `sources` declares it beside its own functions. */
export const functionReading = (
  use: FunctionUse,
  sources: LogicSources,
): DynamicValueReading =>
  readDynamicValue(
    { kind: 'function', id: TESTED_FUNCTION },
    { ...sources, functions: { ...sources.functions, [TESTED_FUNCTION]: use } },
  );

export const generateRuleConfig = (
  type: FilterRule['type'],
  options: FilterRule['options'],
): { type: FilterRule['type']; options: FilterRule['options'] } => ({
  type,
  options,
});
