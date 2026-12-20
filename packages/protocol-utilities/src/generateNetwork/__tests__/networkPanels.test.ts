import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type LocalizedString,
  printContentDocument,
  type Stage,
} from '@codaco/protocol-validation';
import { entityAttributesProperty, type NcNode } from '@codaco/shared-consts';

import { ENGLISH_FORMS } from '../../__tests__/englishForms.ts';
import { testId } from '../../__tests__/testId.ts';
import { generateNetwork } from '../../generateNetwork.ts';

// A Name Generator panel that lists the interview's network
// (`dataSource: 'existing'`) lets a participant add people from earlier
// stages to a prompt. The panel lists the people of the stage's node type
// who are not on the prompt and whom the panel's filter keeps
// (`networkPanelNodes` in @codaco/network-query, which the interview's panel
// reads too). Adding a person puts them on the prompt and writes the
// prompt's values over their own (`addNodeToPrompt` in @codaco/interview).

type Codebook = Parameters<typeof generateNetwork>[0]['codebook'];

const SEEDS = Array.from({ length: 20 }, (_, index) => index + 1);

const PERSON = 'person';
const KEPT = testId('kept');
const MET = testId('met');

const FIRST_PROMPT = 'prompt-first';
/** The most people that the panel's stage allows, in most tests. */
const MAX = 20;
const PANEL_PROMPT = 'prompt-panel';

const en = (text: string): LocalizedString => ({ en: text });

const codebook: Codebook = {
  node: {
    [PERSON]: {
      color: 'node-color-seq-1',
      variables: {
        [KEPT]: { name: 'kept', type: 'boolean', component: 'Boolean' },
        [MET]: { name: 'met', type: 'boolean', component: 'Boolean' },
      },
    },
  },
  edge: {},
} as Codebook;

/** The first stage asks KEPT of each person whom it adds. */
const firstStage = {
  id: 'stage-first',
  type: 'NameGenerator',
  label: en('People'),
  subject: { entity: 'node', types: [PERSON] },
  form: {
    content: en(
      printContentDocument([{ kind: 'field', fieldId: 'field-kept' }]),
    ),
    fields: [{ id: 'field-kept', variable: KEPT, prompt: en('Kept?') }],
  },
  prompts: [{ id: FIRST_PROMPT, text: en('Who do you know?') }],
  behaviours: { minNodes: 6, maxNodes: 6 },
} as unknown as Stage;

/**
 * The second stage lists, in a panel, the people whose KEPT is true, and its
 * prompt gives MET the value true.
 */
const panelStage = (maxNodes: number, withFilter = true): Stage =>
  ({
    id: 'stage-panel',
    type: 'NameGeneratorQuickAdd',
    label: en('Met'),
    subject: { entity: 'node', types: [PERSON] },
    quickAdd: KEPT,
    prompts: [
      {
        id: PANEL_PROMPT,
        text: en('Whom have you met?'),
        additionalAttributes: [{ id: 'met', variable: MET, value: true }],
      },
    ],
    panels: [
      {
        id: 'panel-existing',
        title: en('People you know'),
        dataSource: 'existing',
        ...(withFilter && {
          filter: {
            rules: [
              {
                id: 'kept-rule',
                type: 'node',
                options: {
                  type: PERSON,
                  attribute: asEntityAttributeReference(KEPT),
                  operator: 'EXACTLY',
                  value: true,
                },
              },
            ],
          },
        }),
      },
    ],
    behaviours: { minNodes: 0, maxNodes },
  }) as unknown as Stage;

const runs = (stage: Stage, networkPanelAddProbability = 1) =>
  SEEDS.map(
    (seed) =>
      generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [firstStage, stage],
        seed,
        config: { networkPanelAddProbability },
      }).network.nodes,
  );

const isOn = (node: NcNode, promptId: string) =>
  (node.promptIDs ?? []).includes(promptId);

/**
 * Whether each network has every person in `listed` on the panel's prompt,
 * as the probability is 1, or has as many people on it as `maxNodes` allows.
 */
const addsEveryone = (
  networks: readonly NcNode[][],
  listed: (node: NcNode) => boolean,
  maxNodes: number,
) =>
  networks.every((nodes) => {
    const onPrompt = nodes.filter((node) => isOn(node, PANEL_PROMPT));
    return (
      onPrompt.length === maxNodes ||
      nodes
        .filter((node) => isOn(node, FIRST_PROMPT) && listed(node))
        .every((node) => isOn(node, PANEL_PROMPT))
    );
  });

