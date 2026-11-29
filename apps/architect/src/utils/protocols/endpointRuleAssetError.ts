/**
 * A network file refused because some of its edges break the codebook's edge
 * type rules: a node connected to itself, the same edge listed twice, an edge
 * whose node is missing, or an edge between node types that its edge type does
 * not allow. `edges` are the positions of those edges in the file, from 1.
 *
 * Kept apart from the readers in `assetTools` that throw it, so the import
 * error mapping can recognise it without importing them.
 */
export class EndpointRuleAssetError extends Error {
  readonly code = 'EDGE_RULES';
  readonly edges: readonly number[];

  constructor(edges: readonly number[]) {
    super(`Edges that the codebook does not allow: ${edges.join(', ')}.`);
    this.edges = edges;
  }
}
