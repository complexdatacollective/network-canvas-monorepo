import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import {
  type NodeShape,
  NodeShapes,
  type NodeShapeReference,
} from '@codaco/protocol-validation';

import EntityIcon from './EntityIcon.tsx';

const HOUSE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M8 48 L50 10 L92 48 V92 H8 Z" fill="var(--node-color, #e04f6d)"/><rect id="label-area" x="18" y="52" width="64" height="32" fill="#ffffff"/></svg>';

const HOUSE_SHAPE: NodeShapeReference = 'custom:house';
const CUSTOM_SHAPES = { house: { asset: 'house-image' } };

const SHAPE_NAMES: Record<NodeShape, string> = {
  circle: 'Circle',
  square: 'Square',
  diamond: 'Diamond',
};

const SIZES = ['default', 'small', 'tiny'] as const;

const meta: Meta<typeof EntityIcon> = {
  title: 'Display/EntityIcon',
  component: EntityIcon,
  args: { entity: 'node', color: 'node-color-seq-1', label: 'Person' },
};

export default meta;

type Story = StoryObj<typeof EntityIcon>;

/** Every built-in shape, and a custom shape, in every size. */
export const NodeShapesAndSizes: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      {SIZES.map((size) => (
        <div key={size} className="flex flex-wrap items-center gap-6">
          {NodeShapes.map((shape) => (
            <EntityIcon
              key={shape}
              entity="node"
              color="node-color-seq-1"
              shape={shape}
              size={size}
              label={SHAPE_NAMES[shape]}
            />
          ))}
          <EntityIcon
            entity="node"
            color="node-color-seq-2"
            shape={HOUSE_SHAPE}
            customShapes={CUSTOM_SHAPES}
            shapeSvgs={{ 'house-image': HOUSE_SVG }}
            size={size}
            label="House"
          />
        </div>
      ))}
    </div>
  ),
  play: async ({ canvas }) => {
    for (const name of [...Object.values(SHAPE_NAMES), 'House']) {
      await expect(canvas.getAllByText(name)).toHaveLength(SIZES.length);
    }
  },
};

/** A custom shape whose file has not been read is drawn as a circle. */
export const CustomShapeNotRead: Story = {
  args: { shape: HOUSE_SHAPE, customShapes: CUSTOM_SHAPES, label: 'House' },
};

export const EdgeType: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-6">
      {SIZES.map((size) => (
        <EntityIcon
          key={size}
          entity="edge"
          color="edge-color-seq-1"
          size={size}
          label="Friend"
        />
      ))}
    </div>
  ),
};
