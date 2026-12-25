import {
  type AttributeDynamicValueRole,
  type ContentNodes,
  TRUE_CASE,
} from '@codaco/protocol-validation';
import { attributeName } from '@codaco/protocol-validation/testing';

/** The place in a form's document of the field `field-<variable>`. */
export const field = (variable: string) =>
  ({ kind: 'field', fieldId: `field-${variable}` }) as const;

/** A conditional section that shows `content` only when a Boolean value is true. */
export const whenTrue = (
  role: AttributeDynamicValueRole,
  variableId: string,
  content: ContentNodes,
): ContentNodes[number] => ({
  kind: 'logic',
  logic: {
    kind: 'answers',
    value: attributeName(role, variableId),
    missing: [],
    versions: [{ caseKey: TRUE_CASE, content }],
    other: [],
  },
});

/** A conditional section that shows `content` only while a value has no answer. */
export const whenMissing = (
  role: AttributeDynamicValueRole,
  variableId: string,
  content: ContentNodes,
): ContentNodes[number] => ({
  kind: 'logic',
  logic: {
    kind: 'answers',
    value: attributeName(role, variableId),
    missing: content,
    versions: [],
    other: [],
  },
});
