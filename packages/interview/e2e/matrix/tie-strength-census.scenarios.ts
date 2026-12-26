import { SyntheticInterview } from '@codaco/protocol-utilities';
import { dynamicValueNameFor } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { expect } from '../fixtures/matrix-test.js';
import { TieStrengthCensusFixture } from '../fixtures/tie-strength-census-fixture.js';
import { e2eVariableId } from '../helpers/codebook-ids.js';
import type { InterfaceScenarios } from './types.js';

// The ids of the variables these scenarios name.
const CLOSENESS = e2eVariableId('closeness');
const LEVEL = e2eVariableId('level');
const STRENGTH = e2eVariableId('strength');

// Ordinal option set reused by most scenarios. Values seed the option-card
// `data-value`s; labels seed the rendered card text.
const STRENGTH_OPTIONS = [
  { label: 'Weak', value: 1 },
  { label: 'Moderate', value: 2 },
  { label: 'Strong', value: 3 },
];

/**
 * NOTE (deviations from the plan section, forced by observed behaviour):
 *
 * - Every scenario sets `seedNetwork: true`. A census cannot create alters, so
 *   its pairs come entirely from the seeded network; `buildSyntheticPayload`
 *   only installs the builder's nodes/edges when `seedNetwork` is true
 *   (synthetic-payload.ts:147-149), otherwise the interview starts empty and
 *   the stage has no pairs and navigation passes it.
 * - Edge attributes are keyed by the codebook variable id, and network
 *   entities use the `_uid`/`attributes` shared-consts keys — not literal
 *   `.id`/`.Strength`. Codebook ids are UUIDs, so each edge variable is given
 *   a fixed id from `e2eVariableId` that the assertions can read.
 * - `addEdge`/`updateEdge` are async thunks, so post-mutation network reads are
 *   wrapped in `expect.poll` rather than read synchronously.
 * - The e2e host mounts Shell without stage navigation (App.tsx:151-161), so
 *   there is no stages menu; the label/interviewScript dead-config scenario
 *   asserts by absence instead of opening a menu.
 * - `edge-color-custom` seeds the edge instead of clicking, so the connector's
 *   showEdge state is deterministic and not racing the 350ms auto-advance.
 */
