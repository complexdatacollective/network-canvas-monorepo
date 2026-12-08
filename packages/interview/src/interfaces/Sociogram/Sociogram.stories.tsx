import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { SuperJSON } from 'superjson';

import { SyntheticInterview } from '@codaco/protocol-utilities';

import StoryInterviewShell from '../../storybook-support/StoryInterviewShell';

function createSociogramInterview(seed: number) {
  const si = new SyntheticInterview(seed);
  const nt = si.addNodeType({ name: 'Person' });
  const layoutVar = nt.addVariable({
    type: 'layout',
    name: 'Sociogram Layout',
  });
  const highlightVar = nt.addVariable({
    type: 'boolean',
    name: 'Close Friend',
  });
  const et = si.addEdgeType({ name: 'Friendship' });
  return { si, nt, layoutVar, highlightVar, et };
}

function SociogramStoryWrapper({
  buildFn,
}: {
  buildFn: () => SyntheticInterview;
}) {
  const interview = useMemo(() => buildFn(), [buildFn]);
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

const meta: Meta = {
  title: 'Interfaces/Sociogram',
  parameters: {
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj;

// --- Stories ---

const buildDefault = () => {
  const { si, layoutVar } = createSociogramInterview(1);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', { initialNodes: { count: 5 } });
  stage.addPrompt({ layout: { layoutVariable: layoutVar.id } });
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const Default: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildDefault} />,
};

const buildEmptyNetwork = () => {
  const { si, layoutVar } = createSociogramInterview(2);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram');
  stage.addPrompt({ layout: { layoutVariable: layoutVar.id } });
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const EmptyNetwork: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildEmptyNetwork} />,
};

const buildWithUnplacedNodes = () => {
  const { si, layoutVar } = createSociogramInterview(3);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', { initialNodes: { count: 6 } });
  stage.addPrompt({ layout: { layoutVariable: layoutVar.id } });
  for (let i = 3; i < 6; i++) {
    si.unsetNodeAttribute(i, layoutVar.id);
  }
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const WithUnplacedNodes: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildWithUnplacedNodes} />,
};

const buildWithOneUnplacedNode = () => {
  const { si, layoutVar } = createSociogramInterview(3);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', { initialNodes: { count: 4 } });
  stage.addPrompt({ layout: { layoutVariable: layoutVar.id } });
  si.unsetNodeAttribute(3, layoutVar.id);
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

/**
 * Placing the last person closes the drawer into its button, which then
 * leaves the screen. Dragging a placed person back towards the bottom of the
 * screen brings the button back, and it opens as the person reaches it.
 */
export const WithOneUnplacedNode: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildWithOneUnplacedNode} />,
};

const buildConcentricCircles = () => {
  const { si, layoutVar } = createSociogramInterview(4);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', {
    initialNodes: { count: 6 },
    background: { concentricCircles: 4, skewedTowardCenter: true },
  });
  stage.addPrompt({ layout: { layoutVariable: layoutVar.id } });
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const ConcentricCircles: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildConcentricCircles} />,
};

const buildWithEdges = () => {
  const { si, layoutVar, et } = createSociogramInterview(5);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', { initialNodes: { count: 5 } });
  stage.addPrompt({
    layout: { layoutVariable: layoutVar.id },
    edges: { create: et.id, display: [et.id] },
  });
  si.addEdges([
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 4],
    [3, 4],
  ]);
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const WithEdges: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildWithEdges} />,
};

// Regression case: diamond nodes are rendered via a rotated background layer,
// which must not affect node centering (edge endpoints, drag position).
const buildDiamondNodes = () => {
  const { si, nt, layoutVar, et } = createSociogramInterview(14);
  nt.setShape({ default: 'diamond' });
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', { initialNodes: { count: 5 } });
  stage.addPrompt({
    layout: { layoutVariable: layoutVar.id },
    edges: { create: et.id, display: [et.id] },
  });
  si.addEdges([
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 4],
    [3, 4],
  ]);
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const DiamondNodes: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildDiamondNodes} />,
  // Asserts the regression invariant: every edge endpoint (drawn at the
  // node's stored position) coincides with the center of that node's
  // bounding box, i.e. the diamond's rotated background layer does not
  // shift the visual center.
  play: async ({ canvasElement }) => {
    const sociogram = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>(
        '[data-testid="sociogram"]',
      );
      expect(el).not.toBeNull();
      return el!;
    });

    // EdgeLayer creates the lines on mount but only positions them on the
    // next animation frame, so wait until every endpoint is populated.
    const lines = await waitFor(() => {
      const found = [
        ...sociogram.querySelectorAll<SVGLineElement>(
          'svg[viewBox="0 0 1 1"] line',
        ),
      ];
      expect(found).toHaveLength(5);
      for (const line of found) {
        expect(line.getAttribute('x1')).not.toBeNull();
      }
      return found;
    });

    // Canvas nodes are the buttons positioned via inline left/top.
    const nodeCenters = [
      ...sociogram.querySelectorAll<HTMLButtonElement>('button[aria-label]'),
    ]
      .filter((button) => button.style.left !== '')
      .map((button) => {
        const rect = button.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      });
    expect(nodeCenters).toHaveLength(5);

    const svgRect = sociogram
      .querySelector('svg[viewBox="0 0 1 1"]')!
      .getBoundingClientRect();

    for (const line of lines) {
      for (const [xAttr, yAttr] of [
        ['x1', 'y1'],
        ['x2', 'y2'],
      ] as const) {
        const x =
          svgRect.left + Number(line.getAttribute(xAttr)) * svgRect.width;
        const y =
          svgRect.top + Number(line.getAttribute(yAttr)) * svgRect.height;
        const distanceToNearestCenter = Math.min(
          ...nodeCenters.map((c) => Math.hypot(c.x - x, c.y - y)),
        );
        expect(distanceToNearestCenter).toBeLessThan(2);
      }
    }
  },
};

