import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useState } from 'react';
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

function PayloadShell({ build }: { build: () => SyntheticInterview }) {
  const [interview] = useState(build);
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

/**
 * A stage of people and places, with each step asked from `from` to `to`
 * named by its screen-reader label.
 */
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

const arrowheadOf = (canvasElement: HTMLElement) =>
  canvasElement.querySelector('[data-pair-arrowhead]');

/**
 * A directed edge type asks each pair in both directions, one after the
 * other. The arrowhead is part of the drawn connection, so it shows only for
 * a pair that is connected: not before the question is answered, and not
 * after the answer "No".
 */
export const Directed: Story = {
  render: () => (
    <PayloadShell build={() => buildDirected({ severalTypes: false })} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const step = (name: 'Previous Step' | 'Next Step') =>
      userEvent.click(canvas.getByRole('button', { name }));

    await pairShown(canvasElement, 'From Ada to Grace');
    await expect(arrowheadOf(canvasElement)).toBeNull();
    await userEvent.click(canvas.getByRole('radio', { name: 'Yes' }));

    await pairShown(canvasElement, 'From Grace to Ada');
    await expect(arrowheadOf(canvasElement)).toBeNull();
    await userEvent.click(canvas.getByRole('radio', { name: 'No' }));
    await promptShown(canvasElement, 'After the main stage.');

    // Returning to the stage starts again at its first pair, now connected.
    await step('Previous Step');
    await pairShown(canvasElement, 'From Ada to Grace');
    await waitFor(() => expect(arrowheadOf(canvasElement)).not.toBeNull());

    await step('Next Step');
    await pairShown(canvasElement, 'From Grace to Ada');
    await waitFor(() =>
      expect(canvas.getByRole('radio', { name: 'No' })).toBeChecked(),
    );
    await expect(arrowheadOf(canvasElement)).toBeNull();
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

// A stage of people and places with no places named, so its middle prompt,
// about visiting places, has no pair to ask about.
function buildPromptWithNothingToAsk() {
  const si = new SyntheticInterview(7);
  const person = si.addNodeType({ name: 'Person' });
  const place = si.addNodeType({ name: 'Place', shape: { default: 'square' } });
  const personName = person.addVariable({ name: 'name', type: 'text' }).id;
  const knows = si.addEdgeType({ name: 'Knows' });
  const visits = si.addEdgeType({
    name: 'Visits',
    directed: true,
    endpointRules: [{ sourceType: person.id, targetType: place.id }],
  });
  const worksWith = si.addEdgeType({ name: 'Works with' });

  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('DyadCensus', {
    label: 'Dyad Census',
    subject: { entity: 'node', types: [person.id, place.id] },
  });
  si.addManualNode(stage.id, person.id, 'ada', { [personName]: 'Ada' });
  si.addManualNode(stage.id, person.id, 'grace', { [personName]: 'Grace' });
  stage.addPrompt({
    text: 'Do these two people know each other?',
    createEdge: knows.id,
  });
  stage.addPrompt({
    text: 'Does this person visit this place?',
    createEdge: visits.id,
  });
  stage.addPrompt({
    text: 'Do these two people work together?',
    createEdge: worksWith.id,
  });
  si.addInformationStage({ title: 'Complete', text: 'After the main stage.' });
  return si;
}

const promptShown = (canvasElement: HTMLElement, text: string) =>
  waitFor(
    () => expect(within(canvasElement).getByText(text)).toBeInTheDocument(),
    { timeout: 10_000 },
  );

/**
 * The stage's pips: each prompt the participant can reach has one, and the
 * prompt on screen is the active one. Showing the prompt about visiting
 * places would give it a pip too.
 */
const pipsShown = (canvasElement: HTMLElement, active: number) =>
  waitFor(() => {
    const pips = [...canvasElement.querySelectorAll('[data-active]')];
    expect(pips).toHaveLength(2);
    expect(pips.map((pip) => pip.getAttribute('data-active'))).toEqual(
      [0, 1].map((index) => String(index === active)),
    );
  });

/**
 * A prompt with no pair to ask about is passed in both directions: nobody has
 * named a place, so the question about visiting places is never shown and
 * has no pip.
 */
export const PromptWithNothingToAsk: Story = {
  render: () => <PayloadShell build={buildPromptWithNothingToAsk} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await promptShown(canvasElement, 'Do these two people know each other?');
    await pairShown(canvasElement, 'Ada and Grace');
    await pipsShown(canvasElement, 0);
    await userEvent.click(canvas.getByRole('radio', { name: 'No' }));

    await promptShown(canvasElement, 'Do these two people work together?');
    await pipsShown(canvasElement, 1);

    await userEvent.click(
      canvas.getByRole('button', { name: 'Previous Step' }),
    );
    await promptShown(canvasElement, 'Do these two people know each other?');
    await pipsShown(canvasElement, 0);
  },
};
