import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { testTypeId } from '@codaco/protocol-builder-core/testing/testId';
import type { Codebook } from '@codaco/protocol-validation';

import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import { fixtureStageId } from '../testing/protocolFixture.ts';
import EdgeTypeName from './EdgeTypeName.tsx';

const FRIEND = testTypeId('friend');
const ADVISES = testTypeId('advises');
const LONG_NAME =
  'Asks for advice about a decision that affects the whole family';

const CODEBOOK: Codebook = {
  edge: {
    [FRIEND]: { name: 'Friend', color: 'edge-color-seq-1' },
    [ADVISES]: { name: LONG_NAME, color: 'edge-color-seq-3', directed: true },
  },
};

const meta = {
  title: 'Protocol Builder/Fields/Edge type name',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'An edge type in a list: a line in its colour, with an arrow where the type is directed, beside its name. It is used in menus whose choices are edge types.',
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
  args: { children: <EdgeTypeName codebook={CODEBOOK} typeId={FRIEND} /> },
  play: async ({ canvas }) => {
    await awaitPassiveEffects();

    const name = await canvas.findByText('Friend');
    await expect(name).toBeVisible();
    await expect(name.previousElementSibling).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    // An arrowhead is a polyline, which an undirected type does not have.
    await expect(
      name.previousElementSibling?.querySelector('polyline'),
    ).toBeNull();
  },
};

/** A directed type, whose long name wraps onto several lines beside its arrow. */
export const ADirectedTypeWithALongName: Story = {
  args: {
    children: (
      <div className="w-48">
        <EdgeTypeName codebook={CODEBOOK} typeId={ADVISES} />
      </div>
    ),
  },
  play: async ({ canvas }) => {
    await awaitPassiveEffects();

    const name = await canvas.findByText(LONG_NAME);
    await expect(
      name.previousElementSibling?.querySelector('polyline'),
    ).not.toBeNull();
    const lineHeight = Number.parseFloat(getComputedStyle(name).lineHeight);
    await expect(name.getBoundingClientRect().height).toBeGreaterThan(
      lineHeight * 1.5,
    );
    await expect(
      name.parentElement?.getBoundingClientRect().width,
    ).toBeLessThanOrEqual(192);
  },
};
