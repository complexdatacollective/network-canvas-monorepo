import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { SuperJSON } from 'superjson';

import { SyntheticInterview } from '@codaco/protocol-utilities';

import type { SessionSnapshot, SyncHandler } from '../..';
import StoryInterviewShell from '../../storybook-support/StoryInterviewShell';

type StoryArgs = {
  initialNodeCount: number;
  promptCount: number;
  removeAfterConsideration: boolean;
};

function buildInterview(args: StoryArgs) {
  const si = new SyntheticInterview(42);
  const nt = si.addNodeType({ name: 'Person' });
  const et = si.addEdgeType({ name: 'Friendship' });

  si.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });

  const stage = si.addStage('OneToManyDyadCensus', {
    label: 'One-to-Many Dyad Census',
    initialNodes: { count: args.initialNodeCount },
    subject: { entity: 'node', types: [nt.id] },
  });

  for (let i = 0; i < args.promptCount; i++) {
    stage.addPrompt({
      text: `Prompt ${i + 1}: Does this person have a relationship with any of the people below?`,
      createEdge: et.id,
      removeAfterConsideration: args.removeAfterConsideration,
    });
  }

  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });

  return si;
}

const OneToManyDyadCensusWrapper = (args: StoryArgs) => {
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
  title: 'Interfaces/OneToManyDyadCensus',
  parameters: {
    layout: 'fullscreen',
  },
  argTypes: {
    initialNodeCount: {
      control: { type: 'range', min: 2, max: 15 },
      description: 'Number of pre-populated nodes in the network',
    },
    promptCount: {
      control: { type: 'range', min: 1, max: 4 },
      description: 'Number of prompts (pips appear for 2+)',
    },
    removeAfterConsideration: {
      control: 'boolean',
      description:
        'Remove source nodes from the target list after they have been considered',
    },
  },
  args: {
    initialNodeCount: 5,
    promptCount: 1,
    removeAfterConsideration: false,
  },
};

export default meta;
type Story = StoryObj<StoryArgs>;

export const Default: Story = {
  render: (args) => <OneToManyDyadCensusWrapper {...args} />,
};

export const RemoveAfterConsideration: Story = {
  render: (args) => <OneToManyDyadCensusWrapper {...args} />,
  args: {
    removeAfterConsideration: true,
  },
};

export const MultiplePrompts: Story = {
  render: (args) => <OneToManyDyadCensusWrapper {...args} />,
  args: {
    promptCount: 3,
  },
};

export const ManyNodes: Story = {
  render: (args) => <OneToManyDyadCensusWrapper {...args} />,
  args: {
    initialNodeCount: 12,
  },
};

export const MinimalNetwork: Story = {
  render: (args) => <OneToManyDyadCensusWrapper {...args} />,
  args: {
    initialNodeCount: 2,
  },
};

function PayloadShell({
  build,
  onSync,
}: {
  build: () => SyntheticInterview;
  onSync?: SyncHandler;
}) {
  const [interview] = useState(build);
  const rawPayload = useMemo(
    () =>
      SuperJSON.stringify(interview.getInterviewPayload({ currentStep: 1 })),
    [interview],
  );
  return (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell rawPayload={rawPayload} onSync={onSync} />
    </div>
  );
}

let lastSynced: SessionSnapshot | undefined;
const recordSession: SyncHandler = (_interviewId, session) => {
  lastSynced = session;
  return Promise.resolve();
};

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
    : si.addEdgeType({ name: 'Looks up to', directed: true });

  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('OneToManyDyadCensus', {
    label: 'One-to-Many Dyad Census',
    subject: {
      entity: 'node',
      types: severalTypes ? [person.id, place.id] : [person.id],
    },
  });
  si.addManualNode(stage.id, person.id, 'ada', { [personName]: 'Ada' });
  si.addManualNode(stage.id, person.id, 'grace', { [personName]: 'Grace' });
  si.addManualNode(stage.id, person.id, 'carol', { [personName]: 'Carol' });
  if (severalTypes) {
    si.addManualNode(stage.id, place.id, 'cafe', { [placeName]: 'Cafe' });
    si.addManualNode(stage.id, place.id, 'park', { [placeName]: 'Park' });
  }
  stage.addPrompt(
    severalTypes
      ? {
          text: 'Which of these places does this person visit?',
          createEdge: edge.id,
          focalTypes: [person.id],
          listedTypes: [place.id],
        }
      : {
          text: 'Who looks up to this person?',
          createEdge: edge.id,
          focalRole: 'target',
        },
  );
  si.addInformationStage({ title: 'Complete', text: 'After the main stage.' });
  return si;
}

const listed = (canvasElement: HTMLElement) =>
  within(canvasElement.querySelector<HTMLElement>('#dyad-census-targets')!)
    .getAllByRole('option')
    .map((option) => option.getAttribute('aria-label'));

/**
 * A directed edge type with the focal person as the target: choosing someone
 * in the list records that they look up to the focal person.
 */
export const Directed: Story = {
  render: () => (
    <PayloadShell
      build={() => buildDirected({ severalTypes: false })}
      onSync={recordSession}
    />
  ),
  play: async ({ canvasElement }) => {
    lastSynced = undefined;
    const canvas = within(canvasElement);
    const grace = await canvas.findByRole(
      'option',
      { name: 'Grace' },
      { timeout: 10_000 },
    );
    // Ada is the focal person.
    await expect(listed(canvasElement)).toEqual(['Grace', 'Carol']);
    await userEvent.click(grace);
    await waitFor(() =>
      expect(canvas.getByRole('option', { name: 'Grace' })).toHaveAttribute(
        'data-node-selected',
        'true',
      ),
    );
    await waitFor(
      () =>
        expect(
          lastSynced?.network.edges.map(({ from, to }) => [from, to]),
        ).toEqual([['grace', 'ada']]),
      { timeout: 10_000 },
    );
  },
};

/**
 * People and places, where only a person may visit a place: the prompt makes
 * people the focal nodes and lists places, so each person is asked about the
 * places only.
 */
export const SeveralNodeTypes: Story = {
  render: () => (
    <PayloadShell build={() => buildDirected({ severalTypes: true })} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole('option', { name: 'Cafe' }, { timeout: 10_000 });
    await expect(listed(canvasElement)).toEqual(['Cafe', 'Park']);
  },
};