const buildWithHighlighting = () => {
  const { si, layoutVar, highlightVar } = createSociogramInterview(6);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', { initialNodes: { count: 6 } });
  stage.addPrompt({
    layout: { layoutVariable: layoutVar.id },
    highlight: { variable: highlightVar.id },
  });
  const hlValues = [true, false, true, null, true, false];
  hlValues.forEach((v, i) => {
    if (v === null) {
      si.unsetNodeAttribute(i, highlightVar.id);
    } else {
      si.setNodeAttribute(i, highlightVar.id, v);
    }
  });
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const WithHighlighting: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildWithHighlighting} />,
};

const buildAutomaticLayout = () => {
  const { si, layoutVar, et } = createSociogramInterview(7);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', {
    initialNodes: { count: 8 },
    behaviours: { automaticLayout: true },
  });
  stage.addPrompt({
    layout: { layoutVariable: layoutVar.id },
    edges: { create: et.id, display: [et.id] },
  });
  si.addEdges([
    [0, 1],
    [0, 2],
    [1, 2],
    [3, 4],
    [4, 5],
    [6, 7],
  ]);
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const AutomaticLayout: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildAutomaticLayout} />,
};

const buildMultiplePrompts = () => {
  const { si, layoutVar, highlightVar } = createSociogramInterview(8);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', { initialNodes: { count: 5 } });
  stage.addPrompt({ layout: { layoutVariable: layoutVar.id } });
  stage.addPrompt({
    text: 'Now highlight people who are close friends.',
    layout: { layoutVariable: layoutVar.id },
    highlight: { variable: highlightVar.id },
  });
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const MultiplePrompts: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildMultiplePrompts} />,
};

const buildManyNodes = () => {
  const { si, layoutVar } = createSociogramInterview(9);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', { initialNodes: { count: 10 } });
  stage.addPrompt({ layout: { layoutVariable: layoutVar.id } });
  si.addEdges([
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 8],
    [8, 9],
    [0, 4],
    [1, 6],
    [2, 8],
  ]);
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const ManyNodes: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildManyNodes} />,
};

const buildBackgroundImage = () => {
  const { si, layoutVar } = createSociogramInterview(10);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const bgAssetId = 'bg-map-1';
  const stage = si.addStage('Sociogram', {
    initialNodes: { count: 5 },
    background: { image: bgAssetId },
  });
  stage.addPrompt({ layout: { layoutVariable: layoutVar.id } });
  si.addAsset({
    assetId: bgAssetId,
    url: 'https://picsum.photos/seed/sociogram/1200/1200',
  });
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const BackgroundImage: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildBackgroundImage} />,
};

const buildAutomaticLayoutLarge = () => {
  const { si, layoutVar, et } = createSociogramInterview(11);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', {
    initialNodes: { count: 20 },
    behaviours: { automaticLayout: true },
  });
  stage.addPrompt({
    layout: { layoutVariable: layoutVar.id },
    edges: { create: et.id, display: [et.id] },
  });
  si.addEdges([
    [0, 1],
    [1, 2],
    [2, 3],
    [4, 5],
    [6, 7],
    [8, 9],
    [10, 11],
    [12, 13],
    [14, 15],
    [16, 17],
    [0, 9],
    [4, 14],
  ]);
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const AutomaticLayoutLarge: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildAutomaticLayoutLarge} />,
};

const buildEdgesAndHighlighting = () => {
  const { si, layoutVar, highlightVar, et } = createSociogramInterview(12);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', { initialNodes: { count: 6 } });
  stage.addPrompt({
    text: 'Draw lines between people who know each other and highlight close friends.',
    layout: { layoutVariable: layoutVar.id },
    edges: { create: et.id, display: [et.id] },
    highlight: { variable: highlightVar.id },
  });
  const hlValues = [true, false, true, false, true, false];
  hlValues.forEach((v, i) => {
    si.setNodeAttribute(i, highlightVar.id, v);
  });
  si.addEdges([
    [0, 2],
    [0, 4],
    [2, 4],
    [1, 3],
  ]);
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const EdgesAndHighlighting: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildEdgesAndHighlighting} />,
};

