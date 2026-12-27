import {
  deterministicEntityTypeId,
  deterministicProtocolObjectId,
  deterministicVariableId,
} from '@codaco/protocol-validation';

/** A protocol object id a test can name: the same UUID for the same label. */
export const testId = deterministicProtocolObjectId(
  '0c6f3d52-8a8e-4f4e-9d3b-6a1f2c7e5b90',
);

/** A node or edge type id a test can name: the same UUID for the same label. */
export const testTypeId = deterministicEntityTypeId(
  '4d8e2a61-3b7c-4f95-8a0e-6c1d9b2f7e43',
);

/** A variable id a test can name: the same UUID for the same label. */
export const testVariableId = deterministicVariableId(
  'a2f6c8e1-5d3b-4e7a-9c04-8b1e3f6d2a95',
);

/** The id of the option `value` of a variable, different for each variable. */
export const testOptionId = (variableId: string, value: unknown) =>
  testId(`option/${variableId}/${String(value)}`);
