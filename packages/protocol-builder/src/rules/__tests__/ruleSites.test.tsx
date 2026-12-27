import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useAppIntl } from '@codaco/app-i18n/react';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { assembleProtocolSections } from '@codaco/protocol-builder-core/sections/protocol-document';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import {
  CurrentProtocolSchema,
  type RuleSite,
} from '@codaco/protocol-validation';
import { attributeName } from '@codaco/protocol-validation/testing';

import {
  FilterRuleSetField,
  QueryRuleSetField,
} from '../../fields/RuleSetField.tsx';
import {
  fixtureLayoutId,
  fixtureProtocolSections,
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';
import type { DataFileRowAttributes } from '../dataFileRuleAttributes.ts';
import type { RuleDraft } from '../rule.ts';
import { useRuleCodebook } from '../ruleCodebookSource.ts';
import { ruleSetTargets, ruleSetErrors } from '../ruleSet.ts';
import { useStageFunctionRuleReading } from '../stageFunctionRules.ts';
import { chooseFunction, findRuleEditor } from './ruleEditorSteps.ts';

const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');
const NOTES = fixtureVariableId(
  { entity: 'edge', typeName: 'knows' },
  'edgeNotes',
);
const EGO_NAME = fixtureVariableId('ego', 'ego_name');

const NODE_DYNAMIC = testId('node dynamic attribute');
const EDGE_DYNAMIC = testId('edge dynamic attribute');
const EGO_DYNAMIC = testId('ego dynamic attribute');
const WAVE = testId('interview dynamic attribute');

const readsText = (name: string, from: string) => ({
  name,
  type: 'text',
  value: { value: from },
});

/** What is declared for each owner of the codebook, laid over the fixture. */
const DYNAMIC: Readonly<Record<string, SectionDoc>> = {
  [sectionId({ kind: 'codebookNode', typeId: PERSON })]: {
    [NODE_DYNAMIC]: readsText('Nickname', attributeName('node', NAME)),
  },
  [sectionId({ kind: 'codebookEdge', typeId: KNOWS })]: {
    [EDGE_DYNAMIC]: readsText('Summary', attributeName('edge', NOTES)),
  },
  [sectionId({ kind: 'codebookEgo' })]: {
    [EGO_DYNAMIC]: readsText('Greeting', attributeName('ego', EGO_NAME)),
  },
  [sectionId({ kind: 'codebookInterview' })]: {
    [WAVE]: { name: 'Wave', type: 'number', value: { number: 2 } },
  },
};

const protocolSections = (): Record<string, SectionDoc> => {
  const sections = fixtureProtocolSections();
  for (const [id, dynamicAttributes] of Object.entries(DYNAMIC)) {
    sections[id] = { ...sections[id], dynamicAttributes };
  }
  return sections;
};

const firstLetters = (from: string) => ({
  function: 'firstLetters',
  from: { value: from },
  count: { number: 1 },
});

const OF_INTERVIEW = testId('function of the interview');
const OF_EGO = testId('function of the ego');
const OF_NODE = testId('function of a node');
const OF_EDGE = testId('function of an edge');
const EDGES_OF_NODE = testId('number of edges of a node');

const FUNCTIONS: SectionDoc = {
  [OF_INTERVIEW]: { function: 'numberOfNodes', nodeType: PERSON },
  [OF_EGO]: firstLetters(attributeName('ego', EGO_NAME)),
  [OF_NODE]: firstLetters(attributeName('node', NAME)),
  [OF_EDGE]: firstLetters(attributeName('edge', NOTES)),
  [EDGES_OF_NODE]: {
    function: 'numberOfEdges',
    about: 'node',
    edgeType: KNOWS,
  },
};

const rule = (type: string, options: Record<string, unknown>): RuleDraft => ({
  id: testId('the rule'),
  type,
  options: { ...options, operator: 'EXISTS' },
});

const RULES = {
  'node': rule('node', { type: PERSON, attribute: NAME }),
  'node dynamic': rule('node', { type: PERSON, attribute: NODE_DYNAMIC }),
  'edge': rule('edge', { type: KNOWS, attribute: NOTES }),
  'edge dynamic': rule('edge', { type: KNOWS, attribute: EDGE_DYNAMIC }),
  'ego': rule('ego', { attribute: EGO_NAME }),
  'ego dynamic': rule('ego', { attribute: EGO_DYNAMIC }),
  'interview': rule('interview', { attribute: WAVE }),
  'function of the interview': rule('function', { function: OF_INTERVIEW }),
  'function of the ego': rule('function', { function: OF_EGO }),
  'function of a node': rule('function', { function: OF_NODE }),
  'function of an edge': rule('function', { function: OF_EDGE }),
  // “Is the highest among nodes of its type”, for a function that has it and
  // for one that does not.
  'most edges': {
    ...rule('function', {}),
    options: { function: EDGES_OF_NODE, operator: 'MOST' },
  },
  'highest of a function without it': {
    ...rule('function', {}),
    options: { function: OF_NODE, operator: 'MOST' },
  },
  'today': rule('contextual', { attribute: 'today' }),
  'interview language': {
    ...rule('contextual', {}),
    options: {
      attribute: 'interviewLanguage',
      operator: 'INCLUDES',
      value: ['en-US'],
    },
  },
  'node number': rule('contextual', { attribute: 'node_number' }),
  'node type': {
    ...rule('contextual', {}),
    options: { attribute: 'node_type', operator: 'EXACTLY', value: PERSON },
  },
} as const satisfies Record<string, RuleDraft>;

type RuleKind = keyof typeof RULES;
const RULE_KINDS = Object.keys(RULES) as RuleKind[];

const panels = (dataSource: string, rules: readonly RuleDraft[]) => ({
  panels: [
    {
      id: testId('panel'),
      title: { 'en-US': 'People' },
      dataSource,
      ...(dataSource !== 'existing' && {
        columnMapping: [{ column: 'name', variable: NAME }],
      }),
      filter: { rules },
    },
  ],
});

/** A stage of the fixture, and what it has with `rules` at the site. */
const SITES: Readonly<
  Record<
    RuleSite,
    Readonly<{
      stage: 'name-generator-1' | 'sociogram-1' | 'narrative-1';
      fields: (rules: readonly RuleDraft[]) => SectionDoc;
    }>
  >
> = {
  skipLogic: {
    stage: 'name-generator-1',
    fields: (rules) => ({ skipLogic: { action: 'SKIP', filter: { rules } } }),
  },
  stageFilter: {
    stage: 'sociogram-1',
    fields: (rules) => ({ filter: { rules } }),
  },
  presetFilter: {
    stage: 'narrative-1',
    fields: (rules) => ({
      presets: [
        {
          id: testId('preset'),
          label: { 'en-US': 'Preset' },
          layout: fixtureLayoutId('layout'),
          filter: { rules },
        },
      ],
    }),
  },
  panelNetwork: {
    stage: 'name-generator-1',
    fields: (rules) => panels('existing', rules),
  },
  panelDataFile: {
    stage: 'name-generator-1',
    fields: (rules) => panels('roster_data', rules),
  },
};

/** The kinds of rule that the protocol schema accepts at `site`. */
const acceptedBySchema = (site: RuleSite): RuleKind[] => {
  const { stage: handle, fields } = SITES[site];
  const stage = loadFixtureStage(handle);
  return RULE_KINDS.filter((kind) => {
    const chosen = RULES[kind];
    const functionId = Reflect.get(chosen.options ?? {}, 'function');
    const result = CurrentProtocolSchema.safeParse(
      assembleProtocolSections({
        ...protocolSections(),
        [sectionId({ kind: 'stage', stageId: stage.id })]: {
          id: stage.id,
          type: stage.type,
          ...stage.fields,
          ...fields([chosen]),
          ...(typeof functionId === 'string' && {
            functions: { [functionId]: FUNCTIONS[functionId] },
          }),
        },
      }),
    );
    if (result.success) return true;
    // A refusal for any other reason would say nothing about the site.
    for (const { path } of result.error.issues) {
      expect(path.join('.')).toContain('filter.rules.0');
    }
    return false;
  });
};

/** Every kind of rule that the rule set refuses, by its own validation. */
function Verdicts({
  site,
  dataFileRows,
}: Readonly<{ site: RuleSite; dataFileRows?: DataFileRowAttributes }>) {
  const codebook = useRuleCodebook();
  const functions = useStageFunctionRuleReading(site);
  const intl = useAppIntl();
  return (
    <ul>
      {RULE_KINDS.filter(
        (kind) =>
          ruleSetErrors(
            { rules: [RULES[kind]] },
            codebook,
            ruleSetTargets(site),
            {
              intl,
              ...(functions !== undefined && { functions }),
              ...(dataFileRows !== undefined && { dataFileRows }),
            },
          ).length === 0,
      ).map((kind) => (
        <li key={kind} data-accepted={kind} />
      ))}
    </ul>
  );
}

const renderSite = (site: RuleSite) => {
  const stage = loadFixtureStage(SITES[site].stage);
  const harness = renderStageEditor({
    stage: {
      id: stage.id,
      type: stage.type,
      fields: { ...stage.fields, functions: FUNCTIONS },
    },
    sections: (
      <>
        {site === 'skipLogic' ? (
          <QueryRuleSetField name="rules" />
        ) : (
          <FilterRuleSetField name="rules" site={site} />
        )}
        <Verdicts
          site={site}
          {...(site === 'panelDataFile' && {
            dataFileRows: { nodeType: PERSON, attributes: new Set([NAME]) },
          })}
        />
      </>
    ),
  });
  const sections = protocolSections();
  act(() =>
    harness.receiveCodebookUpdate({
      node: {
        [PERSON]:
          sections[sectionId({ kind: 'codebookNode', typeId: PERSON })]!,
      },
      edge: {
        [KNOWS]: sections[sectionId({ kind: 'codebookEdge', typeId: KNOWS })]!,
      },
      ego: sections[sectionId({ kind: 'codebookEgo' })]!,
      interview: sections[sectionId({ kind: 'codebookInterview' })]!,
    }),
  );
  return harness;
};

/** What the Entity control calls what a kind of rule is about. */
const targetOf = (kind: RuleKind): string => {
  const { type, options } = RULES[kind];
  if (type !== 'contextual') return type;
  return Reflect.get(options ?? {}, 'attribute') === 'node_number'
    ? 'all node types'
    : 'interview';
};

const SITE_NAMES = Object.keys(SITES) as RuleSite[];

/**
 * What the rule editor offers at each place that has rules, against what the
 * protocol schema accepts there.
 */
describe('the rules of a stage', () => {
  it.each(SITE_NAMES)(
    'are accepted by the editor where the schema accepts them: %s',
    async (site) => {
      renderSite(site);
      const accepted = acceptedBySchema(site);
      await waitFor(() =>
        expect(
          [...document.querySelectorAll<HTMLElement>('[data-accepted]')].map(
            (each) => each.dataset.accepted,
          ),
        ).toEqual(accepted),
      );
      // The schema accepts something everywhere, and never everything.
      expect(accepted).toContain('node');
      expect(accepted.length).toBeLessThan(RULE_KINDS.length);
    },
  );

  it.each(SITE_NAMES)(
    'can be about exactly what the schema accepts there: %s',
    async (site) => {
      const harness = renderSite(site);
      await harness.user.click(
        screen.getByRole('button', { name: /^Add new .* rule$/ }),
      );
      const dialog = await findRuleEditor();
      const offered = within(dialog)
        .getAllByRole('radio')
        .filter((radio) => radio.getAttribute('aria-disabled') !== 'true')
        .map((radio) => {
          // "Node - match a node type or one of its attributes."
          const [name] = (radio.closest('label')?.textContent ?? '').split(
            ' - ',
          );
          return name?.toLowerCase();
        });
      expect(new Set(offered)).toEqual(
        new Set(acceptedBySchema(site).map(targetOf)),
      );
    },
  );

  const offeredFunctions = async (site: RuleSite) => {
    const harness = renderSite(site);
    await harness.user.click(
      screen.getByRole('button', { name: /^Add new .* rule$/ }),
    );
    const dialog = await findRuleEditor();
    await harness.user.click(
      within(dialog).getByRole('radio', { name: /^Function/ }),
    );
    await within(dialog).findAllByRole('option');
    return [...dialog.querySelectorAll<HTMLElement>('[data-attribute-id]')].map(
      (row) => row.dataset.attributeId ?? '',
    );
  };

  it('offer in a filter only the functions that can read the node or the edge', async () => {
    const functions = await offeredFunctions('stageFilter');
    expect(functions).toEqual(
      expect.arrayContaining([
        expect.stringContaining('numberOfEdges'),
        expect.stringContaining('firstLetters'),
        expect.stringContaining('add'),
      ]),
    );
    // Nothing that is the same for every node and edge.
    expect(functions.join(' ')).not.toMatch(
      /numberOfNodes|nodeNumber|today|ego/,
    );
  });

  it('offer in skip logic only the functions that read no node or edge', async () => {
    const functions = await offeredFunctions('skipLogic');
    expect(functions).toEqual(
      expect.arrayContaining([expect.stringContaining('numberOfNodes')]),
    );
    expect(functions.join(' ')).toContain('ego');
    expect(functions.join(' ')).not.toMatch(/nodeNumber|today|numberOfEdges/);
  });

  it('ask only for a node type to count the nodes, with no filter for them', async () => {
    const harness = renderSite('skipLogic');
    await harness.user.click(
      screen.getByRole('button', { name: /^Add new .* rule$/ }),
    );
    const dialog = await findRuleEditor();
    await chooseFunction(harness.user, dialog, /^Number of nodes/);
    // The one slot of the function. Its menu opens as it is drawn, which draws it
    // again, so it is looked up afresh each time.
    await waitFor(() =>
      expect(
        within(dialog)
          .getAllByRole('button', { name: /, Number of nodes\. / })
          .map((slot) => slot.textContent),
      ).toEqual(['node type']),
    );
    expect(within(dialog).queryByText(/filter rule/i)).toBeNull();
  });
});