const buildLongPrompt = () => {
  const { si, layoutVar } = createSociogramInterview(13);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', { initialNodes: { count: 5 } });
  stage.addPrompt({
    text: 'Position each person on the map based on how emotionally close you feel to them. Place people you feel very close to near the center and those you feel less connected with further out.',
    layout: { layoutVariable: layoutVar.id },
  });
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

export const LongPrompt: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildLongPrompt} />,
};

const buildAllPlaced = () => {
  const { si, layoutVar } = createSociogramInterview(12);
  si.addInformationStage({ title: 'Welcome', text: 'Before the main stage.' });
  const stage = si.addStage('Sociogram', { initialNodes: { count: 4 } });
  stage.addPrompt({ layout: { layoutVariable: layoutVar.id } });
  for (let i = 0; i < 4; i++) {
    si.setNodeAttribute(i, layoutVar.id, { x: 0.2 + i * 0.15, y: 0.35 });
  }
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
};

// With every node placed the drawer is empty, so it moves off the screen and
// out of reach. A focused canvas node can still be returned to it with
// Delete/Backspace, which brings the drawer back.
export const UnplaceNodes: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildAllPlaced} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const node = await waitFor(() => {
      const placed = canvasElement.querySelector<HTMLButtonElement>(
        '[data-zone-id="sociogram-canvas"] button[aria-label]',
      );
      expect(placed).not.toBeNull();
      return placed!;
    });
    // With everyone placed, the drawer is a count for screen readers alone.
    await expect(canvas.getByText('0 unplaced')).toBeInTheDocument();
    await expect(
      canvasElement.querySelector('[data-zone-id="node-drawer"]'),
    ).toBeNull();

    node.focus();
    await userEvent.keyboard('{Delete}');

    // The person is back in the drawer, which opens in the bottom row.
    await canvas.findByRole('button', { name: /1 unplaced collapse drawer/i });
  },
};

/**
 * Collapsed, the drawer is a segment at the start of the navigation cluster.
 * Open, it replaces that segment with a row of the people waiting, centred in
 * the bottom row and floating over the canvas.
 */
export const DrawerInTheNavigation: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildWithUnplacedNodes} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const collapse = await canvas.findByRole('button', {
      name: /3 unplaced collapse drawer/i,
    });
    const open = canvasElement.querySelector('div[data-zone-id="node-drawer"]');
    if (!open) throw new Error('The open drawer is not rendered.');
    // Centred on the whole screen, as the bottom row's one centred item.
    await waitFor(() => {
      const rect = open.getBoundingClientRect();
      const { clientWidth } = canvasElement.ownerDocument.documentElement;
      expect(
        Math.abs(rect.left + rect.width / 2 - clientWidth / 2),
      ).toBeLessThan(2);
    });

    await userEvent.click(collapse);
    const segment = await within(
      canvas.getByRole('group', { name: 'Screen controls' }),
    ).findByRole('button', { name: /3 unplaced expand drawer/i });
    await waitFor(() => expect(segment).toHaveFocus());
    await expect(
      canvasElement.querySelector('div[data-zone-id="node-drawer"]'),
    ).toBeNull();

    await userEvent.click(segment);
    await waitFor(() =>
      expect(
        canvas.getByRole('button', { name: /3 unplaced collapse drawer/i }),
      ).toHaveFocus(),
    );
  },
};

/**
 * The prompt card minimises to a large button at the top end, and that
 * button restores it. Minimised, the prompt is not on the page. Each button
 * hands focus to the one that replaces it.
 */
export const CollapsiblePromptPanel: Story = {
  render: () => <SociogramStoryWrapper buildFn={buildDefault} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const hide = await canvas.findByRole('button', {
      name: 'Hide instructions',
    });
    await expect(hide).toHaveAttribute('aria-expanded', 'true');
    const contentId = hide.getAttribute('aria-controls');
    const content = () =>
      contentId ? canvasElement.ownerDocument.getElementById(contentId) : null;
    await expect(content()).not.toBeNull();

    await userEvent.click(hide);
    const show = await canvas.findByRole('button', {
      name: 'Show instructions',
    });
    await expect(show).toHaveAttribute('aria-expanded', 'false');
    await expect(show).toHaveAttribute('aria-controls', contentId);
    await waitFor(() => expect(show).toHaveFocus());
    await waitFor(() => expect(content()).toBeNull());

    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(content()).not.toBeNull());
    const hideAgain = canvas.getByRole('button', { name: 'Hide instructions' });
    await expect(hideAgain).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(hideAgain).toHaveFocus());
  },
};
