import type { Meta, StoryObj } from '@storybook/react-vite';

import { SyntheticInterview } from '@codaco/protocol-utilities';

import CaptureStory, {
  type CaptureParameters,
} from '../../storybook-support/CaptureStory';

/**
 * Screenshot-capture story for the TieStrengthCensus interface. Consumed by
 * the @codaco/interface-images generation pipeline; tune the synthetic data
 * here to change the published screenshots.
 */
const build = () => {
  const si = new SyntheticInterview(1);
  const nt = si.addNodeType({ name: 'Person' });
  const et = si.addEdgeType({ name: 'Asks for advice', directed: true });
  const strengthVar = et.addVariable({
    name: 'Frequency',
    type: 'ordinal',
    options: [
      { label: 'Rarely', value: 1 },
      { label: 'Sometimes', value: 2 },
      { label: 'Often', value: 3 },
    ],
  });

  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('TieStrengthCensus', {
    label: 'Rate Relationships',
    initialNodes: { count: 4 },
    subject: { entity: 'node', types: [nt.id] },
  });
  stage.addPrompt({
    text: 'How often does the first person go to the second for advice?',
    createEdge: et.id,
    edgeVariable: strengthVar.id,
    negativeLabel: 'Never',
  });
  si.addInformationStage({ title: 'Complete', text: 'After the main stage.' });
  return si;
};

const meta: Meta = {
  title: 'Capture/TieStrengthCensus',
  tags: ['capture'],
  parameters: {
    layout: 'fullscreen',
    capture: { interface: 'TieStrengthCensus' } satisfies CaptureParameters,
  },
};

export default meta;

export const Capture: StoryObj = {
  render: () => <CaptureStory build={build} />,
};
