import type { Meta, StoryObj } from '@storybook/react-vite';

import { SyntheticInterview } from '@codaco/protocol-utilities';

import CaptureStory, {
  type CaptureParameters,
} from '../../storybook-support/CaptureStory';

/**
 * Screenshot-capture story for the AlterEdgeForm interface. Consumed by the
 * @codaco/interface-images generation pipeline; tune the synthetic data here
 * to change the published screenshots.
 */
const build = () => {
  const si = new SyntheticInterview(1);
  const nt = si.addNodeType({ name: 'Person' });
  const et = si.addEdgeType({ name: 'Asks for advice', directed: true });
  const frequency = et.addVariable({
    name: 'Frequency',
    type: 'ordinal',
    component: 'RadioGroup',
    options: [
      { label: 'Rarely', value: 1 },
      { label: 'Sometimes', value: 2 },
      { label: 'Often', value: 3 },
    ],
  });

  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  // NameGenerator creates the nodes that the edges connect, so the
  // AlterEdgeForm stage lands at currentStep 2.
  si.addStage('NameGenerator', {
    label: 'Name Generator',
    initialNodes: { count: 4 },
    subject: { entity: 'node', types: [nt.id] },
  });
  // The first two people ask each other for advice, so the form opens on a
  // reciprocal pair, asked about back to back.
  si.addEdges(
    [
      [0, 1],
      [1, 2],
      [1, 0],
      [2, 3],
    ],
    et.id,
  );
  const stage = si.addStage('AlterEdgeForm', {
    label: 'Relationship Details',
    subject: { entity: 'edge', type: et.id },
  });
  stage.addFormField({
    component: 'RadioGroup',
    variable: frequency.id,
    prompt: 'How often does the first person ask the second for advice?',
  });
  stage.addFormField({
    component: 'TextArea',
    prompt: 'What is the advice usually about?',
  });
  si.addInformationStage({ title: 'Complete', text: 'After the main stage.' });
  return si;
};

const meta: Meta = {
  title: 'Capture/AlterEdgeForm',
  tags: ['capture'],
  parameters: {
    layout: 'fullscreen',
    capture: { interface: 'AlterEdgeForm' } satisfies CaptureParameters,
  },
};

export default meta;

export const Capture: StoryObj = {
  render: () => <CaptureStory build={build} currentStep={2} />,
};
