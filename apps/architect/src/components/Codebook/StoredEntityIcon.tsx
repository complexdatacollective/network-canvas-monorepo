import type { ComponentProps } from 'react';

import EntityIcon from '@codaco/protocol-builder/display/EntityIcon';

import { useStoredShapeSvgs } from './useStoredShapeSvgs';

type StoredEntityIconProps = Omit<
  ComponentProps<typeof EntityIcon>,
  'shapeSvgs'
>;

const StoredNodeIcon = (props: StoredEntityIconProps) => (
  <EntityIcon {...props} shapeSvgs={useStoredShapeSvgs(props.customShapes)} />
);

/**
 * `EntityIcon`, with a node type's custom shapes read from the resources that
 * this browser stores for the open protocol.
 */
export const StoredEntityIcon = (props: StoredEntityIconProps) =>
  props.entity === 'node' ? (
    <StoredNodeIcon {...props} />
  ) : (
    <EntityIcon {...props} />
  );
