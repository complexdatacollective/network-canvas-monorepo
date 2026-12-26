import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import { fixtureStageId } from '../testing/protocolFixture.ts';
import NodeTypeGlyph from './NodeTypeGlyph.tsx';

const meta = {
  title: 'Protocol Builder/Fields/Node type glyph',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A small node in the shape and colour of a node type, with no label, for a place that writes the name of the type beside it. Screen readers skip it.',
      },
    },
  },
  args: {
    stageId: fixtureStageId('sociogram-1'),
    sectionTitle: 'Glyph',
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The three built-in shapes, each in a colour of its own. */
export const BuiltInShapes: Story = {
  args: {
    children: (
      <div className="flex items-center gap-3" data-testid="glyphs">
        <NodeTypeGlyph
          definition={{
            color: 'node-color-seq-1',
            shape: { default: 'circle' },
          }}
        />
        <NodeTypeGlyph
          definition={{
            color: 'node-color-seq-2',
            shape: { default: 'square' },
          }}
        />
        <NodeTypeGlyph
          definition={{
            color: 'node-color-seq-3',
            shape: { default: 'diamond' },
          }}
        />
      </div>
    ),
  },
  play: async ({ canvas }) => {
    await awaitPassiveEffects();

    const glyphs = await canvas.findByTestId('glyphs');
    await expect(glyphs.children).toHaveLength(3);
    for (const glyph of glyphs.children) {
      await expect(glyph).toBeVisible();
      await expect(glyph).toHaveAttribute('aria-hidden', 'true');
      // The name of the type is written beside the glyph, never on it.
      await expect(glyph).toHaveTextContent(/^$/);
    }
  },
};

/** A type that the codebook does not have is drawn as a circle. */
export const ATypeThatIsNotInTheCodebook: Story = {
  args: {
    children: (
      <div data-testid="glyphs">
        <NodeTypeGlyph definition={undefined} />
      </div>
    ),
  },
  play: async ({ canvas }) => {
    await awaitPassiveEffects();

    const glyphs = await canvas.findByTestId('glyphs');
    await expect(glyphs.firstElementChild).toBeVisible();
  },
};
