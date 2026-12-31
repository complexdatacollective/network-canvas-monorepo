import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { SuperJSON } from 'superjson';

import { SyntheticInterview } from '@codaco/protocol-utilities';

import StoryInterviewShell from '../../storybook-support/StoryInterviewShell';

type StoryArgs = {
  initialNodeCount: number;
  promptCount: number;
  hasExistingEdges: boolean;
  manyAnswers?: boolean;
};

const MANY_OPTIONS = [
  { label: 'Not at all close', value: 1 },
  { label: 'Slightly close', value: 2 },
  { label: 'Somewhat close', value: 3 },
  { label: 'Moderately close', value: 4 },
  { label: 'Close', value: 5 },
  { label: 'Very close', value: 6 },
  { label: 'Extremely close', value: 7 },
];

const promptConfigs = [
  {
    edgeName: 'Friendship',
    variableName: 'Strength',
    promptText: 'How strong is the friendship between these two people?',
    negativeLabel: 'No Friendship',
    options: [
      { label: 'Weak', value: 1 },
      { label: 'Moderate', value: 2 },
      { label: 'Strong', value: 3 },
    ],
  },
  {
    edgeName: 'Trust',
    variableName: 'Level',
    promptText: 'How much do these two people trust each other?',
    negativeLabel: 'No Trust',
    options: [
      { label: 'Low', value: 1 },
      { label: 'Medium', value: 2 },
      { label: 'High', value: 3 },
    ],
  },
  {
    edgeName: 'Communication',
    variableName: 'Frequency',
    promptText: 'How often do these two people communicate?',
    negativeLabel: 'Never',
    options: [
      { label: 'Rarely', value: 1 },
      { label: 'Sometimes', value: 2 },
      { label: 'Often', value: 3 },
    ],
  },
];

function buildInterview(args: StoryArgs) {
  const si = new SyntheticInterview();

  si.addNodeType({ name: 'Person' });

  // Create edge types and variables for each prompt
  const edgeConfigs = promptConfigs.slice(0, args.promptCount).map((config) => {
    const et = si.addEdgeType({ name: config.edgeName });
    const variable = et.addVariable({
      name: config.variableName,
      type: 'ordinal',
      options: args.manyAnswers ? MANY_OPTIONS : config.options,
    });
    return { edgeType: et, variable, config };
  });

  si.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });

  const stage = si.addStage('TieStrengthCensus', {
    label: 'Rate Relationships',
    initialNodes: { count: args.initialNodeCount },
  });

  // Add prompts
  for (const { edgeType, variable, config } of edgeConfigs) {
    stage.addPrompt({
      text: config.promptText,
      createEdge: edgeType.id,
      edgeVariable: variable.id,
      negativeLabel: config.negativeLabel,
    });
  }

  // Add existing edges for the first edge type if requested
  if (args.hasExistingEdges && args.initialNodeCount >= 3 && edgeConfigs[0]) {
    const firstConfig = edgeConfigs[0];
    si.addEdges(
      [
        [0, 1],
        [1, 2],
      ],
      firstConfig.edgeType.id,
    );
    si.setEdgeAttribute(0, firstConfig.variable.id, 3);
    si.setEdgeAttribute(1, firstConfig.variable.id, 1);
  }

  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });

  return si;
}

const TieStrengthCensusStoryWrapper = (args: StoryArgs) => {
  const configKey = JSON.stringify(args);

  // eslint-disable-next-line react-hooks/exhaustive-deps, react/memo-dependencies -- configKey changes when an arg does; the args object is new on every render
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
  title: 'Interfaces/TieStrengthCensus',
  parameters: {
    layout: 'fullscreen',
  },
  argTypes: {
    initialNodeCount: {
      control: { type: 'range', min: 2, max: 5 },
      description: 'Number of nodes in the network',
    },
    promptCount: {
      control: { type: 'range', min: 1, max: 3 },
      description: 'Number of prompts (Friendship, Trust, Communication)',
    },
    hasExistingEdges: {
      control: 'boolean',
      description: 'Include pre-existing edges for first prompt',
    },
  },
  args: {
    initialNodeCount: 3,
    promptCount: 1,
    hasExistingEdges: false,
  },
};

export default meta;
type Story = StoryObj<StoryArgs>;

export const Default: Story = {
  render: (args) => <TieStrengthCensusStoryWrapper {...args} />,
};

/** Answers that do not fit on one line wrap onto a second, inside the card. */
export const ManyAnswers: Story = {
  args: { manyAnswers: true },
  render: (args) => <TieStrengthCensusStoryWrapper {...args} />,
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

function buildDirected({ severalTypes }: { severalTypes: boolean }) {
  const si = new SyntheticInterview(7);
  const person = si.addNodeType({ name: 'Person' });
  const place = si.addNodeType({ name: 'Place', shape: { default: 'square' } });
  const personName = person.addVariable({ name: 'name', type: 'text' }).id;
  const placeName = place.addVariable({ name: 'name', type: 'text' }).id;
  const edge = severalTypes
    ? si.addEdgeType({
        name: 'Visits',
        directed: true,
        endpointRules: [{ sourceType: person.id, targetType: place.id }],
      })
    : si.addEdgeType({ name: 'Admires', directed: true });
  const strength = edge.addVariable({
    name: 'Strength',
    type: 'ordinal',
    options: [
      { label: 'A little', value: 1 },
      { label: 'A lot', value: 2 },
    ],
  });

  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('TieStrengthCensus', {
    label: 'Rate Relationships',
  });
  si.addManualNode(stage.id, person.id, 'ada', { [personName]: 'Ada' });
  si.addManualNode(stage.id, person.id, 'grace', { [personName]: 'Grace' });
  if (severalTypes) {
    si.addManualNode(stage.id, place.id, 'cafe', { [placeName]: 'Cafe' });
  }
  stage.addPrompt({
    text: severalTypes
      ? 'How often does this person visit this place?'
      : 'How much does the first person admire the second?',
    createEdge: edge.id,
    nodeTypes: severalTypes ? [person.id, place.id] : [person.id],
    edgeVariable: strength.id,
    negativeLabel: 'Not at all',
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

/** A directed edge type asks each pair in both directions, each with its own strength. */
export const Directed: Story = {
  render: () => (
    <PayloadShell build={() => buildDirected({ severalTypes: false })} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await pairShown(canvasElement, 'From Ada to Grace');
    await userEvent.click(canvas.getByRole('option', { name: 'A lot' }));
    await pairShown(canvasElement, 'From Grace to Ada');
    await expect(
      canvas.getByRole('option', { name: 'A lot' }),
    ).not.toHaveAttribute('aria-selected', 'true');
  },
};

/** People and places, where only a person may visit a place. */
export const SeveralNodeTypes: Story = {
  render: () => (
    <PayloadShell build={() => buildDirected({ severalTypes: true })} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await pairShown(canvasElement, 'From Ada to Cafe');
    await userEvent.click(canvas.getByRole('option', { name: 'Not at all' }));
    await pairShown(canvasElement, 'From Grace to Cafe');
  },
};
