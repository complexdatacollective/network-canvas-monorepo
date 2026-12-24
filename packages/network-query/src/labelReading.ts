/**
 * The `./label-reading` subpath: what an export reads of an interview's values,
 * which is a node's Label (`evaluateNodeLabel`), the dynamic attributes of each
 * owner (`dynamicAttributeReading`), what both are read from
 * (`createInterviewReads`, and the indexes of a network), and whether a stored
 * answer is encrypted (`isStoredEncrypted`).
 *
 * Interviewer makes an export in a Web Worker (`@codaco/network-exporters`).
 * The root entry also loads stage logic, skip logic and filters, which an
 * export never uses; this subpath loads only the modules that those values
 * need, and they import `@codaco/protocol-validation/label-reading` rather than
 * its root entry.
 * `scripts/invariants/exporter-protocol-validation-imports.test.mjs` lists
 * every module of protocol-validation that the worker loads.
 */
export { buildConnectivityIndex } from './connectivity.ts';
export { isStoredEncrypted } from './encrypted.ts';
export { createInterviewReads, type InterviewReads } from './interviewReads.ts';
export { evaluateNodeLabel } from './label.ts';
export { createNetworkIndex } from './networkIndex.ts';
export { dynamicAttributeReading, type RuleSubject } from './ruleValues.ts';
export { type DynamicValueReading } from './sources.ts';
