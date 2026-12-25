import { SyntheticInterview } from '@codaco/protocol-utilities';
import {
  asEntityAttributeReference,
  createConditionId,
  createFunctionId,
  createProtocolObjectId,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';

import { DyadCensusFixture } from '../fixtures/dyad-census-fixture.js';
import { expect } from '../fixtures/matrix-test.js';
import type { InterfaceScenarios } from './types.js';

/**
 * DyadCensus configuration matrix.
 *
 * Notes on deviations from the plan, pinned to observed behaviour:
 * - Every scenario that relies on seeded nodes sets `seedNetwork: true`. The
 *   synthetic-payload adapter strips `network.nodes`/`edges` unless
 *   `seedNetwork` is set (synthetic-payload.ts:147-149), so `initialNodes`
 *   /`addManualNode` only materialise when the network is seeded. Without it a
 *   DyadCensus has zero pairs and navigation passes it.
 * - `getStageMetadata(step)` is read at the DyadCensus's actual step index
 *   (updateStageMetadata keys by the live `currentStep` — DyadCensus.tsx +
 *   session.ts:858-867). That is 0 when the DyadCensus is the only stage and 1
 *   when flanked by an Information stage — not always 1.
 * - Backwards navigation is exercised within a prompt (pair N -> pair N-1),
 *   handled internally by the stage's `useBeforeNext`, and from the first
 *   pair of the first prompt, which leaves the stage for the one before it.
 */
export const dyadCensusScenarios: InterfaceScenarios = {
  interfaceType: 'DyadCensus',
  scenarios: [
    {
      id: 'opens-on-first-pair-and-yes-creates-edge',
      covers: [
        'type',
        'id',
        'label',
        'interviewScript',
        'prompts[].id',
        'prompts[].text',
        'prompts[].createEdge=yes-path',
      ],
      smoke: true,
      visual: true,
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({ name: 'Person' });
        synth
          .addStage('DyadCensus', {
            label: 'DYAD SENTINEL',
            interviewScript: 'SCRIPT SENTINEL',
            initialNodes: { count: 3 },
          })
          .addPrompt({ text: 'Do they **know** each other?' });
        return synth;
      },
      run: async ({ page, protocol, interview }) => {
        const dc = new DyadCensusFixture(page);

        // The stage opens directly on its first pair.
        await dc.waitForFirstPair();
        await expect(page.locator('strong', { hasText: 'know' })).toBeVisible();

        // label/interviewScript are author-facing only: never rendered.
        await expect(page.getByText('DYAD SENTINEL')).toHaveCount(0);
        await expect(page.getByText('SCRIPT SENTINEL')).toHaveCount(0);

        const pair0 = await dc.getPairLabels();
        await dc.selectYes();

        await expect
          .poll(
            async () =>
              (await protocol.getNetworkState(interview.interviewId))?.edges
                .length ?? 0,
          )
          .toBe(1);
        const network = await protocol.getNetworkState(interview.interviewId);
        const edge = network!.edges[0]!;
        // Endpoints are node uids, not labels — assert shape rather than label
        // identity; the single-edge count is the meaningful invariant.
        expect([edge.from, edge.to]).toHaveLength(2);

        await dc.waitForPairChange(pair0);
      },
    },

    {
      id: 'no-answer-validation-and-negative-metadata',
      covers: ['answer-required-validation', 'prompts[].createEdge=no-path'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({ name: 'Person' });
        const friend = synth.addEdgeType({ name: 'Friend' });
        synth
          .addStage('DyadCensus', {
            initialNodes: { count: 2 },
          })
          .addPrompt({
            text: 'Do they know each other?',
            createEdge: friend.id,
          });
        return synth;
      },
      run: async ({ page, protocol, interview }) => {
        const dc = new DyadCensusFixture(page);
        await dc.waitForFirstPair();

        // Forward with no answer: blocked, a hint on Next, still on the pair.
        await page.getByTestId('next-button').click();
        await expect(
          page.getByText('You must answer this question before continuing.'),
        ).toBeVisible();
        await expect(dc.yesOption).toBeVisible();

        // No records a negative per-prompt answer and creates no edge.
        await dc.selectNo();
        await expect
          .poll(
            async () =>
              (await protocol.getNetworkState(interview.interviewId))?.edges
                .length ?? 0,
          )
          .toBe(0);
        const metadata = await dc.getStageMetadata(0);
        expect(metadata).toHaveLength(1);
        expect(metadata[0]![0]).toBe(0);
        expect(metadata[0]![3]).toBe(false);
      },
    },

    {
      id: 'toggle-delete-idempotence-and-back-out-of-stage',
      covers: [
        'prompts[].createEdge=toggle-idempotence',
        'backwards-navigation',
      ],
      currentStep: 1,
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({ name: 'Person' });
        const friend = synth.addEdgeType({ name: 'Friend' });
        synth.addInformationStage({ title: 'Before the stage' });
        synth
          .addStage('DyadCensus', {
            initialNodes: { count: 3 },
          })
          .addPrompt({
            text: 'Do they know each other?',
            createEdge: friend.id,
          });
        return synth;
      },
      run: async ({ page, protocol, interview }) => {
        const dc = new DyadCensusFixture(page);
        const edgeCount = async () =>
          (await protocol.getNetworkState(interview.interviewId))?.edges
            .length ?? 0;

        await dc.waitForFirstPair();
        const pair0 = await dc.getPairLabels();

        // Yes creates exactly one edge, then auto-advances to pair 1.
        await dc.selectYes();
        await expect.poll(edgeCount).toBe(1);
        await dc.waitForPairChange(pair0);

        // Backwards navigation: return to pair 0. The existing edge pre-selects Yes.
        await page.getByTestId('previous-button').click();
        await dc.waitForPair(pair0);
        await expect(dc.yesOption).toHaveAttribute('aria-checked', 'true');

        // Toggle to No: deletes the edge, records a negative answer.
        await dc.selectNo();
        await expect.poll(edgeCount).toBe(0);
        const afterNo = await dc.getStageMetadata(1);
        expect(afterNo.some(([, , , v]) => !v)).toBe(true);
        await dc.waitForPairChange(pair0);

        // Back to pair 0 again; the recorded negative answer pre-selects No.
        await page.getByTestId('previous-button').click();
        await dc.waitForPair(pair0);
        await expect(dc.noOption).toHaveAttribute('aria-checked', 'true');

        // Idempotent re-create: Yes creates exactly one edge (no duplicate).
        await dc.selectYes();
        await expect.poll(edgeCount).toBe(1);
        await dc.waitForPairChange(pair0);

        // Backwards from the first pair leaves the stage.
        await page.getByTestId('previous-button').click();
        await dc.waitForPair(pair0);
        await page.getByTestId('previous-button').click();
        await expect(page).toHaveURL(/step=0/);
        await expect(
          page.getByRole('heading', { name: 'Before the stage' }),
        ).toBeVisible();
        await expect(page.getByRole('radio')).toHaveCount(0);
      },
    },

    {
      id: 'pair-enumeration-completes-stage',
      covers: ['pair-enumeration'],
      // Six sequential 350ms auto-advances plus Playwright round-trips can
      // approach the 30s budget under parallel matrix load; triple it.
      slow: true,
      currentStep: 1,
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({ name: 'Person' });
        synth.addInformationStage({ title: 'Before the stage' });
        synth
          .addStage('DyadCensus', {
            initialNodes: { count: 4 },
          })
          .addPrompt({ text: 'Do they know each other?' });
        synth.addInformationStage({ title: 'After the stage' });
        return synth;
      },
      run: async ({ page }) => {
        const dc = new DyadCensusFixture(page);
        await dc.waitForFirstPair();

        // 4 nodes -> 4*3/2 = 6 unordered pairs.
        for (let i = 0; i < 6; i++) {
          const labels = await dc.getPairLabels();
          await dc.selectNo();
          if (i < 5) {
            await dc.waitForPairChange(labels);
          }
        }

        await expect(
          page.getByRole('heading', { name: 'After the stage' }),
        ).toBeVisible();

        const metadata = await dc.getStageMetadata(1);
        expect(metadata).toHaveLength(6);
        expect(metadata.every(([p]) => p === 0)).toBe(true);
        // Exhaustive, no duplicates or omissions: 6 distinct unordered pairs.
        const keys = metadata.map(([, a, b]) => [a, b].toSorted().join('|'));
        expect(new Set(keys).size).toBe(6);
      },
    },

    {
      id: 'subject-type-restriction',
      covers: ['prompts[].nodeTypes'],
      // Multiple sequential auto-advances under parallel matrix load; triple
      // the timeout for headroom.
      slow: true,
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const person = synth.addNodeType({ name: 'Person' });
        const personName = person.addVariable({ type: 'text', name: 'name' });
        const place = synth.addNodeType({ name: 'Place' });
        const placeName = place.addVariable({ type: 'text', name: 'name' });
        const stage = synth.addStage('DyadCensus');
        stage.addPrompt({
          text: 'Do they know each other?',
          nodeTypes: [person.id],
        });
        // Both node types coexist in the shared graph; the prompt asks only
        // about Person nodes.
        synth.addManualNode(stage.id, person.id, 'person-alpha', {
          [personName.id]: 'Alpha',
        });
        synth.addManualNode(stage.id, person.id, 'person-bravo', {
          [personName.id]: 'Bravo',
        });
        synth.addManualNode(stage.id, person.id, 'person-charlie', {
          [personName.id]: 'Charlie',
        });
        synth.addManualNode(stage.id, place.id, 'place-one', {
          [placeName.id]: 'PlaceOne',
        });
        synth.addManualNode(stage.id, place.id, 'place-two', {
          [placeName.id]: 'PlaceTwo',
        });
        return synth;
      },
      run: async ({ page }) => {
        const dc = new DyadCensusFixture(page);
        await dc.waitForFirstPair();

        const placeLabels = page.getByText(/PlaceOne|PlaceTwo/);

        // 3 Person nodes -> 3 pairs; Place nodes are never enumerated.
        for (let i = 0; i < 3; i++) {
          await expect(placeLabels).toHaveCount(0);
          const labels = await dc.getPairLabels();
          expect(labels.join(' ')).not.toMatch(/PlaceOne|PlaceTwo/);
          await dc.selectNo();
          if (i < 2) {
            await dc.waitForPairChange(labels);
          }
        }

        // Exactly 3 answers recorded: Person-Person pairs only (no Place pairs).
        const metadata = await dc.getStageMetadata(0);
        expect(metadata).toHaveLength(3);
      },
    },

    {
      id: 'multi-prompt-cycling-colors-and-backward-nav',
      covers: [
        'prompts=multi-cycling',
        'codebook.edge.color',
        'codebook.node.color-shape',
        'backwards-navigation',
      ],
      visual: true,
      // Two prompts fully cycled (six auto-advances) plus backward navigation;
      // triple the timeout for headroom under parallel matrix load.
      slow: true,
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({
          name: 'Person',
          color: 'node-color-seq-2',
        });
        const knows = synth.addEdgeType({
          name: 'Knows',
          color: 'edge-color-seq-3',
        });
        const likes = synth.addEdgeType({
          name: 'Likes',
          color: 'edge-color-seq-5',
        });
        const stage = synth.addStage('DyadCensus', {
          initialNodes: { count: 3 },
        });
        stage.addPrompt({
          text: 'Do they know each other?',
          createEdge: knows.id,
        });
        stage.addPrompt({
          text: 'Do they like each other?',
          createEdge: likes.id,
        });
        return synth;
      },
      run: async ({ page, protocol, interview }) => {
        const dc = new DyadCensusFixture(page);
        await dc.waitForFirstPair();

        await expect(dc.pips).toHaveCount(2);
        await expect(dc.connector).toHaveClass(
          /\[--edge-color:var\(--edge-3\)\]/,
        );
        await expect(dc.prompt).toContainText('Do they know each other?');

        // Answer Yes on the first two pairs of prompt 1, then exercise a
        // within-prompt backwards step before finishing prompt 1.
        const pair0 = await dc.getPairLabels();
        await dc.selectYes();
        await dc.waitForPairChange(pair0);

        const pair1 = await dc.getPairLabels();
        await dc.selectYes();
        await dc.waitForPairChange(pair1);

        // Backwards navigation: pair 2 -> pair 1 (still prompt 1), Yes pre-selected.
        await page.getByTestId('previous-button').click();
        await dc.waitForPair(pair1);
        await expect.poll(() => dc.activePipIndex()).toBe(0);
        await expect(dc.yesOption).toHaveAttribute('aria-checked', 'true');

        // Forward again to the last pair of prompt 1 and answer it.
        await page.getByTestId('next-button').click();
        await dc.selectYes();

        // Auto-advance from the last pair of prompt 1 cycles to prompt 2, pair 0.
        await expect.poll(() => dc.activePipIndex()).toBe(1);
        await expect(dc.connector).toHaveClass(
          /\[--edge-color:var\(--edge-5\)\]/,
        );
        await expect(dc.prompt).toContainText('Do they like each other?');

        // Answer No across all of prompt 2 (no 'likes' edges are created).
        for (let i = 0; i < 3; i++) {
          const labels = await dc.getPairLabels();
          await dc.selectNo();
          if (i < 2) {
            await dc.waitForPairChange(labels);
          }
        }

        // Prompt 1 (Yes x3) created 3 edges of a single type; prompt 2 (No) added none.
        await expect
          .poll(
            async () =>
              (await protocol.getNetworkState(interview.interviewId))?.edges
                .length ?? 0,
          )
          .toBe(3);
        const network = await protocol.getNetworkState(interview.interviewId);
        expect(new Set(network!.edges.map((e) => e.type)).size).toBe(1);

        const metadata = await dc.getStageMetadata(0);
        expect(metadata).toHaveLength(6);
        expect(metadata.filter(([p]) => p === 0)).toHaveLength(3);
        expect(metadata.filter(([p]) => p === 1)).toHaveLength(3);
      },
    },

    {
      id: 'shared-edge-prefill-across-prompts',
      covers: ['prompts[].createEdge=shared-prefill'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({ name: 'Person' });
        const knows = synth.addEdgeType({ name: 'Knows' });
        const stage = synth.addStage('DyadCensus', {
          initialNodes: { count: 3 },
        });
        // Both prompts share the same createEdge type.
        stage.addPrompt({
          text: 'Prompt 1: know each other?',
          createEdge: knows.id,
        });
        stage.addPrompt({
          text: 'Prompt 2: know each other?',
          createEdge: knows.id,
        });
        return synth;
      },
      run: async ({ page, protocol, interview }) => {
        const dc = new DyadCensusFixture(page);
        await dc.waitForFirstPair();

        // Answer prompt 1: Yes on the first pair (creating the shared edge),
        // No on the rest. Remember the Yes pair.
        const sharedPair = await dc.getPairLabels();
        await dc.selectYes();
        await dc.waitForPairChange(sharedPair);

        const pair1 = await dc.getPairLabels();
        await dc.selectNo();
        await dc.waitForPairChange(pair1);

        await dc.selectNo();
        // Last pair of prompt 1 auto-advances to prompt 2, pair 0 (shared pair).
        await dc.waitForPair(sharedPair);

        // The shared 'knows' edge pre-fills Yes, but prompt 2 has not recorded
        // its own answer yet.
        await expect(dc.yesOption).toHaveAttribute('aria-checked', 'true');
        let metadata = await dc.getStageMetadata(0);
        expect(metadata.some(([p]) => p === 1)).toBe(false);

        // Answering Yes records the prompt-2 answer without duplicating the edge.
        await dc.selectYes();
        await expect
          .poll(
            async () =>
              (await protocol.getNetworkState(interview.interviewId))?.edges
                .length ?? 0,
          )
          .toBe(1);
        metadata = await dc.getStageMetadata(0);
        expect(metadata.some(([p, , , v]) => p === 1 && v)).toBe(true);
      },
    },

    {
      id: 'zero-pairs-force-skip',
      covers: ['zero-pairs-force-skip'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        synth.addNodeType({ name: 'Person' });
        synth.addInformationStage({ title: 'Before the stage' });
        synth
          .addStage('DyadCensus', {
            initialNodes: { count: 1 },
          })
          .addPrompt({ text: 'Do they know each other?' });
        synth.addInformationStage({ title: 'After the stage' });
        return synth;
      },
      // A single node yields zero unordered pairs, so navigation
      // passes the census (step 1) in both directions without ever rendering
      // a pair or a radio.
      run: async ({ page, interview }) => {
        await interview.next();
        await expect(page).toHaveURL(/step=2/);
        await expect(
          page.getByRole('heading', { name: 'After the stage' }),
        ).toBeVisible();
        await expect(page.getByRole('radio')).toHaveCount(0);

        await page.getByTestId('previous-button').click();
        await expect(page).toHaveURL(/step=0/);
        await expect(
          page.getByRole('heading', { name: 'Before the stage' }),
        ).toBeVisible();
        await expect(page.getByRole('radio')).toHaveCount(0);
      },
    },

    {
      id: 'dynamic-values-name-the-pair',
      covers: ['dynamicValues'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nodeType = synth.addNodeType({ name: 'Person' });
        const personName = nodeType.addVariable({ name: 'name', type: 'text' });
        const stage = synth.addStage('DyadCensus');
        const first = dynamicValueNameFor({
          kind: 'attribute',
          role: 'dyadSource',
          variableId: personName.id,
        });
        const second = dynamicValueNameFor({
          kind: 'attribute',
          role: 'dyadTarget',
          variableId: personName.id,
        });
        stage.addPrompt({
          text: {
            'en-US': `Do {${first}} and {${second}} know each other?`,
          },
        });
        synth.addManualNode(stage.id, nodeType.id, 'n0', {
          [personName.id]: 'Alex',
        });
        synth.addManualNode(stage.id, nodeType.id, 'n1', {
          [personName.id]: 'Sam',
        });
        return synth;
      },
      run: async ({ page }) => {
        // The stage opens on its first pair. The prompt names the pair on screen, each name marked out.
        const values = page.locator('[data-dynamic-value]');
        await expect(values).toHaveCount(2);
        // The visible names, without the screen-reader announcement.
        await expect(values.locator('bdi')).toHaveText(['Alex', 'Sam']);
        await expect(
          page.getByText(/Do Alex.*and Sam.*know each other\?/),
        ).toBeVisible();
      },
    },

    {
      id: 'conditions-about-a-node-of-the-pair',
      covers: ['conditions', 'functions'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nodeType = synth.addNodeType({ name: 'Person' });
        const personName = nodeType.addVariable({ name: 'name', type: 'text' });
        const stage = synth.addStage('DyadCensus');
        // One "If" about the second person's answer, one about how many
        // edges the first person has.
        const secondIsSam = createConditionId();
        const firstIsConnected = createConditionId();
        const edgesOfFirst = createFunctionId();
        stage.stageEntry.functions = {
          [edgesOfFirst]: { function: 'numberOfEdges', about: 'dyadSource' },
        };
        stage.stageEntry.conditions = {
          [secondIsSam]: {
            about: 'dyadTarget',
            rules: [
              {
                id: createProtocolObjectId(),
                type: 'node',
                options: {
                  type: nodeType.id,
                  attribute: personName.id,
                  operator: 'EXACTLY',
                  value: 'Sam',
                },
              },
            ],
          },
          [firstIsConnected]: {
            rules: [
              {
                id: createProtocolObjectId(),
                type: 'function',
                options: {
                  function: edgesOfFirst,
                  operator: 'GREATER_THAN',
                  value: 0,
                },
              },
            ],
          },
        };
        // Each sentence is conditional text: wording chosen by its "If".
        const secondIsSamName = dynamicValueNameFor({
          kind: 'condition',
          conditionId: secondIsSam,
        });
        const firstIsConnectedName = dynamicValueNameFor({
          kind: 'condition',
          conditionId: firstIsConnected,
        });
        stage.addPrompt({
          text: {
            'en-US': `{${secondIsSamName}, select, true {Second is Sam.} other {Second is someone else.}} {${firstIsConnectedName}, select, true {First has ties.} other {First has no ties.}} Do they know each other?`,
          },
        });
        synth.addManualNode(stage.id, nodeType.id, 'n0', {
          [personName.id]: 'Alex',
        });
        synth.addManualNode(stage.id, nodeType.id, 'n1', {
          [personName.id]: 'Sam',
        });
        synth.addManualNode(stage.id, nodeType.id, 'n2', {
          [personName.id]: 'Kim',
        });
        return synth;
      },
      run: async ({ page }) => {
        const census = new DyadCensusFixture(page);
        // The first pair is Alex and Sam, and nobody has an edge yet.
        await expect(
          page.getByText(/Second is Sam\. First has no ties\./),
        ).toBeVisible();

        // Alex keeps the edge to Sam when the next pair, Alex and Kim, is shown.
        await census.selectYes();
        await census.waitForPairChange(['Alex', 'Sam']);
        await expect(
          page.getByText(/Second is someone else\. First has ties\./),
        ).toBeVisible();
      },
    },
    {
      id: 'default-labels-and-functions-name-the-pair',
      covers: ['codebook.node.label=starting', 'functions'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nodeType = synth.addNodeType({ name: 'Person' });
        const personName = nodeType.addVariable({ name: 'name', type: 'text' });
        const stage = synth.addStage('DyadCensus');
        // Node number on each node of the pair, and how many people the
        // network has: uses of functions that the stage's text shows.
        const firstNumber = createFunctionId();
        const secondNumber = createFunctionId();
        const people = createFunctionId();
        stage.stageEntry.functions = {
          [firstNumber]: { function: 'nodeNumber', about: 'dyadSource' },
          [secondNumber]: { function: 'nodeNumber', about: 'dyadTarget' },
          [people]: { function: 'numberOfNodes', nodeType: nodeType.id },
        };
        const name = (
          spec: Parameters<typeof dynamicValueNameFor>[0],
        ): string => `{${dynamicValueNameFor(spec)}}`;
        stage.addPrompt({
          text: {
            'en-US': `Do ${name({ kind: 'label', role: 'dyadSource' })} and ${name({ kind: 'label', role: 'dyadTarget' })} know each other? Person ${name({ kind: 'function', id: firstNumber })} and person ${name({ kind: 'function', id: secondNumber })} of ${name({ kind: 'function', id: people })}.`,
          },
          nodeTypes: [nodeType.id],
        });
        synth.addManualNode(stage.id, nodeType.id, 'n0', {
          [personName.id]: 'Alex',
        });
        // No name: the starting Label numbers the node among its type.
        synth.addManualNode(stage.id, nodeType.id, 'n1', {});
        synth.addManualNode(stage.id, nodeType.id, 'n2', {
          [personName.id]: 'Sam',
        });
        return synth;
      },
      run: async ({ page }) => {
        const census = new DyadCensusFixture(page);
        await census.waitForFirstPair();

        // The pair's Labels: the name that Find attribute (name) finds, and
        // "Node" with its number for the node with no name. The nodes on
        // screen are labelled the same way.
        await expect(census.prompt).toHaveText(
          /^Do Alex.*and Node 2.*know each other\? Person 1.*and person 2.*of 3.*\.$/,
        );
        expect(await census.getPairLabels()).toEqual(['Alex', 'Node 2']);

        // The next pair: the functions are read on its nodes.
        await census.selectNo();
        await census.waitForPairChange(['Alex', 'Node 2']);
        await expect(census.prompt).toHaveText(
          /^Do Alex.*and Sam.*know each other\? Person 1.*and person 3.*of 3.*\.$/,
        );
      },
    },

    {
      id: 'custom-label-with-conditional-text-names-the-pair',
      covers: ['codebook.node.label=custom'],
      seedNetwork: true,
      build: () => {
        const synth = new SyntheticInterview();
        const nodeType = synth.addNodeType({ name: 'Person' });
        const personName = nodeType.addVariable({ name: 'name', type: 'text' });
        const close = nodeType.addVariable({ name: 'close', type: 'boolean' });
        // The type's own Label: conditional text that marks a close person with
        // a star before their name, and shows anyone else by the initials of
        // their name.
        const isClose = createConditionId();
        const initials = createFunctionId();
        const nodeName = dynamicValueNameFor({
          kind: 'attribute',
          role: 'node',
          variableId: personName.id,
        });
        nodeType.setLabel({
          text: {
            'en-US': `{${dynamicValueNameFor({ kind: 'condition', conditionId: isClose })}, select, true {⭐ {${nodeName}}} other {{${dynamicValueNameFor({ kind: 'function', id: initials })}}}}`,
          },
          conditions: {
            [isClose]: {
              about: 'node',
              rules: [
                {
                  id: createProtocolObjectId(),
                  type: 'node',
                  options: {
                    type: nodeType.id,
                    attribute: asEntityAttributeReference(close.id),
                    operator: 'EXACTLY',
                    value: true,
                  },
                },
              ],
            },
          },
          functions: {
            [initials]: { function: 'initials', from: { value: nodeName } },
          },
        });
        const stage = synth.addStage('DyadCensus');
        stage.addPrompt({
          text: {
            'en-US': `Do {${dynamicValueNameFor({ kind: 'label', role: 'dyadSource' })}} and {${dynamicValueNameFor({ kind: 'label', role: 'dyadTarget' })}} know each other?`,
          },
          nodeTypes: [nodeType.id],
        });
        synth.addManualNode(stage.id, nodeType.id, 'n0', {
          [personName.id]: 'Alex Kim',
          [close.id]: true,
        });
        synth.addManualNode(stage.id, nodeType.id, 'n1', {
          [personName.id]: 'Sam Rivera',
          [close.id]: false,
        });
        return synth;
      },
      run: async ({ page }) => {
        const census = new DyadCensusFixture(page);
        await census.waitForFirstPair();

        // Each node's Label chooses its own version: the close person by
        // name with a star, the other by initials. The prompt and the nodes
        // on screen show the same Labels.
        await expect(
          page.getByText(/^Do ⭐ Alex Kim.*and SR.*know each other\?$/),
        ).toBeVisible();
        expect(await census.getPairLabels()).toEqual(['⭐ Alex Kim', 'SR']);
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
        const admires = synth.addEdgeType({ name: 'Admires', directed: true });
        const stage = synth.addStage('DyadCensus');
        stage.addPrompt({
          text: 'Does the first person admire the second?',
          createEdge: admires.id,
        });
        synth.addManualNode(stage.id, person.id, 'p-ada', {
          [name.id]: 'Ada',
        });
        synth.addManualNode(stage.id, person.id, 'p-grace', {
          [name.id]: 'Grace',
        });
        synth.addInformationStage({ title: 'After the stage' });
        return synth;
      },
      run: async ({ page, interview, protocol }) => {
        const dc = new DyadCensusFixture(page);
        await dc.waitForFirstPair();

        // One pair, asked once in each direction, back to back. Until a
        // step is answered "Yes" no connection is drawn, so neither step
        // shows an arrowhead.
        await dc.waitForStep(['Ada', 'Grace']);
        await expect(dc.arrowhead).toHaveCount(0);
        await dc.selectYes();
        await dc.waitForStep(['Grace', 'Ada']);
        await expect(dc.arrowhead).toHaveCount(0);
        await dc.selectNo();

        await expect(
          page.getByRole('heading', { name: 'After the stage' }),
        ).toBeVisible();
        expect(await dc.getStageMetadata(0)).toEqual([
          [0, 'p-ada', 'p-grace', true],
          [0, 'p-grace', 'p-ada', false],
        ]);
        const network = await protocol.getNetworkState(interview.interviewId);
        expect(network?.edges.map(({ from, to }) => [from, to])).toEqual([
          ['p-ada', 'p-grace'],
        ]);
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
        const stage = synth.addStage('DyadCensus');
        stage.addPrompt({
          text: 'Does this person visit this place?',
          createEdge: visits.id,
          nodeTypes: [person.id, place.id],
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
      run: async ({ page }) => {
        const dc = new DyadCensusFixture(page);
        await dc.waitForFirstPair();

        // Only a person may visit a place: two people are never asked about,
        // and the place is never the first of a pair.
        await dc.waitForStep(['Ada', 'Cafe']);
        await dc.selectNo();
        await dc.waitForStep(['Grace', 'Cafe']);
        await dc.selectNo();

        await expect(
          page.getByRole('heading', { name: 'After the stage' }),
        ).toBeVisible();
        expect(await dc.getStageMetadata(0)).toEqual([
          [0, 'p-ada', 'pl-cafe', false],
          [0, 'p-grace', 'pl-cafe', false],
        ]);
      },
    },
  ],
};
