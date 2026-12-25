import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { testTypeId } from '@codaco/protocol-builder-core/testing/testId';
import { type Codebook } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import { fixtureStageId } from '../testing/protocolFixture.ts';
import NodeTypeName from './NodeTypeName.tsx';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const LONG_NAME = 'Person who lives in the same household as the participant';

const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({ name: 'Person', color: 'node-color-seq-1' }),
    [PLACE]: nodeTypeFixture({ name: LONG_NAME, color: 'node-color-seq-2' }),
  },
};

const meta = {
  title: 'Protocol Builder/Fields/Node type name',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A node type in a list: its glyph beside its name. It is used in selects and menus whose choices are node types.',
      },
    },
  },
  args: {
    stageId: fixtureStageId('sociogram-1'),
    sectionTitle: 'Name',
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The glyph of the type, and its name. */
export const AType: Story = {
  args: { children: <NodeTypeName codebook={CODEBOOK} typeId={PERSON} /> },
  play: async ({ canvas }) => {
    await awaitPassiveEffects();

    const name = await canvas.findByText('Person');
    await expect(name).toBeVisible();
    await expect(name.previousElementSibling).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  },
};

/** A long name wraps onto several lines beside the glyph. */
export const ALongNameThatWraps: Story = {
  args: {
    children: (
      <div className="w-48">
        <NodeTypeName codebook={CODEBOOK} typeId={PLACE} />
      </div>
    ),
  },
  play: async ({ canvas }) => {
    await awaitPassiveEffects();

    const name = await canvas.findByText(LONG_NAME);
    const lineHeight = Number.parseFloat(getComputedStyle(name).lineHeight);
    await expect(name.getBoundingClientRect().height).toBeGreaterThan(
      lineHeight * 1.5,
    );
    await expect(
      name.parentElement?.getBoundingClientRect().width,
    ).toBeLessThanOrEqual(192);
  },
};
