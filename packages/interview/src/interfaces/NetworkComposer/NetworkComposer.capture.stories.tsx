import type { Meta, StoryObj } from '@storybook/react-vite';

import { SyntheticInterview } from '@codaco/protocol-utilities';

import CaptureStory, {
  type CaptureParameters,
} from '../../storybook-support/CaptureStory';

/**
 * Screenshot-capture story for the NetworkComposer interface. Consumed by the
 * @codaco/interface-images generation pipeline; tune the synthetic data here
 * to change the published screenshots.
 */
const build = () => {
  const si = new SyntheticInterview(1);
  const nt = si.addNodeType({ name: 'Person' });
  const quickAddVar = nt.addVariable({ type: 'text', name: 'name' });
  const layoutVar = si.addLayout({ name: 'Composer_Layout' });
  // A directed edge type, with one pair that asks each other, so the
  // screenshots show arrowheads and a reciprocal line.
  const advice = si.addEdgeType({ name: 'Asks for advice', directed: true });

  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('NetworkComposer', {
    nodes: [
      {
        quickAdd: quickAddVar.id,
        form: { fields: [{ component: 'Number', label: 'Age' }] },
      },
    ],
    layout: layoutVar.id,
    initialNodes: { count: 6 },
    // Capture the interface with the force-directed layout running.
    behaviours: { automaticLayout: true },
  });
  stage.addEdgeType({ type: advice.id });
  si.addEdges([
    [0, 1],
    [1, 0],
    [0, 2],
    [1, 3],
    [2, 4],
    [3, 4],
    [4, 5],
  ]);
  si.addInformationStage({ title: 'Complete', text: 'After the main stage.' });
  return si;
};

const meta: Meta = {
  title: 'Capture/NetworkComposer',
  tags: ['capture'],
  parameters: {
    layout: 'fullscreen',
    capture: { interface: 'NetworkComposer' } satisfies CaptureParameters,
  },
};

export default meta;

export const Capture: StoryObj = {
  render: () => <CaptureStory build={build} />,
};
