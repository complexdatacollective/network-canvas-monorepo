/**
 * The `./label-reading` subpath: what reading a node's Label and the values of
 * dynamic attributes needs at run time, which is dynamic values, functions,
 * conditions and conditional text.
 *
 * Interviewer makes an export in a Web Worker, which labels each GraphML node
 * (`@codaco/network-exporters`, through `@codaco/network-query/label-reading`).
 * The root entry loads every schema of the package and has no place in that
 * worker, so the worker imports this subpath instead. Each export below comes
 * straight from the module that defines it, never through the root entry.
 * `scripts/invariants/exporter-protocol-validation-imports.test.mjs` lists
 * every module that this subpath loads.
 */
export { inlineMarkdownText } from './localization/inlineMarkdownText.ts';
export { dynamicMessageParts } from './localization/dynamicValueMessages.ts';
export { resolveLocalizedString } from './localization/resolveLocalizedString.ts';
export {
  CONTEXTUAL_ATTRIBUTES,
  definitionContextualAttributes,
  isContextualAttribute,
} from './schemas/9/contextual-attributes.ts';
export { nodeLabelDefinition } from './schemas/9/default-node-label.ts';
export { isValueCases } from './schemas/9/dynamic-attributes.ts';
export {
  dynamicValueNameFor,
  parseDynamicValueName,
} from './schemas/9/dynamic-value-names.ts';
export {
  dynamicValueCaseOf,
  dynamicValueReferencesIn,
} from './schemas/9/dynamic-values.ts';
export {
  findAttributeCandidates,
  FUNCTION_DEFINITIONS,
  functionInputs,
  functionRolesRead,
} from './schemas/9/functions.ts';
export { namesDynamicAttribute } from './schemas/9/rule-attributes.ts';
export { networkReadThrough, textReads } from './schemas/9/text-reads.ts';
export { isSameOptionValue } from './schemas/9/variables/variable.ts';
