import Icon from '@codaco/fresco-ui/Icon';
import Node, { isNodeColorSequence } from '@codaco/fresco-ui/Node';
import { cva } from '@codaco/fresco-ui/utils/cva';
import {
  type ColorReference,
  type NodeShapeReference,
  resolveNodeShapeReference,
} from '@codaco/protocol-validation';

import { resolveProtocolColor } from './resolveProtocolColor.ts';

type EntityIconSize = 'default' | 'small' | 'tiny';

type CustomShapes = Readonly<Record<string, Readonly<{ asset: string }>>>;

type ShapeSvgs = Readonly<Record<string, string>>;

const NO_SVGS: ShapeSvgs = {};

type EntityIconProps = {
  entity: string;
  color?: ColorReference;
  /** A node type's default shape, as the codebook stores it. */
  shape?: NodeShapeReference;
  /** The node type's own custom shapes, which `shape` may name. */
  customShapes?: CustomShapes;
  /** The contents of the files that `customShapes` names, by asset id. */
  shapeSvgs?: ShapeSvgs;
  label?: React.ReactNode;
  size?: EntityIconSize;
};

const nodeSizeMap: Record<EntityIconSize, 'xxs' | 'xs' | 'sm'> = {
  default: 'sm',
  small: 'xs',
  tiny: 'xxs',
};

const edgeSizeMap: Record<EntityIconSize, string> = {
  default: 'size-24',
  small: 'size-16',
  tiny: 'size-8',
};

const graphicVariants = cva({
  base: 'flex items-center justify-center',
  variants: {
    size: {
      default: 'me-5',
      small: 'me-2.5',
      tiny: 'me-1',
    },
  },
  defaultVariants: { size: 'default' },
});

const edgeIconStyle = (
  color: ColorReference,
): React.CSSProperties & Record<`--${string}`, string> => ({
  '--icon-tone-primary': resolveProtocolColor(color, { dark: true }),
  '--icon-tone-secondary': resolveProtocolColor(color),
});

const renderIcon = ({
  entity,
  color,
  shape,
  customShapes,
  shapeSvgs = NO_SVGS,
  size = 'default',
}: EntityIconProps) => {
  switch (entity) {
    case 'node':
      return (
        <Node
          presentational
          label=""
          color={isNodeColorSequence(color) ? color : undefined}
          shape={resolveNodeShapeReference(shape, customShapes, shapeSvgs)}
          size={nodeSizeMap[size]}
        />
      );
    case 'edge':
      return (
        <Icon
          name="links"
          className={edgeSizeMap[size]}
          style={color ? edgeIconStyle(color) : undefined}
        />
      );
    default:
      return null;
  }
};

const EntityIcon = (props: EntityIconProps) => {
  const { label, size = 'default' } = props;
  if (!label) {
    return renderIcon(props);
  }

  return (
    <div className="inline-flex flex-row items-center justify-start">
      <div className={graphicVariants({ size })}>{renderIcon(props)}</div>
      <div>{label}</div>
    </div>
  );
};

export default EntityIcon;
