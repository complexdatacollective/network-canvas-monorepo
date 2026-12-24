import { toPairs } from 'es-toolkit/compat';
import { useContext } from 'react';

import { hasInterviewDynamicAttributes } from '../helpers';
import Entity from './Entity';
import Layouts from './Layouts';
import SummaryContext from './SummaryContext';

/**
 * The codebook: the participant, then each node type and each edge type,
 * each with its Label (node types), its dynamic attributes and its
 * attributes; then the interview, where it has dynamic attributes; then the
 * layouts.
 */
const Codebook = () => {
  const { protocol } = useContext(SummaryContext);
  const codebook = protocol.codebook;

  const nodes = toPairs(codebook.node ?? {});
  const edges = toPairs(codebook.edge ?? {});

  return (
    <div>
      {codebook.ego && (
        <Entity entity="ego" variables={codebook.ego.variables} />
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
        <Entity key={id} entity="edge" type={id} variables={edge.variables} />
      ))}
      {hasInterviewDynamicAttributes(codebook) && <Entity entity="interview" />}
      <Layouts />
    </div>
  );
};

export default Codebook;
