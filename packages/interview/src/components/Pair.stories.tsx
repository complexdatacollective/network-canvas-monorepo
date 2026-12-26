import { configureStore } from '@reduxjs/toolkit';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Provider } from 'react-redux';
import { expect, waitFor, within } from 'storybook/test';

import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testTypeId, testVariableId } from '../__tests__/testIds';
import CensusPairCard from './Pair';
import {
  type ArrowheadPair,
  expectArrowPointsAtTarget,
  expectLineStopsAtArrowBase,
} from './pairArrowheadGeometry';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');

const person = (id: string, name: string): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: PERSON,
  [entityAttributesProperty]: { [NAME]: name },
});

const ada = person('ada', 'Ada');
const grace = person('grace', 'Grace');

const protocol = {
  id: 'pair-protocol',
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: {
    node: {
      [PERSON]: withDefaultNodeLabel({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: { [NAME]: { name: 'name', type: 'text' } },
      }),
    },
  },
  stages: [
    {
      id: 'census',
      type: 'DyadCensus',
      label: 'Census',
      prompts: [
        {
          id: 'prompt',
          text: { en: 'Do they know each other?' },
          nodeTypes: [PERSON],
        },
      ],
    },
  ],
  assets: [],
};

const session = {
  id: 'pair-session',
  currentStep: 0,
  promptIndex: 0,
  network: {
    nodes: [ada, grace],
    edges: [],
    ego: { [entityAttributesProperty]: {} },
  },
};

const ui = {
  encryptionKeyId: null,
  showPassphrasePrompter: false,
  localePreference: null,
  requestedLocales: [],
};

const store = configureStore({
  reducer: {
    session: (state: typeof session = session) => state,
    protocol: (state: typeof protocol = protocol) => state,
    ui: (state: typeof ui = ui) => state,
  },
});

const meta: Meta<typeof CensusPairCard> = {
  title: 'Components/Pair',
  component: CensusPairCard,
  decorators: [
    (Story) => (
      <Provider store={store}>
        <div className="flex w-full max-w-3xl items-center justify-center p-8">
          <Story />
        </div>
      </Provider>
    ),
  ],
  args: {
    index: 0,
    direction: null,
    fromNode: ada,
    toNode: grace,
    edgeColor: 'edge-color-seq-1',
    hasEdge: false,
    labelId: 'pair-label',
    children: null,
  },
};

export default meta;
type Story = StoryObj<typeof CensusPairCard>;

/**
 * The people on either side of the line, each of which, like the line, is
 * wrapped in the element that animates it within the pair.
 */
const lineEnds = (line: Element | null | undefined) => ({
  source: line?.parentElement?.previousElementSibling,
  target: line?.parentElement?.nextElementSibling,
});

/** The pair's arrowhead and the nodes at each end of the line it ends. */
const linePair = (canvasElement: HTMLElement): ArrowheadPair => {
  const arrowhead = canvasElement.querySelector('[data-pair-arrowhead]');
  const { source, target } = lineEnds(arrowhead?.parentElement);
  if (!arrowhead || !source || !target) {
    throw new Error('The directed pair has no arrowhead between two nodes.');
  }
  return { arrowhead, source, target };
};

/** An undirected pair: a line with no arrowhead, named as a list. */
export const Undirected: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('Ada and Grace'),
    ).toBeInTheDocument();
    await expect(
      canvasElement.querySelector('[data-pair-arrowhead]'),
    ).toBeNull();
  },
};

/**
 * A directed pair asks about a connection from the first node to the second.
 * Its screen-reader name is English. Before it is answered there is no
 * connection to draw, so neither the line nor its arrowhead shows.
 */
export const Directed: Story = {
  args: { edgeDirection: 'forward' },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('From Ada to Grace'),
    ).toHaveAttribute('lang', 'en');
    const line = await pairLine(canvasElement);
    await expect(getComputedStyle(line).backgroundPosition).toBe('100% 100%');
    await expect(
      canvasElement.querySelector('[data-pair-arrowhead]'),
    ).toBeNull();
  },
};

