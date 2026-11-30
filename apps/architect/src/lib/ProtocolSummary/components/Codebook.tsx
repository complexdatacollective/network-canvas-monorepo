import { toPairs } from 'es-toolkit/compat';
import { useContext } from 'react';

import type { Variable } from '@codaco/protocol-validation';

import Entity from './Entity';
import SummaryContext from './SummaryContext';

// SHIM(W1-A): a node type's `label` is now its Label, a dynamic attribute,
// which the summary does not print; no type had a `label` before.
type NodeOrEdgeType = {
  color?: string;
  icon?: string;
  name: string;
  variables?: Record<string, Variable>;
};

const Codebook = () => {
  const { protocol } = useContext(SummaryContext);
  const codebook: {
    node?: Record<string, NodeOrEdgeType>;
    edge?: Record<string, NodeOrEdgeType>;
    ego?: { variables?: Record<string, Variable> };
  } = protocol.codebook;

  const nodes = toPairs(codebook.node ?? {});
  const edges = toPairs(codebook.edge ?? {});

  return (
    <div>
      {codebook.ego && (
        <Entity entity="ego" variables={codebook.ego.variables} />
      )}
      {nodes.map(([id, node]) => (
        <Entity key={id} entity="node" type={id} variables={node.variables} />
      ))}
      {edges.map(([id, edge]) => (
        <Entity key={id} entity="edge" type={id} variables={edge.variables} />
      ))}
    </div>
  );
};

export default Codebook;