export const tieStrengthCensusScenarios: InterfaceScenarios = {
  interfaceType: 'TieStrengthCensus',
  scenarios: [
    {
      id: 'opens-on-first-pair-and-first-selection',
      covers: [
        'id',
        'label',
        'interviewScript',
        'prompts[].createEdge',
        'prompts[].text',
        'codebook.edge.variable.options',
        'codebook.edge.color',
      ],
      smoke: true,
      visual: true,
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({ name: 'Person' });
        const friendship = synth.addEdgeType({ name: 'Friendship' });
        friendship.addVariable({
          id: STRENGTH,
          name: 'Strength',
          type: 'ordinal',
          options: STRENGTH_OPTIONS,
        });
        const stage = synth.addStage('TieStrengthCensus', {
          label: 'Rate Relationships (menu)',
          interviewScript: 'Internal note: use a warm tone.',
          initialNodes: { count: 3 },
        });
        stage.addPrompt({
          text: 'How close are these two people?',
          createEdge: friendship.id,
          edgeVariable: STRENGTH,
          negativeLabel: 'Not close',
        });
        return synth;
      },
      run: async ({ page, interview, protocol }) => {
        const tsc = new TieStrengthCensusFixture(page);

        // The stage opens directly on its first pair.
        await tsc.waitForFirstPair();
        // label is menu-only config; interviewScript is authoring-only.
        await expect(page.getByText('Rate Relationships (menu)')).toHaveCount(
          0,
        );
        await expect(
          page.getByText('Internal note: use a warm tone.'),
        ).toHaveCount(0);

        const options = page.getByRole('option');
        await expect(options).toHaveCount(4);
        await expect(options.nth(0)).toHaveAttribute('data-value', '1');
        await expect(options.nth(0)).toHaveText(/Weak/);
        await expect(options.nth(1)).toHaveAttribute('data-value', '2');
        await expect(options.nth(1)).toHaveText(/Moderate/);
        await expect(options.nth(2)).toHaveAttribute('data-value', '3');
        await expect(options.nth(2)).toHaveText(/Strong/);
        await expect(options.nth(3)).toHaveText(/Not close/);

        const [fromName, toName] = await tsc.getPairLabels();
        await tsc.selectOption(2);

        await expect
          .poll(
            async () =>
              (await protocol.getNetworkState(interview.interviewId))?.edges
                .length ?? 0,
          )
          .toBe(1);

        const network = await protocol.getNetworkState(interview.interviewId);
        const edge = network!.edges[0]!;
        expect(edge[entityAttributesProperty][STRENGTH]).toBe(2);
        expect(edge.type).toBeTruthy();

        const fromNode = network!.nodes.find(
          (n) => n[entityPrimaryKeyProperty] === edge.from,
        );
        const toNode = network!.nodes.find(
          (n) => n[entityPrimaryKeyProperty] === edge.to,
        );
        expect(Object.values(fromNode![entityAttributesProperty])).toContain(
          fromName,
        );
        expect(Object.values(toNode![entityAttributesProperty])).toContain(
          toName,
        );

        await tsc.waitForPairChange([fromName, toName]);
      },
    },
    {
      id: 'subject-type-scoping',
      covers: ['prompts[].nodeTypes'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const person = synth.addNodeType({ name: 'Person' });
        const place = synth.addNodeType({ name: 'Place' });
        const placeName = place.addVariable({ type: 'text', name: 'name' });
        const friendship = synth.addEdgeType({ name: 'Friendship' });
        friendship.addVariable({
          id: STRENGTH,
          name: 'Strength',
          type: 'ordinal',
          options: STRENGTH_OPTIONS,
        });
        const censusStage = synth.addStage('TieStrengthCensus', {
          label: 'Rate Relationships',
          initialNodes: { count: 3 },
        });
        censusStage.addPrompt({
          text: 'How close are these two people?',
          createEdge: friendship.id,
          nodeTypes: [person.id],
          edgeVariable: STRENGTH,
          negativeLabel: 'Not close',
        });
        // Two Place nodes that must never be paired or connected.
        synth.addManualNode(censusStage.id, place.id, 'place-alpha', {
          [placeName.id]: 'Alpha Place',
        });
        synth.addManualNode(censusStage.id, place.id, 'place-beta', {
          [placeName.id]: 'Beta Place',
        });
        synth.addInformationStage({
          title: 'Scoping Complete',
          text: 'You have finished the census.',
        });
        return synth;
      },
      run: async ({ page, interview, protocol }) => {
        const tsc = new TieStrengthCensusFixture(page);
        await tsc.waitForFirstPair();

        const collected: [string, string][] = [];
        for (let i = 0; i < 3; i++) {
          const labels = await tsc.getPairLabels();
          collected.push(labels);
          await tsc.selectOption(2);
          if (i < 2) {
            await tsc.waitForPairChange(labels);
          } else {
            await expect(
              page.getByRole('heading', { name: 'Scoping Complete' }),
            ).toBeVisible();
          }
        }

        // No pair ever surfaced a Place node's name.
        for (const [a, b] of collected) {
          for (const placeLabel of ['Alpha Place', 'Beta Place']) {
            expect(a).not.toContain(placeLabel);
            expect(b).not.toContain(placeLabel);
          }
        }

        await expect
          .poll(
            async () =>
              (await protocol.getNetworkState(interview.interviewId))?.edges
                .length ?? 0,
          )
          .toBe(3);

        const network = await protocol.getNetworkState(interview.interviewId);
        const placeUids = new Set(['place-alpha', 'place-beta']);
        const personUids = new Set(
          network!.nodes
            .map((n) => n[entityPrimaryKeyProperty])
            .filter((uid) => !placeUids.has(uid)),
        );
        expect(personUids.size).toBe(3);
        for (const edge of network!.edges) {
          expect(personUids.has(edge.from)).toBe(true);
          expect(personUids.has(edge.to)).toBe(true);
        }
      },
    },
    {
      id: 'prompts-multiple-and-sibling-scoping',
      covers: [
        'prompts[].multiple',
        'sibling-prompt-scoping',
        'prompts[].edgeVariable',
      ],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({ name: 'Person' });
        const friendship = synth.addEdgeType({ name: 'Friendship' });
        friendship.addVariable({
          id: STRENGTH,
          name: 'Strength',
          type: 'ordinal',
          options: [
            { label: 'Low', value: 1 },
            { label: 'Medium', value: 2 },
            { label: 'High', value: 3 },
          ],
        });
        friendship.addVariable({
          id: CLOSENESS,
          name: 'Closeness',
          type: 'ordinal',
          options: [
            { label: 'Distant', value: 1 },
            { label: 'Neutral', value: 2 },
            { label: 'Close', value: 3 },
          ],
        });
        const stage = synth.addStage('TieStrengthCensus', {
          label: 'Rate Relationships',
          initialNodes: { count: 3 },
        });
        stage.addPrompt({
          text: 'Prompt A text',
          createEdge: friendship.id,
          edgeVariable: STRENGTH,
          negativeLabel: 'No Friendship',
        });
        stage.addPrompt({
          text: 'Prompt B text',
          createEdge: friendship.id,
          edgeVariable: CLOSENESS,
          negativeLabel: 'No Closeness',
        });
        synth.addInformationStage({
          title: 'Census Complete',
          text: 'All done.',
        });
        return synth;
      },
      run: async ({ page, interview, protocol, stage }) => {
        const tsc = new TieStrengthCensusFixture(page);
        await tsc.waitForFirstPair();
        // One pip per prompt.
        await expect(page.locator('[data-active]')).toHaveCount(2);

        const pair1Labels = await tsc.getPairLabels();
        let previousLabels = pair1Labels;
        for (const value of [2, 1, 3]) {
          await tsc.selectOption(value);
          await tsc.waitForPairChange(previousLabels);
          previousLabels = await tsc.getPairLabels();
        }

        // Prompt B: pairIndex reset to pair 1.
        await expect(stage.getPrompt('Prompt B text')).toBeVisible();
        await expect.poll(() => tsc.getPairLabels()).toEqual(pair1Labels);

        // Sibling scoping: the Friendship edge already exists (created by
        // prompt A), yet prompt B's edgeVariable is unset, so nothing is
        // pre-selected.
        for (const value of [1, 2, 3]) {
          await expect(tsc.getOption(value)).toHaveAttribute(
            'aria-selected',
            'false',
          );
        }

        // Response-required still fires despite the pre-existing edge.
        const before = await protocol.getNetworkState(interview.interviewId);
        await page.getByTestId('next-button').click();
        await expect(
          page.getByText('You must answer this question before continuing.'),
        ).toBeVisible();
        const afterToast = await protocol.getNetworkState(
          interview.interviewId,
        );
        expect(afterToast?.edges.length).toBe(before?.edges.length);

        previousLabels = pair1Labels;
        for (const value of [1, 2, 3]) {
          await tsc.selectOption(value);
          if (value !== 3) {
            await tsc.waitForPairChange(previousLabels);
            previousLabels = await tsc.getPairLabels();
          }
        }

        await expect
          .poll(
            async () =>
              (await protocol.getNetworkState(interview.interviewId))?.edges
                .length ?? 0,
          )
          .toBe(3);

        const network = await protocol.getNetworkState(interview.interviewId);
        // One Friendship edge per pair, each carrying BOTH prompt variables.
        for (const edge of network!.edges) {
          expect(edge[entityAttributesProperty][STRENGTH]).toBeDefined();
          expect(edge[entityAttributesProperty][CLOSENESS]).toBeDefined();
        }
      },
    },
    {
      id: 'response-required-validation',
      covers: ['response-required-validation'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({ name: 'Person' });
        const friendship = synth.addEdgeType({ name: 'Friendship' });
        friendship.addVariable({
          id: STRENGTH,
          name: 'Strength',
          type: 'ordinal',
          options: STRENGTH_OPTIONS,
        });
        const stage = synth.addStage('TieStrengthCensus', {
          label: 'Rate Relationships',
          initialNodes: { count: 3 },
        });
        stage.addPrompt({
          text: 'How close are these two people?',
          createEdge: friendship.id,
          edgeVariable: STRENGTH,
          negativeLabel: 'Not close',
        });
        return synth;
      },
      run: async ({ page, interview, protocol }) => {
        const tsc = new TieStrengthCensusFixture(page);
        await tsc.waitForFirstPair();
        const pairLabelsBefore = await tsc.getPairLabels();

        await interview.nextButton.click();

        await expect(
          page.getByText('You must answer this question before continuing.'),
        ).toBeVisible();
        await expect.poll(() => tsc.getPairLabels()).toEqual(pairLabelsBefore);

        await expect
          .poll(
            async () =>
              (await protocol.getNetworkState(interview.interviewId))?.edges
                .length ?? 0,
          )
          .toBe(0);
      },
    },
    {
      id: 'edge-variable-write-then-update-via-back',
      covers: ['prompts[].edgeVariable', 'auto-advance-timing'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({ name: 'Person' });
        const friendship = synth.addEdgeType({ name: 'Friendship' });
        friendship.addVariable({
          id: STRENGTH,
          name: 'Strength',
          type: 'ordinal',
          options: STRENGTH_OPTIONS,
        });
        const stage = synth.addStage('TieStrengthCensus', {
          label: 'Rate Relationships',
          initialNodes: { count: 3 },
        });
        stage.addPrompt({
          text: 'How close are these two people?',
          createEdge: friendship.id,
          edgeVariable: STRENGTH,
          negativeLabel: 'Not close',
        });
        return synth;
      },
      run: async ({ page, interview, protocol }) => {
        const tsc = new TieStrengthCensusFixture(page);
        await tsc.waitForFirstPair();
        const pair1Labels = await tsc.getPairLabels();

        await tsc.selectOption(2);
        await expect
          .poll(
            async () =>
              (await protocol.getNetworkState(interview.interviewId))?.edges
                .length ?? 0,
          )
          .toBe(1);
        let network = await protocol.getNetworkState(interview.interviewId);
        const edgeId = network!.edges[0]![entityPrimaryKeyProperty];
        expect(network!.edges[0]![entityAttributesProperty][STRENGTH]).toBe(2);

        // Auto-advance fired on the real 350ms timer.
        await tsc.waitForPairChange(pair1Labels);

        await page.getByTestId('previous-button').click();
        await expect.poll(() => tsc.getPairLabels()).toEqual(pair1Labels);
        await expect(tsc.getOption(2)).toHaveAttribute('aria-selected', 'true');

        await tsc.selectOption(3);
        // updateEdge (not a second addEdge): same edge id, new value.
        await expect
          .poll(async () => {
            const net = await protocol.getNetworkState(interview.interviewId);
            return net?.edges[0]?.[entityAttributesProperty][STRENGTH];
          })
          .toBe(3);
        network = await protocol.getNetworkState(interview.interviewId);
        expect(network!.edges).toHaveLength(1);
        expect(network!.edges[0]![entityPrimaryKeyProperty]).toBe(edgeId);
      },
    },
    {
      id: 'pre-selection-and-decline',
      covers: [
        'pre-selection',
        'prompts[].negativeLabel',
        'backwards-navigation',
      ],
      visual: true,
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({ name: 'Person' });
        const friendship = synth.addEdgeType({ name: 'Friendship' });
        friendship.addVariable({
          id: STRENGTH,
          name: 'Strength',
          type: 'ordinal',
          options: STRENGTH_OPTIONS,
        });
        const stage = synth.addStage('TieStrengthCensus', {
          label: 'Rate Relationships',
          initialNodes: { count: 3 },
        });
        stage.addPrompt({
          text: 'How close are these two people?',
          createEdge: friendship.id,
          edgeVariable: STRENGTH,
          negativeLabel: 'Not close',
        });
        // Pre-seed an edge on pair 1 (nodes[0]-nodes[1]) with Strength = 3.
        synth.addEdges([[0, 1]], friendship.id);
        synth.setEdgeAttribute(0, STRENGTH, 3);
        return synth;
      },
      run: async ({ page, interview, protocol }) => {
        const tsc = new TieStrengthCensusFixture(page);
        await tsc.waitForFirstPair();
        const pair1Labels = await tsc.getPairLabels();

        // Pre-selection reflects the seeded edge value and connector state.
        await expect(tsc.getOption(3)).toHaveAttribute('aria-selected', 'true');
        expect(await tsc.isConnectorShowingEdge()).toBe(true);

        const networkBefore = await protocol.getNetworkState(
          interview.interviewId,
        );
        expect(networkBefore?.edges).toHaveLength(1);
        const seededEdge = networkBefore!.edges[0]!;

        await tsc.selectDecline('Not close');

        // The edge between pair 1's nodes is removed.
        await expect
          .poll(async () => {
            const net = await protocol.getNetworkState(interview.interviewId);
            return (
              net?.edges.some(
                (edge) =>
                  edge.from === seededEdge.from && edge.to === seededEdge.to,
              ) ?? false
            );
          })
          .toBe(false);

        await tsc.waitForPairChange(pair1Labels);

        await page.getByTestId('previous-button').click();
        await expect.poll(() => tsc.getPairLabels()).toEqual(pair1Labels);
        // Decline persists via stage metadata (network state alone can't show it).
        await expect(tsc.getDeclineOption('Not close')).toHaveAttribute(
          'aria-selected',
          'true',
        );
      },
    },
    {
      id: 'backwards-navigation-and-full-census-completion',
      covers: [
        'prompts[].multiple',
        'backwards-navigation',
        'stage-completion',
      ],
      slow: true,
      currentStep: 1,
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addInformationStage({ title: 'Before the stage' });
        synth.addNodeType({ name: 'Person' });
        const friendship = synth.addEdgeType({ name: 'Friendship' });
        friendship.addVariable({
          id: STRENGTH,
          name: 'Strength',
          type: 'ordinal',
          options: STRENGTH_OPTIONS,
        });
        const trust = synth.addEdgeType({ name: 'Trust' });
        trust.addVariable({
          id: LEVEL,
          name: 'Level',
          type: 'ordinal',
          options: [
            { label: 'Low', value: 1 },
            { label: 'Medium', value: 2 },
            { label: 'High', value: 3 },
          ],
        });
        const stage = synth.addStage('TieStrengthCensus', {
          label: 'Rate Relationships',
          initialNodes: { count: 3 },
        });
        stage.addPrompt({
          text: 'Rate friendship strength',
          createEdge: friendship.id,
          edgeVariable: STRENGTH,
          negativeLabel: 'No Friendship',
        });
        stage.addPrompt({
          text: 'Rate trust level',
          createEdge: trust.id,
          edgeVariable: LEVEL,
          negativeLabel: 'No Trust',
        });
        synth.addInformationStage({
          title: 'Census Complete',
          text: 'All done.',
        });
        return synth;
      },
      run: async ({ page, interview, protocol, stage }) => {
        const tsc = new TieStrengthCensusFixture(page);
        await tsc.waitForFirstPair();

        // Prompt A forward pass.
        const pair1 = await tsc.getPairLabels();
        await tsc.selectOption(2);
        await tsc.waitForPairChange(pair1);
        const pair2 = await tsc.getPairLabels();
        await tsc.selectOption(1);
        await tsc.waitForPairChange(pair2);
        const pair3 = await tsc.getPairLabels();
        await tsc.selectDecline('No Friendship');
        await tsc.waitForPairChange(pair3);

        await expect(stage.getPrompt('Rate trust level')).toBeVisible();
        await expect.poll(() => tsc.getPairLabels()).toEqual(pair1);

        // Back 1 -> prompt A pair 3 (declined).
        await page.getByTestId('previous-button').click();
        await expect(stage.getPrompt('Rate friendship strength')).toBeVisible();
        await expect.poll(() => tsc.getPairLabels()).toEqual(pair3);
        await expect(tsc.getDeclineOption('No Friendship')).toHaveAttribute(
          'aria-selected',
          'true',
        );

        // Back 2 -> pair 2 (Strength = 1).
        await page.getByTestId('previous-button').click();
        await expect.poll(() => tsc.getPairLabels()).toEqual(pair2);
        await expect(tsc.getOption(1)).toHaveAttribute('aria-selected', 'true');

        // Back 3 -> pair 1 (Strength = 2).
        await page.getByTestId('previous-button').click();
        await expect.poll(() => tsc.getPairLabels()).toEqual(pair1);
        await expect(tsc.getOption(2)).toHaveAttribute('aria-selected', 'true');

        // Back 4 -> leaves the stage for the one before it.
        await page.getByTestId('previous-button').click();
        await expect(page).toHaveURL(/step=0/);
        await expect(
          page.getByRole('heading', { name: 'Before the stage' }),
        ).toBeVisible();

        // Re-enter and advance through prompt A; every pair is already answered.
        await interview.next();
        await tsc.waitForFirstPair();
        await expect.poll(() => tsc.getPairLabels()).toEqual(pair1);
        await page.getByTestId('next-button').click();
        await tsc.waitForPairChange(pair1);
        await page.getByTestId('next-button').click();
        await tsc.waitForPairChange(pair2);
        await page.getByTestId('next-button').click();
        await tsc.waitForPairChange(pair3);

        await expect(stage.getPrompt('Rate trust level')).toBeVisible();
        await expect.poll(() => tsc.getPairLabels()).toEqual(pair1);

        // Prompt B forward pass.
        await tsc.selectDecline('No Trust');
        await tsc.waitForPairChange(pair1);
        await tsc.selectOption(3);
        await tsc.waitForPairChange(pair2);
        await tsc.selectOption(1);

        // Full census completion advances to the following stage.
        await expect(
          page.getByRole('heading', { name: 'Census Complete' }),
        ).toBeVisible();

        await expect
          .poll(
            async () =>
              (await protocol.getNetworkState(interview.interviewId))?.edges
                .length ?? 0,
          )
          .toBe(4);

        const network = await protocol.getNetworkState(interview.interviewId);
        const uidFor = (label: string): string | undefined =>
          network!.nodes.find((n) =>
            Object.values(n[entityAttributesProperty]).includes(label),
          )?.[entityPrimaryKeyProperty];
        const edgeBetween = (
          a: string | undefined,
          b: string | undefined,
          key: string,
        ) =>
          network!.edges.find(
            (e) =>
              key in e[entityAttributesProperty] &&
              ((e.from === a && e.to === b) || (e.from === b && e.to === a)),
          );

        const [p1a, p1b] = [uidFor(pair1[0]), uidFor(pair1[1])];
        const [p2a, p2b] = [uidFor(pair2[0]), uidFor(pair2[1])];
        const [p3a, p3b] = [uidFor(pair3[0]), uidFor(pair3[1])];

        // Friendship (strength): pair 1 = 2, pair 2 = 1, pair 3 declined.
        expect(
          edgeBetween(p1a, p1b, STRENGTH)?.[entityAttributesProperty][STRENGTH],
        ).toBe(2);
        expect(
          edgeBetween(p2a, p2b, STRENGTH)?.[entityAttributesProperty][STRENGTH],
        ).toBe(1);
        expect(edgeBetween(p3a, p3b, STRENGTH)).toBeUndefined();

        // Trust (level): pair 2 = 3, pair 3 = 1, pair 1 declined.
        expect(
          edgeBetween(p2a, p2b, LEVEL)?.[entityAttributesProperty][LEVEL],
        ).toBe(3);
        expect(
          edgeBetween(p3a, p3b, LEVEL)?.[entityAttributesProperty][LEVEL],
        ).toBe(1);
        expect(edgeBetween(p1a, p1b, LEVEL)).toBeUndefined();
      },
    },
    {
      id: 'edge-color-custom',
      covers: ['codebook.edge.color'],
      visual: true,
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({ name: 'Person' });
        const friendship = synth.addEdgeType({
          name: 'Friendship',
          color: 'edge-color-seq-3',
        });
        friendship.addVariable({
          id: STRENGTH,
          name: 'Strength',
          type: 'ordinal',
          options: STRENGTH_OPTIONS,
        });
        const stage = synth.addStage('TieStrengthCensus', {
          label: 'Rate Relationships',
          initialNodes: { count: 3 },
        });
        stage.addPrompt({
          text: 'How close are these two people?',
          createEdge: friendship.id,
          edgeVariable: STRENGTH,
          negativeLabel: 'Not close',
        });
        // Seed pair 1's edge so the connector deterministically shows its edge
        // colour without racing the auto-advance timer.
        synth.addEdges([[0, 1]], friendship.id);
        synth.setEdgeAttribute(0, STRENGTH, 2);
        return synth;
      },
      run: async ({ page }) => {
        const tsc = new TieStrengthCensusFixture(page);
        await tsc.waitForFirstPair();

        await expect(tsc.getOption(2)).toHaveAttribute('aria-selected', 'true');
        // edgeColorMap['edge-color-seq-3'] === '[--edge-color:var(--edge-3)]'.
        await expect(tsc.connector.first()).toHaveClass(/edge-3/);
        expect(await tsc.isConnectorShowingEdge()).toBe(true);
      },
    },
    {
      id: 'label-and-interviewscript-menu-dead-config',
      covers: ['label', 'interviewScript'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({ name: 'Person' });
        const friendship = synth.addEdgeType({ name: 'Friendship' });
        friendship.addVariable({
          id: STRENGTH,
          name: 'Strength',
          type: 'ordinal',
          options: STRENGTH_OPTIONS,
        });
        const stage = synth.addStage('TieStrengthCensus', {
          label: 'Census menu label',
          interviewScript: 'Never rendered in the interview DOM.',
          initialNodes: { count: 3 },
        });
        stage.addPrompt({
          text: 'How close are these two people?',
          createEdge: friendship.id,
          edgeVariable: STRENGTH,
          negativeLabel: 'Not close',
        });
        return synth;
      },
      run: async ({ page }) => {
        const tsc = new TieStrengthCensusFixture(page);
        await tsc.waitForFirstPair();
        await expect(tsc.listbox).toBeVisible();

        // The e2e host mounts Shell without stage navigation, so no stages
        // menu exists; label is menu-only config and interviewScript is
        // authoring-only. Neither appears in the interview DOM.
        await expect(
          page.getByRole('button', { name: 'Go to a stage' }),
        ).toHaveCount(0);
        await expect(page.getByText('Census menu label')).toHaveCount(0);
        await expect(
          page.getByText('Never rendered in the interview DOM.'),
        ).toHaveCount(0);
      },
    },
    {
      // The pair on screen and the text that names it use the node type's
      // starting Label.
      id: 'default-labels-name-the-pair',
      covers: ['codebook.node.label=starting'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const person = synth.addNodeType({ name: 'Person' });
        const personName = person.addVariable({ name: 'name', type: 'text' });
        const friendship = synth.addEdgeType({ name: 'Friendship' });
        friendship.addVariable({
          id: STRENGTH,
          name: 'Strength',
          type: 'ordinal',
          options: STRENGTH_OPTIONS,
        });
        const stage = synth.addStage('TieStrengthCensus');
        stage.addPrompt({
          text: {
            'en-US': `How close are {${dynamicValueNameFor({ kind: 'label', role: 'dyadSource' })}} and {${dynamicValueNameFor({ kind: 'label', role: 'dyadTarget' })}}?`,
          },
          createEdge: friendship.id,
          edgeVariable: STRENGTH,
          negativeLabel: 'Not close',
          nodeTypes: [person.id],
        });
        synth.addManualNode(stage.id, person.id, 'n0', {
          [personName.id]: 'Kai',
        });
        // No name: the starting Label numbers the node among its type.
        synth.addManualNode(stage.id, person.id, 'n1', {});
        return synth;
      },
      run: async ({ page }) => {
        const tsc = new TieStrengthCensusFixture(page);
        await tsc.waitForFirstPair();
        expect(await tsc.getPairLabels()).toEqual(['Kai', 'Node 2']);
        await expect(
          page.getByText(/^How close are Kai.*and Node 2.*\?$/),
        ).toBeVisible();
      },
    },

    {
      id: 'directed-two-step',
      covers: ['directed-two-step'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const person = synth.addNodeType({ name: 'Person' });
        const name = person.addVariable({ type: 'text', name: 'name' });
        const advises = synth.addEdgeType({ name: 'Advises', directed: true });
        advises.addVariable({
          id: STRENGTH,
          name: 'Strength',
          type: 'ordinal',
          options: STRENGTH_OPTIONS,
        });
        const knows = synth.addEdgeType({ name: 'Knows' });
        knows.addVariable({
          id: CLOSENESS,
          name: 'Closeness',
          type: 'ordinal',
          options: STRENGTH_OPTIONS,
        });
        const stage = synth.addStage('TieStrengthCensus', {
          label: 'Rate Relationships',
        });
        stage.addPrompt({
          text: 'How strongly does the first person advise the second?',
          createEdge: advises.id,
          edgeVariable: STRENGTH,
          negativeLabel: 'Not at all',
        });
        stage.addPrompt({
          text: 'How close are these two people?',
          createEdge: knows.id,
          edgeVariable: CLOSENESS,
          negativeLabel: 'Not close',
        });
        synth.addManualNode(stage.id, person.id, 'p-ada', {
          [name.id]: 'Ada',
        });
        synth.addManualNode(stage.id, person.id, 'p-grace', {
          [name.id]: 'Grace',
        });
        return synth;
      },
      run: async ({ page, interview, protocol, stage }) => {
        const tsc = new TieStrengthCensusFixture(page);
        const advice = async () =>
          (await protocol.getNetworkState(interview.interviewId))?.edges
            .filter((edge) => STRENGTH in edge[entityAttributesProperty])
            .map((edge) => [
              edge.from,
              edge.to,
              edge[entityAttributesProperty][STRENGTH],
            ]);
        await tsc.waitForFirstPair();

        // One pair, asked once in each direction, back to back, each
        // direction with a strength of its own.
        await expect.poll(() => tsc.getPairLabels()).toEqual(['Ada', 'Grace']);
        await tsc.selectOption(3);
        await tsc.waitForPairChange(['Ada', 'Grace']);
        await expect.poll(() => tsc.getPairLabels()).toEqual(['Grace', 'Ada']);
        await tsc.selectOption(1);

        await expect(
          stage.getPrompt('How close are these two people?'),
        ).toBeVisible();
        await expect.poll(advice).toEqual([
          ['p-ada', 'p-grace', 3],
          ['p-grace', 'p-ada', 1],
        ]);

        // Declining one direction removes only that direction.
        await page.getByTestId('previous-button').click();
        await expect.poll(() => tsc.getPairLabels()).toEqual(['Grace', 'Ada']);
        await expect(tsc.getOption(1)).toHaveAttribute('aria-selected', 'true');
        await tsc.selectDecline('Not at all');
        await expect.poll(advice).toEqual([['p-ada', 'p-grace', 3]]);
      },
    },
    {
      id: 'endpoint-rule-pairs',
      covers: ['endpoint-rule-pairs'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const person = synth.addNodeType({ name: 'Person' });
        const personName = person.addVariable({ type: 'text', name: 'name' });
        const place = synth.addNodeType({ name: 'Place' });
        const placeName = place.addVariable({ type: 'text', name: 'name' });
        const visits = synth.addEdgeType({
          name: 'Visits',
          directed: true,
          endpointRules: [{ sourceType: person.id, targetType: place.id }],
        });
        visits.addVariable({
          id: STRENGTH,
          name: 'Frequency',
          type: 'ordinal',
          options: STRENGTH_OPTIONS,
        });
        const stage = synth.addStage('TieStrengthCensus', {
          label: 'Rate Relationships',
        });
        stage.addPrompt({
          text: 'How often does this person visit this place?',
          createEdge: visits.id,
          nodeTypes: [person.id, place.id],
          edgeVariable: STRENGTH,
          negativeLabel: 'Never',
        });
        synth.addManualNode(stage.id, person.id, 'p-ada', {
          [personName.id]: 'Ada',
        });
        synth.addManualNode(stage.id, person.id, 'p-grace', {
          [personName.id]: 'Grace',
        });
        synth.addManualNode(stage.id, place.id, 'pl-cafe', {
          [placeName.id]: 'Cafe',
        });
        synth.addInformationStage({ title: 'After the stage' });
        return synth;
      },
      run: async ({ page, interview, protocol }) => {
        const tsc = new TieStrengthCensusFixture(page);
        await tsc.waitForFirstPair();

        // Only a person may visit a place: two people are never asked about,
        // and the place is never the first of a pair.
        await expect.poll(() => tsc.getPairLabels()).toEqual(['Ada', 'Cafe']);
        await tsc.selectOption(2);
        await tsc.waitForPairChange(['Ada', 'Cafe']);
        await expect.poll(() => tsc.getPairLabels()).toEqual(['Grace', 'Cafe']);
        await tsc.selectDecline('Never');

        await expect(
          page.getByRole('heading', { name: 'After the stage' }),
        ).toBeVisible();
        const network = await protocol.getNetworkState(interview.interviewId);
        expect(
          network?.edges.map((edge) => [
            edge.from,
            edge.to,
            edge[entityAttributesProperty][STRENGTH],
          ]),
        ).toEqual([['p-ada', 'pl-cafe', 2]]);
      },
    },
  ],
};
