import { configureStore } from '@reduxjs/toolkit';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Provider } from 'react-redux';
import { expect, waitFor, within } from 'storybook/test';

import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testTypeId, testVariableId } from '../__tests__/testIds';
import Pair from './Pair';
import {
  type ArrowheadPair,
  expectArrowPointsAtTarget,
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
  codebook: {
    node: {
      [PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: { [NAME]: { name: 'name', type: 'text' } },
      },
    },
  },
  stages: [
    {
      id: 'census',
      type: 'DyadCensus',
      label: { en: 'Census' },
      subject: { entity: 'node', types: [PERSON] },
      prompts: [{ id: 'prompt', text: { en: 'Do they know each other?' } }],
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

const ui = { encryptionKeyId: null, showPassphrasePrompter: false };

const store = configureStore({
  reducer: {
    session: (state: typeof session = session) => state,
    protocol: (state: typeof protocol = protocol) => state,
    ui: (state: typeof ui = ui) => state,
  },
});

const meta: Meta<typeof Pair> = {
  title: 'Components/Pair',
  component: Pair,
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
    fromNode: ada,
    toNode: grace,
    edgeColor: 'edge-color-seq-1',
    hasEdge: false,
    labelId: 'pair-label',
  },
};

export default meta;
type Story = StoryObj<typeof Pair>;

/** The pair's arrowhead and the nodes at each end of the line it ends. */
const linePair = (canvasElement: HTMLElement): ArrowheadPair => {
  const arrowhead = canvasElement.querySelector('[data-pair-arrowhead]');
  const line = arrowhead?.parentElement;
  const source = line?.previousElementSibling;
  const target = line?.nextElementSibling;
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
 * A directed pair asks about a connection from the first node to the second,
 * shown by an arrowhead at the second. Its screen-reader name is English.
 */
export const Directed: Story = {
  args: { direction: 'forward' },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('From Ada to Grace'),
    ).toHaveAttribute('lang', 'en');
    const arrowhead = canvasElement.querySelector('[data-pair-arrowhead]');
    if (!arrowhead) throw new Error('The directed pair has no arrowhead.');
    // The arrowhead is the only sign of the direction asked, so it is never
    // faded.
    await expect(getComputedStyle(arrowhead).opacity).toBe('1');
    // Left to right, it points right as drawn.
    await expect(getComputedStyle(arrowhead).scale).toBe('none');
    await expectArrowPointsAtTarget(() => linePair(canvasElement));
  },
};

/** The line between the nodes of an answered pair, which grows from the first. */
const revealedLine = (canvasElement: HTMLElement) =>
  waitFor(() => {
    const line = canvasElement.querySelector(
      '[data-pair-arrowhead]',
    )?.parentElement;
    if (!line) throw new Error('The directed pair has no line.');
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

/** The line runs under the nodes at each end, so both nodes show whole. */
export const DirectedWithEdge: Story = {
  args: { direction: 'forward', hasEdge: true },
  play: async ({ canvasElement }) => {
    const line = await revealedLine(canvasElement);
    await waitFor(() =>
      expect(getComputedStyle(line).backgroundPosition).toBe('0% 100%'),
    );
    for (const node of [line.previousElementSibling, line.nextElementSibling]) {
      if (!node) throw new Error('The line has no node at one end.');
      const topmost = topmostInOverlap(node, line);
      await expect(topmost !== null && node.contains(topmost)).toBe(true);
      await expect(topmost !== null && line.contains(topmost)).toBe(false);
    }
    await expectArrowPointsAtTarget(() => linePair(canvasElement));
  },
};

/**
 * In a right-to-left interview the first node is on the right, so the line
 * grows from the right and the arrowhead points left. Unanswered, the line is
 * hidden at its left end.
 */
export const DirectedRightToLeft: Story = {
  args: { direction: 'forward' },
  globals: { appDirection: 'rtl' },
  play: async ({ canvasElement }) => {
    const line = await revealedLine(canvasElement);
    await expect(getComputedStyle(line).direction).toBe('rtl');
    await expect(getComputedStyle(line).backgroundImage).toContain('to left');
    await expect(getComputedStyle(line).backgroundPosition).toBe('0% 100%');
    const arrowhead = line.querySelector('[data-pair-arrowhead]');
    if (!arrowhead) throw new Error('The directed pair has no arrowhead.');
    // Mirrored, so it still points from the first node to the second.
    await expect(getComputedStyle(arrowhead).scale).toBe('-1 1');
    await expectArrowPointsAtTarget(() => linePair(canvasElement));
  },
};

export const DirectedWithEdgeRightToLeft: Story = {
  args: { direction: 'forward', hasEdge: true },
  globals: { appDirection: 'rtl' },
  play: async ({ canvasElement }) => {
    const line = await revealedLine(canvasElement);
    await waitFor(() =>
      expect(getComputedStyle(line).backgroundPosition).toBe('100% 100%'),
    );
  },
};
