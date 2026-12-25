import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import StageEditor from '../../../StageEditor.tsx';
import {
  fixtureLayoutId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../../testing/StageEditorStoryHost.tsx';
import { networkComposerStageEditor } from '../NetworkComposerStageEditor.ts';

const personEntry = {
  id: testId('layout-story-person-entry'),
  subject: { entity: 'node', type: fixtureTypeId('node', 'person') },
  label: { 'en-US': 'Add a person' },
  quickAdd: fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name'),
};

const familyEntry = {
  id: testId('layout-story-family-entry'),
  subject: { entity: 'node', type: fixtureTypeId('node', 'family member') },
  label: { 'en-US': 'Add a relative' },
  quickAdd: fixtureVariableId(
    { entity: 'node', typeName: 'family member' },
    'fm_name',
  ),
};

const composer = (nodes: readonly Record<string, unknown>[]) => ({
  type: 'NetworkComposer' as const,
  fields: {
    label: 'Network Composer',
    nodes: [...nodes],
    layout: fixtureLayoutId('layout'),
    background: { concentricCircles: 4 },
    behaviours: { automaticLayout: true },
  },
});

const meta = {
  title: 'Protocol Builder/Sections/Canvas layout of a Network Composer',
  component: StageEditorStoryHost,
  args: {
    stageId: testId('layout-story-composer'),
    stage: composer([personEntry]),
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={networkComposerStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The canvas of a Network Composer: where each node’s position is stored, whether the automatic layout is switched on when the stage opens, and the attribute nodes are grouped by. These settings belong to the stage, whatever node types participants add. Groups can be chosen only while participants add one node type, because a grouping attribute belongs to one node type.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

const layoutSection = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await awaitPassiveEffects();
  const region = await canvas.findByRole('region', { name: 'Canvas layout' });
  const nodes = canvas.getByRole('region', { name: 'Node configuration' });
  return { region, section: within(region), nodes };
};

const expectAtStageLevel = async (
  region: HTMLElement,
  nodes: HTMLElement,
  fieldName: string,
) => {
  const selector = `[data-field-name="${fieldName}"]`;
  await expect(region.querySelector(selector)).not.toBeNull();
  await expect(nodes.querySelector(selector)).toBeNull();
};

/**
 * Participants add one node type: the layout, the automatic layout switch and
 * the grouping attribute are all offered here.
 */
export const OneNodeType: Story = {
  play: async ({ canvasElement }) => {
    const { region, section, nodes } = await layoutSection(canvasElement);

    await expectAtStageLevel(region, nodes, 'layout');
    await expectAtStageLevel(region, nodes, 'convexHullVariable');
    await expect(
      section.getByRole('switch', {
        name: 'Start with automatic layout switched on',
      }),
    ).toBeChecked();
    await expect(
      section.queryByText(
        'Groups are available only when participants add one type of node on this stage.',
      ),
    ).not.toBeInTheDocument();
  },
};

/**
 * Participants add two node types: the layout and the automatic layout switch
 * stay, and a paragraph takes the place of the grouping attribute.
 */
export const TwoNodeTypes: Story = {
  args: { stage: composer([personEntry, familyEntry]) },
  play: async ({ canvasElement }) => {
    const { region, section, nodes } = await layoutSection(canvasElement);

    await expectAtStageLevel(region, nodes, 'layout');
    await expect(
      section.getByRole('switch', {
        name: 'Start with automatic layout switched on',
      }),
    ).toBeChecked();
    await expect(
      region.querySelector('[data-field-name="convexHullVariable"]'),
    ).toBeNull();
    const hulls = within(section.getByRole('region', { name: 'Group hulls' }));
    await expect(
      hulls.getByText(
        'Groups are available only when participants add one type of node on this stage.',
      ),
    ).toBeInTheDocument();
    // With no attribute to choose, the section does not ask for one.
    await expect(
      hulls.getByText(
        'Draw shaded outlines around groups of nodes that share a value of a categorical attribute.',
      ),
    ).toBeInTheDocument();
    await expect(hulls.queryByText(/Choose \(or create\)/)).toBeNull();
  },
};