/** The arrowhead of a connected directed pair, once it has appeared. */
const shownArrowhead = (canvasElement: HTMLElement) =>
  waitFor(async () => {
    const arrowhead = canvasElement.querySelector('[data-pair-arrowhead]');
    if (!arrowhead) throw new Error('The directed pair has no arrowhead.');
    await expect(getComputedStyle(arrowhead).opacity).toBe('1');
    return arrowhead;
  });

/** The line between the nodes of a pair, which grows from the first. */
const pairLine = (canvasElement: HTMLElement) =>
  waitFor(() => {
    const line = canvasElement.querySelector('[data-pair-edge]');
    if (!line) throw new Error('The pair has no line.');
    return line;
  });

/**
 * The element on top at the middle of where `node` and the line overlap, at
 * the line's vertical centre.
 */
const topmostInOverlap = (node: Element, line: Element) => {
  const nodeBox = node.getBoundingClientRect();
  const lineBox = line.getBoundingClientRect();
  const left = Math.max(nodeBox.left, lineBox.left);
  const right = Math.min(nodeBox.right, lineBox.right);
  if (right <= left) throw new Error('The line does not reach under the node.');
  return document.elementFromPoint(
    (left + right) / 2,
    lineBox.top + lineBox.height / 2,
  );
};

/**
 * A connected directed pair draws the line with an arrowhead at the second
 * node. The line runs under the first node, so it shows whole, and stops at
 * the base of the arrowhead, so no line shows through the head or reaches the
 * second node.
 */
export const DirectedWithEdge: Story = {
  args: { edgeDirection: 'forward', hasEdge: true },
  play: async ({ canvasElement }) => {
    const line = await pairLine(canvasElement);
    await waitFor(() =>
      expect(getComputedStyle(line).backgroundPosition).toBe('0% 100%'),
    );
    // The nodes may still be moving into place, short of the line, when the
    // line is already drawn.
    await waitFor(() => {
      const { source } = lineEnds(line);
      if (!source) throw new Error('The line has no node at its start.');
      const topmost = topmostInOverlap(source, line);
      expect(topmost !== null && source.contains(topmost)).toBe(true);
      expect(topmost !== null && line.contains(topmost)).toBe(false);
    });
    // The arrowhead is the only sign of the direction asked, so once shown it
    // is never faded. Left to right, it points right as drawn.
    const arrowhead = await shownArrowhead(canvasElement);
    await expect(getComputedStyle(arrowhead).scale).toBe('none');
    await expectArrowPointsAtTarget(() => linePair(canvasElement));
    await expectLineStopsAtArrowBase(() => linePair(canvasElement));
  },
};

/**
 * In a right-to-left interview the first node is on the right, so the line
 * grows from the right. Unanswered, the line is hidden at its left end and
 * there is no arrowhead.
 */
export const DirectedRightToLeft: Story = {
  args: { edgeDirection: 'forward' },
  globals: { appDirection: 'rtl' },
  play: async ({ canvasElement }) => {
    const line = await pairLine(canvasElement);
    await expect(getComputedStyle(line).direction).toBe('rtl');
    await expect(getComputedStyle(line).backgroundImage).toContain('to left');
    await expect(getComputedStyle(line).backgroundPosition).toBe('0% 100%');
    await expect(
      canvasElement.querySelector('[data-pair-arrowhead]'),
    ).toBeNull();
  },
};

/** Connected, the line reaches the second node and the arrowhead points left. */
export const DirectedWithEdgeRightToLeft: Story = {
  args: { edgeDirection: 'forward', hasEdge: true },
  globals: { appDirection: 'rtl' },
  play: async ({ canvasElement }) => {
    const line = await pairLine(canvasElement);
    await waitFor(() =>
      expect(getComputedStyle(line).backgroundPosition).toBe('100% 100%'),
    );
    // Mirrored, so it still points from the first node to the second.
    const arrowhead = await shownArrowhead(canvasElement);
    await expect(getComputedStyle(arrowhead).scale).toBe('-1 1');
    await expectArrowPointsAtTarget(() => linePair(canvasElement));
    await expectLineStopsAtArrowBase(() => linePair(canvasElement));
  },
};