describe('a Name Generator panel that lists the interview network', () => {
  it('adds to the prompt only people whom the panel lists, and gives them the prompt’s values', () => {
    const networks = runs(panelStage(MAX));

    const earlier = networks.flatMap((nodes) =>
      nodes.filter((node) => isOn(node, FIRST_PROMPT)),
    );
    const added = earlier.filter((node) => isOn(node, PANEL_PROMPT));
    const notListed = earlier.filter(
      (node) => node[entityAttributesProperty][KEPT] !== true,
    );
    expect(notListed.length).toBeGreaterThan(0);
    expect(added.length).toBeGreaterThan(0);
    expect(
      addsEveryone(
        networks,
        (node) => node[entityAttributesProperty][KEPT] === true,
        MAX,
      ),
    ).toBe(true);
    for (const node of added) {
      expect(node[entityAttributesProperty][KEPT]).toBe(true);
      expect(node[entityAttributesProperty][MET]).toBe(true);
      expect(node.promptIDs).toEqual([FIRST_PROMPT, PANEL_PROMPT]);
    }
    for (const node of notListed) {
      expect(isOn(node, PANEL_PROMPT)).toBe(false);
      expect(node[entityAttributesProperty][MET]).toBeUndefined();
    }
  });

  it('lists every person of the stage’s node type where the panel has no filter', () => {
    const networks = runs(panelStage(MAX, false));

    const added = networks.flatMap((nodes) =>
      nodes.filter(
        (node) => isOn(node, FIRST_PROMPT) && isOn(node, PANEL_PROMPT),
      ),
    );
    expect(
      added.some((node) => node[entityAttributesProperty][KEPT] !== true),
    ).toBe(true);
    expect(addsEveryone(networks, () => true, MAX)).toBe(true);
  });

  it('adds no more people than the stage’s maxNodes allows', () => {
    for (const nodes of runs(panelStage(2, false))) {
      expect(
        nodes.filter((node) => isOn(node, PANEL_PROMPT)).length,
      ).toBeLessThanOrEqual(2);
    }
  });

  it('still adds people who are on another of its prompts once the stage has maxNodes people', () => {
    // Once the stage has `maxNodes` people, the interview holds back only the
    // people new to the stage (`isPanelNodeDisabled` in NameGenerator). A
    // person on another of its prompts does not raise the count, so they can
    // still be dragged from a panel.
    const LATER_PROMPT = 'prompt-later';
    const stage = {
      id: 'stage-full',
      type: 'NameGeneratorQuickAdd',
      label: en('Met'),
      subject: { entity: 'node', types: [PERSON] },
      quickAdd: KEPT,
      prompts: [
        { id: PANEL_PROMPT, text: en('Who do you know?') },
        {
          id: LATER_PROMPT,
          text: en('Whom have you met?'),
          additionalAttributes: [{ id: 'met', variable: MET, value: true }],
        },
      ],
      panels: [
        {
          id: 'panel-existing',
          title: en('People you know'),
          dataSource: 'existing',
        },
      ],
      behaviours: { minNodes: 2, maxNodes: 2 },
    } as unknown as Stage;

    for (const seed of SEEDS) {
      const { nodes } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [stage],
        seed,
        config: { networkPanelAddProbability: 1 },
      }).network;
      expect(nodes).toHaveLength(2);
      expect(nodes.filter((node) => isOn(node, PANEL_PROMPT))).toHaveLength(2);
      for (const node of nodes) {
        expect(isOn(node, LATER_PROMPT)).toBe(true);
        expect(node[entityAttributesProperty][MET]).toBe(true);
      }
    }
  });

  it('keeps adding people from the panel where the stage sets no maxNodes, as the interview does', () => {
    // The interview limits a stage only by its own `maxNodes`. The generation
    // config's nodeCount bounds the people whom the stage adds itself, not
    // the people whom a participant drags from a panel.
    const stage = {
      ...panelStage(MAX, false),
      behaviours: { minNodes: 0 },
    } as unknown as Stage;
    for (const seed of SEEDS) {
      const { nodes } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [firstStage, stage],
        seed,
        config: {
          networkPanelAddProbability: 1,
          nodeCount: { min: 1, max: 1 },
        },
      }).network;
      const earlier = nodes.filter((node) => isOn(node, FIRST_PROMPT));
      expect(earlier).toHaveLength(6);
      for (const node of earlier) expect(isOn(node, PANEL_PROMPT)).toBe(true);
    }
  });

  it('adds nobody where the chance of adding a person is 0', () => {
    const networks = runs(panelStage(MAX, false), 0);

    expect(networks.flat().some((node) => isOn(node, FIRST_PROMPT))).toBe(true);
    for (const node of networks.flat()) {
      expect(isOn(node, FIRST_PROMPT) && isOn(node, PANEL_PROMPT)).toBe(false);
    }
  });
});
