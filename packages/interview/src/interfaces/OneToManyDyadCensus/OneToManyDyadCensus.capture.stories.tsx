import type { Meta, StoryObj } from '@storybook/react-vite';

import { SyntheticInterview } from '@codaco/protocol-utilities';

import CaptureStory, {
  type CaptureParameters,
} from '../../storybook-support/CaptureStory';

/**
 * Screenshot-capture story for the OneToManyDyadCensus interface. Consumed by
 * the @codaco/interface-images generation pipeline; tune the synthetic data
 * here to change the published screenshots.
 */
const build = () => {
  const si = new SyntheticInterview(1);
  const nt = si.addNodeType({ name: 'Person' });
  const et = si.addEdgeType({ name: 'Asks for advice', directed: true });

  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('OneToManyDyadCensus', {
    label: 'One-to-Many Dyad Census',
    initialNodes: { count: 8 },
    subject: { entity: 'node', types: [nt.id] },
    behaviours: { removeAfterConsideration: false },
  });
  stage.addPrompt({
    text: 'Which of the people shown below go to this person for advice?',
    createEdge: et.id,
    focalRole: 'target',
  });
  si.addInformationStage({ title: 'Complete', text: 'After the main stage.' });
  return si;
};

const meta: Meta = {
  title: 'Capture/OneToManyDyadCensus',
  tags: ['capture'],
  parameters: {
    layout: 'fullscreen',
    capture: { interface: 'OneToManyDyadCensus' } satisfies CaptureParameters,
  },
};

export default meta;

export const Capture: StoryObj = {
  render: () => <CaptureStory build={build} />,
};
