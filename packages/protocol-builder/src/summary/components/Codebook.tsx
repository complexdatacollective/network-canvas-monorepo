import { toPairs } from 'es-toolkit/compat';
import { useContext } from 'react';

import Entity from './Entity.tsx';
import Layouts from './Layouts.tsx';
import SummaryContext from './SummaryContext.tsx';

/**
 * The codebook: the participant, then each node type and each edge type,
 * each with its Label (node types), its dynamic attributes and its
 * attributes.
 */
const Codebook = () => {
  const { protocol } = useContext(SummaryContext);
  const codebook = protocol.codebook;

  const nodes = toPairs(codebook.node ?? {});
  const edges = toPairs(codebook.edge ?? {});

  return (
    <div>
      {codebook.ego && (
        <Entity
          entity="ego"
          variables={codebook.ego.variables}
          definition={codebook.ego}
        />
      )}
      {nodes.map(([id, node]) => (
        <Entity
          key={id}
          entity="node"
          type={id}
          variables={node.variables}
          definition={node}
        />
      ))}
      {edges.map(([id, edge]) => (
        <Entity
          key={id}
          entity="edge"
          type={id}
          variables={edge.variables}
          definition={edge}
        />
      ))}
      <Layouts />
    </div>
  );
};

export default Codebook;
