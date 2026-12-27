import { get } from 'es-toolkit/compat';
import { useContext } from 'react';

import Heading from '@codaco/fresco-ui/typography/Heading';

import NodeShapeSvgs from '../../codebook/NodeShapeSvgs.tsx';
import EntityIcon from '../../display/EntityIcon.tsx';
import DualLink from './DualLink.tsx';
import SummaryContext from './SummaryContext.tsx';
type EntityBadgeProps = {
  type: string;
  entity: string;
  iconSize?: 'default' | 'small' | 'tiny';
  link?: boolean;
  small?: boolean;
  tiny?: boolean;
};
const EntityBadge = ({
  type,
  entity,
  iconSize,
  link = false,
  small = false,
  tiny = false,
}: EntityBadgeProps) => {
  const {
    protocol: { codebook },
  } = useContext(SummaryContext);
  const color = get(codebook, [entity, type, 'color']);
  const name = get(codebook, [entity, type, 'name']);
  const nodeType = entity === 'node' ? codebook.node?.[type] : undefined;
  const size = iconSize ?? (tiny ? 'tiny' : small ? 'small' : 'default');
  // The researcher's name for the type reads in its own direction.
  const ownName = <bdi>{name}</bdi>;
  const label =
    small || tiny ? ownName : <Heading level="h2">{ownName}</Heading>;
  const badge = (
    <NodeShapeSvgs
      assets={Object.values(nodeType?.customShapes ?? {}).map(
        ({ asset }) => asset,
      )}
    >
      {(shapeSvgs) => (
        <EntityIcon
          color={color}
          entity={entity}
          shape={nodeType?.shape?.default}
          customShapes={nodeType?.customShapes}
          shapeSvgs={shapeSvgs}
          label={label}
          size={size}
        />
      )}
    </NodeShapeSvgs>
  );
  if (!link) {
    return badge;
  }
  return <DualLink to={`#entity-${type}`}>{badge}</DualLink>;
};
export default EntityBadge;
