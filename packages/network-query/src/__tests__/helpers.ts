import type {
  FilterRule,
  Functions,
  ValuesCodebook,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNetwork,
} from '@codaco/shared-consts';

import { createInterviewReads, type RuleReads } from '../interviewReads.ts';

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
): RuleReads => ({
  interview: createInterviewReads({ network, codebook, today }),
  functions,
});

export const generateRuleConfig = (
  type: FilterRule['type'],
  options: FilterRule['options'],
): { type: FilterRule['type']; options: FilterRule['options'] } => ({
  type,
  options,
});
