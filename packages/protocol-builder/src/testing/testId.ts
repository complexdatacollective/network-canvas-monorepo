import {
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  isEntityTypeId,
  isVariableId,
  renameCodebookIds,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

/** Gives each categorical or ordinal option in `variables` without an id one. */
const giveOptionsIds = (variables: unknown) => {
  if (!isRecord(variables)) return;
  for (const [variableId, variable] of Object.entries(variables)) {
    if (
      !isRecord(variable) ||
      (variable.type !== 'categorical' && variable.type !== 'ordinal') ||
      !Array.isArray(variable.options)
    ) {
      continue;
    }
    variable.options = variable.options.map((option: unknown) =>
      isRecord(option) && typeof option.id !== 'string'
        ? { id: testOptionId(variableId, option.value), ...option }
        : option,
    );
  }
};

/**
 * A protocol fixture written with readable codebook keys, with each node or
 * edge type key that is not a UUID replaced by `testTypeId` of it, each
 * variable or layout key that is not a UUID by `testVariableId` of it, and every
 * reference to them following. A test names an entry as `testVariableId('age')`.
 * Each categorical or ordinal option written without an id is given one
 * (`testOptionId`).
 */
export const withTestCodebookIds = <T>(protocol: T): T => {
  const copy = structuredClone(protocol);
  if (!isRecord(copy)) return copy;
  renameCodebookIds(copy, {
    typeId: (key) => (isEntityTypeId(key) ? key : testTypeId(key)),
    layoutId: (key) => (isVariableId(key) ? key : testVariableId(key)),
    variableId: (key) => (isVariableId(key) ? key : testVariableId(key)),
  });
  const { codebook } = copy;
  if (isRecord(codebook)) {
    if (isRecord(codebook.ego)) giveOptionsIds(codebook.ego.variables);
    for (const entity of ['node', 'edge'] as const) {
      const types = codebook[entity];
      if (!isRecord(types)) continue;
      for (const type of Object.values(types)) {
        if (isRecord(type)) giveOptionsIds(type.variables);
      }
    }
  }
  return copy;
};
