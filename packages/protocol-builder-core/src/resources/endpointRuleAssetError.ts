/** One edge of a network file that the codebook's edge type rules refuse. */
export type EndpointRuleAssetProblem = Readonly<
  { edge: number } & (
    | { kind: 'selfLoop' }
    | { kind: 'duplicate'; original: number }
    | { kind: 'missingEndpoint' }
    | { kind: 'endpointTypesNotAllowed'; source: string; target: string }
  )
>;

/**
 * A network file refused because some of its edges break the codebook's edge
 * type rules: a node connected to itself, the same edge listed twice, an edge
 * whose node is missing, or an edge between node types that its edge type does
 * not allow. Positions count the file's edges from 1; `source` and `target`
 * are the names of node types in the codebook.
 *
 * Kept apart from the readers in `assetTools` that throw it, so the import
 * error mapping can recognise it without importing them.
 */
export class EndpointRuleAssetError extends Error {
  readonly code = 'EDGE_RULES';
  readonly problems: readonly [
    EndpointRuleAssetProblem,
    ...EndpointRuleAssetProblem[],
  ];
  /** The positions of the refused edges, each once and in file order. */
  readonly edges: readonly number[];

  constructor(
    problems: readonly [
      EndpointRuleAssetProblem,
      ...EndpointRuleAssetProblem[],
    ],
  ) {
    const edges = [...new Set(problems.map(({ edge }) => edge))].toSorted(
      (a, b) => a - b,
    );
    super(`Edges that the codebook does not allow: ${edges.join(', ')}.`);
    this.problems = problems;
    this.edges = edges;
  }
}
