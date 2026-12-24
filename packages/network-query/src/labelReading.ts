/**
 * The `./label-reading` subpath: what reading a node's Label needs, which is
 * the evaluation itself (`evaluateNodeLabel`) and the indexes of a network
 * that it reads.
 *
 * Interviewer makes an export in a Web Worker, which labels each GraphML node
 * (`@codaco/network-exporters`). The root entry also loads stage logic, skip
 * logic and filters, which an export never uses; this subpath loads only the
 * modules that a Label reads, and those import
 * `@codaco/protocol-validation/label-reading` rather than its root entry.
 * `scripts/invariants/exporter-protocol-validation-imports.test.mjs` lists
 * every module of protocol-validation that the worker loads.
 */
export { buildConnectivityIndex } from './connectivity.ts';
export { isStoredEncrypted } from './encrypted.ts';
export { evaluateNodeLabel } from './label.ts';
export { createNetworkIndex } from './networkIndex.ts';
