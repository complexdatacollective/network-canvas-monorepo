import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { SuperJSON } from 'superjson';

import { SyntheticInterview } from '@codaco/protocol-utilities';

import StoryInterviewShell from '../../storybook-support/StoryInterviewShell';

type StoryArgs = {
  initialNodeCount: number;
  promptCount: number;
};

function buildInterview(args: StoryArgs) {
  const interview = new SyntheticInterview();

  const nodeType = interview.addNodeType({ name: 'Person' });

  interview.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });

  const stage = interview.addStage('DyadCensus', {
    label: 'Dyad Census',
    initialNodes: { count: args.initialNodeCount },
    subject: { entity: 'node', types: [nodeType.id] },
  });

  for (let i = 0; i < args.promptCount; i++) {
    stage.addPrompt({
      text: `Prompt ${i + 1}: Do these two people know each other?`,
    });
  }

  interview.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });

  return interview;
}

const DyadCensusStoryWrapper = (args: StoryArgs) => {
  const configKey = JSON.stringify(args);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const interview = useMemo(() => buildInterview(args), [configKey]);
  const rawPayload = useMemo(
    () =>
      SuperJSON.stringify(interview.getInterviewPayload({ currentStep: 1 })),
    [interview],
  );

  return (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell rawPayload={rawPayload} />
    </div>
  );
};

const meta: Meta<StoryArgs> = {
  title: 'Interfaces/DyadCensus',
  parameters: {
    layout: 'fullscreen',
  },
  argTypes: {
    initialNodeCount: {
      control: { type: 'range', min: 2, max: 10 },
      description: 'Number of nodes in the network (pairs = n*(n-1)/2)',
    },
    promptCount: {
      control: { type: 'range', min: 1, max: 3 },
      description: 'Number of prompts',
    },
  },
  args: {
    initialNodeCount: 4,
    promptCount: 1,
  },
};

export default meta;
type Story = StoryObj<StoryArgs>;

export const Default: Story = {
  args: {
    promptCount: 3,
  },

  render: (args) => <DyadCensusStoryWrapper {...args} />,
};

/**
 * A stage of people and places, with each step asked from `from` to `to`
 * named by its screen-reader label.
 */
function PayloadShell({ build }: { build: () => SyntheticInterview }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const interview = useMemo(build, []);
  const rawPayload = useMemo(
    () =>
      SuperJSON.stringify(interview.getInterviewPayload({ currentStep: 1 })),
    [interview],
  );
  return (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell rawPayload={rawPayload} />
    </div>
  );
}

function buildDirected({ severalTypes }: { severalTypes: boolean }) {
  const si = new SyntheticInterview(7);
  const person = si.addNodeType({ name: 'Person' });
  const place = si.addNodeType({ name: 'Place', shape: { default: 'square' } });
  const nameOf = (type: typeof person) =>
    type.addVariable({ name: 'name', type: 'text' }).id;
  const personName = nameOf(person);
  const placeName = nameOf(place);
  const edge = severalTypes
    ? si.addEdgeType({
        name: 'Visits',
        directed: true,
        endpointRules: [{ sourceType: person.id, targetType: place.id }],
      })
    : si.addEdgeType({ name: 'Admires', directed: true });

  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('DyadCensus', {
    label: 'Dyad Census',
    subject: {
      entity: 'node',
      types: severalTypes ? [person.id, place.id] : [person.id],
    },
  });
  si.addManualNode(stage.id, person.id, 'ada', { [personName]: 'Ada' });
  si.addManualNode(stage.id, person.id, 'grace', { [personName]: 'Grace' });
  if (severalTypes) {
    si.addManualNode(stage.id, place.id, 'cafe', { [placeName]: 'Cafe' });
  }
  stage.addPrompt({
    text: severalTypes
      ? 'Does this person visit this place?'
      : 'Does the first person admire the second?',
    createEdge: edge.id,
  });
  si.addInformationStage({ title: 'Complete', text: 'After the main stage.' });
  return si;
}

const pairShown = (canvasElement: HTMLElement, label: string) =>
  waitFor(
    () =>
      expect(
        within(canvasElement).getByText(label, { selector: '.sr-only' }),
      ).toBeInTheDocument(),
    { timeout: 10_000 },
  );

/** A directed edge type asks each pair in both directions, one after the other. */
export const Directed: Story = {
  render: () => (
    <PayloadShell build={() => buildDirected({ severalTypes: false })} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await pairShown(canvasElement, 'From Ada to Grace');
    await expect(
      canvasElement.querySelector('[data-pair-arrowhead]'),
    ).not.toBeNull();
    await userEvent.click(canvas.getByRole('radio', { name: 'Yes' }));
    await pairShown(canvasElement, 'From Grace to Ada');
  },
};

/**
 * People and places, where only a person may visit a place: the pair of two
 * people is not asked, and each person is asked only towards the place.
 */
export const SeveralNodeTypes: Story = {
  render: () => (
    <PayloadShell build={() => buildDirected({ severalTypes: true })} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await pairShown(canvasElement, 'From Ada to Cafe');
    await userEvent.click(canvas.getByRole('radio', { name: 'No' }));
    await pairShown(canvasElement, 'From Grace to Cafe');
  },
};
