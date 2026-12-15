/**
 * The `./label-reading` subpath: what reading a node's Label needs at run
 * time, which is its dynamic values, functions and inline logic, and the
 * protocol's wording of the default Label in a language.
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
export { isEdgeCountRule } from './schemas/9/conditions.ts';
export {
  defaultNodeLabelMessage,
  isDefaultNodeLabel,
  nodeLabelDefinition,
} from './schemas/9/default-node-label.ts';
export {
  dynamicValueNameFor,
  INTRINSIC_DYNAMIC_VALUES,
  parseDynamicValueName,
} from './schemas/9/dynamic-value-names.ts';
export {
  dynamicValueCaseOf,
  dynamicValueReferencesIn,
} from './schemas/9/dynamic-values.ts';
export {
  findAttributeCandidates,
  functionInputs,
} from './schemas/9/functions.ts';
export { textReads } from './schemas/9/text-reads.ts';
export { isSameOptionValue } from './schemas/9/variables/variable.ts';
