import { edgeTypeAllowsEndpoints } from '@codaco/protocol-validation/edge-type-rules';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

/**
 * Whether `node` cannot take part in drawing an edge of `edgeType`, by the
 * edge type's endpoint rules. Before a source is chosen, a node is ruled out
 * when no other node in `candidates` is a target it may join; once `source`
 * is chosen, a node is ruled out when the source may not join it. The source
 * itself stays available, so tapping it again can cancel the choice.
 */
export function isRuledOutForConnection({
  codebook,
  edgeType,
  node,
  source,
  candidates,
}: {
  codebook: Parameters<typeof edgeTypeAllowsEndpoints>[0];
  edgeType: string;
  node: NcNode;
  source: NcNode | undefined;
  candidates: readonly NcNode[];
}): boolean {
  const nodeId = node[entityPrimaryKeyProperty];
  if (source === undefined) {
    return !candidates.some(
      (target) =>
        target[entityPrimaryKeyProperty] !== nodeId &&
        edgeTypeAllowsEndpoints(codebook, edgeType, node.type, target.type),
    );
  }
  if (source[entityPrimaryKeyProperty] === nodeId) return false;
  return !edgeTypeAllowsEndpoints(codebook, edgeType, source.type, node.type);
}
