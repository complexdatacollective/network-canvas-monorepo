import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import type { InMemoryHost } from '../testing/host/createInMemoryHost.ts';
import { fixtureStageId, fixtureTypeId } from '../testing/protocolFixture.ts';
import { CensusPairPill } from './CensusPairPill.tsx';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const ASKS_FOR_ADVICE = fixtureTypeId('edge', 'asks_for_advice');

const LONG_NODE_NAME =
  'Person who lives in the same household as the participant';
const LONG_EDGE_NAME =
  'Asks for advice about a decision that affects the whole family';

/** Renames a codebook type, so a pill can be shown with a name that wraps. */
const renameType =
  (kind: 'codebookNode' | 'codebookEdge', typeId: string, name: string) =>
  (host: InMemoryHost): void => {
    const id = sectionId({ kind, typeId });
    host.store.applyAsCollaborator(id, {
      ...host.store.read(id).document,
      name,
    });
  };

const meta = {
  title: 'Protocol Builder/Fields/Census pair pill',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'One pair of node types in a census prompt, drawn as a short sentence in a pill: the node types at the start, a line in the colour of the edge type with its name on it, and the node types at the end. An arrowhead marks each end that the edges point to. The pill is a drawing only, so screen readers skip it, and whoever renders it puts the sentence it stands for beside it. Names and colours come from the protocol’s own codebook.',
      },
    },
  },
  args: {
    stageId: fixtureStageId('dyad-census-1'),
    sectionTitle: 'Pill',
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An undirected edge type: a plain line with no arrowhead. */
export const Undirected: Story = {
  args: {
    children: (
      <CensusPairPill
        start={[PERSON]}
        end={[PERSON]}
        edgeType={KNOWS}
        arrows="none"
      />
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const name = await canvas.findByText('knows');
    // The drawing is skipped by screen readers, as the sentence beside it
    // says what it means.
    await expect(name.closest('[aria-hidden="true"]')).not.toBeNull();
    await expect(canvas.getAllByText('person')).toHaveLength(2);
  },
};

/** A directed edge type that points from the first node type to the second. */
export const DirectedToTheSecondType: Story = {
  args: {
    children: (
      <CensusPairPill
        start={[PERSON]}
        end={[FAMILY_MEMBER]}
        edgeType={ASKS_FOR_ADVICE}
        arrows="end"
      />
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(await canvas.findByText('asks_for_advice')).toBeVisible();
    await expect(canvas.getByText('person')).toBeVisible();
    await expect(canvas.getByText('family member')).toBeVisible();
  },
};

/** The same pair, with the edge pointing back at the first node type. */
export const DirectedToTheFirstType: Story = {
  args: {
    children: (
      <CensusPairPill
        start={[PERSON]}
        end={[FAMILY_MEMBER]}
        edgeType={ASKS_FOR_ADVICE}
        arrows="start"
      />
    ),
  },
};

/** A pair that is asked about in both directions has an arrowhead at each end. */
export const DirectedBothWays: Story = {
  args: {
    children: (
      <CensusPairPill
        start={[PERSON]}
        end={[FAMILY_MEMBER]}
        edgeType={ASKS_FOR_ADVICE}
        arrows="both"
      />
    ),
  },
};

/**
 * Several node types at one end are listed one under another, as the
 * One-to-Many Dyad Census lists the types of the nodes it asks about.
 */
export const SeveralNodeTypesAtOneEnd: Story = {
  args: {
    children: (
      <CensusPairPill
        start={[PERSON]}
        end={[PERSON, FAMILY_MEMBER]}
        edgeType={KNOWS}
        arrows="none"
      />
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(await canvas.findByText('family member')).toBeVisible();
    await expect(canvas.getAllByText('person')).toHaveLength(2);
  },
};

/**
 * Names longer than the space they are given wrap onto several lines inside
 * the pill, whose rounded corners are small enough to hold them.
 */
export const LongNamesThatWrap: Story = {
  args: {
    seedEdit: (host) => {
      renameType('codebookNode', PERSON, LONG_NODE_NAME)(host);
      renameType('codebookEdge', ASKS_FOR_ADVICE, LONG_EDGE_NAME)(host);
    },
    children: (
      <div className="w-96 max-w-full">
        <CensusPairPill
          start={[PERSON]}
          end={[FAMILY_MEMBER]}
          edgeType={ASKS_FOR_ADVICE}
          arrows="end"
        />
      </div>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const edgeName = await canvas.findByText(LONG_EDGE_NAME);
    const lineHeight = Number.parseFloat(getComputedStyle(edgeName).lineHeight);
    // More than one line of text, and still inside the width it was given.
    await expect(edgeName.getBoundingClientRect().height).toBeGreaterThan(
      lineHeight * 1.5,
    );
    const pill = edgeName.closest('[aria-hidden="true"]');
    await expect(pill?.parentElement?.getBoundingClientRect().width).toBe(384);
    await expect(pill?.getBoundingClientRect().width).toBeLessThanOrEqual(384);
  },
};

/**
 * The pills of a prompt in the list of prompts: one for each pair of node
 * types that the prompt asks about, wrapping onto further lines.
 */
export const PillsListedTogether: Story = {
  args: {
    children: (
      <span className="flex flex-wrap items-center gap-2">
        {[
          { start: PERSON, end: PERSON },
          { start: PERSON, end: FAMILY_MEMBER },
          { start: FAMILY_MEMBER, end: FAMILY_MEMBER },
        ].map(({ start, end }) => (
          <span key={`${start}${end}`} className="flex max-w-full min-w-0">
            <CensusPairPill
              start={[start]}
              end={[end]}
              edgeType={ASKS_FOR_ADVICE}
              arrows="both"
            />
          </span>
        ))}
      </span>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(await canvas.findAllByText('asks_for_advice')).toHaveLength(3);
  },
};
