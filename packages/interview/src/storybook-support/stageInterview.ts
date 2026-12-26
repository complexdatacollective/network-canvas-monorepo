import { SyntheticInterview } from '@codaco/protocol-utilities';
import type { StageType } from '@codaco/protocol-validation';

import { addComprehensivePedigree } from '../interfaces/NarrativePedigree/comprehensivePedigreeFixture';

const PEOPLE = { initialNodes: { count: 6 } };

const ADVICE_PAIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 2],
  [2, 3],
  [4, 5],
];

const addAdvice = (si: SyntheticInterview) =>
  si.addEdgeType({ name: 'Asks for advice', directed: true }).id;

/** Leaves the first people unanswered, for the participant to place. */
const leaveUnplaced = (si: SyntheticInterview, variable: string) => {
  for (const index of [0, 1, 2]) si.unsetNodeAttribute(index, variable);
};

/** What each type of stage needs, beyond the defaults of `addStage`. */
const ADD_STAGE: Record<StageType, (si: SyntheticInterview) => void> = {
  AlterEdgeForm: (si) => {
    const advice = addAdvice(si);
    si.addStage('NameGeneratorQuickAdd', PEOPLE).addPrompt();
    si.addEdges(ADVICE_PAIRS, advice);
    si.addStage('AlterEdgeForm').addFormField({
      component: 'TextArea',
      prompt: 'What is the advice usually about?',
    });
  },
  AlterForm: (si) => {
    const stage = si.addStage('AlterForm', PEOPLE);
    stage.addFormField({ component: 'Text', prompt: 'Nickname' });
    stage.addFormField({ component: 'Number', prompt: 'Age' });
  },
  Anonymisation: (si) => {
    si.addStage('Anonymisation');
  },
  CategoricalBin: (si) => {
    const context = si
      .addNodeType({ name: 'Person' })
      .addVariable({ name: 'Context', type: 'categorical' }).id;
    si.addStage('CategoricalBin', PEOPLE).addPrompt({ variable: context });
    leaveUnplaced(si, context);
  },
  DyadCensus: (si) => {
    addAdvice(si);
    si.addStage('DyadCensus', PEOPLE).addPrompt();
  },
  EgoForm: (si) => {
    const stage = si.addStage('EgoForm');
    stage.addFormField({ component: 'Text', prompt: 'What is your name?' });
    stage.addFormField({ component: 'Number', prompt: 'How old are you?' });
  },
  FamilyPedigree: (si) => addComprehensivePedigree(si),
  // An interview always ends with a finish stage.
  FinishSession: () => undefined,
  Geospatial: (si) => {
    const home = si
      .addNodeType({ name: 'Person' })
      .addVariable({ name: 'Home', type: 'location' }).id;
    si.addAsset({
      assetId: 'mapbox-token',
      type: 'apikey',
      value: import.meta.env.STORYBOOK_MAPBOX_TOKEN,
    });
    si.addAsset({
      assetId: 'geojson-data',
      type: 'geojson',
      url: '/storybook/chicago.geojson',
    });
    si.addStage('Geospatial', {
      ...PEOPLE,
      mapOptions: {
        tokenAssetId: 'mapbox-token',
        style: 'mapbox://styles/mapbox/streets-v12',
        center: [-87.6298, 41.8781],
        initialZoom: 10,
        dataSourceAssetId: 'geojson-data',
        color: 'ord-color-seq-1',
        targetFeatureProperty: 'census_tra',
      },
    }).addPrompt({ variable: home });
  },
  // The screen after the stage is an Information stage.
  Information: () => undefined,
  LanguageChooser: (si) => {
    si.setLocalization({ defaultLocale: 'en', locales: ['en', 'es', 'ar'] });
    si.addStage('LanguageChooser');
  },
  NameGenerator: (si) => {
    const stage = si.addStage('NameGenerator', {
      initialNodes: { count: 4, promptIndex: 0 },
    });
    stage.addFormField({ component: 'Text', prompt: 'What is their name?' });
    stage.addPrompt();
  },
  NameGeneratorQuickAdd: (si) => {
    si.addStage('NameGeneratorQuickAdd', {
      initialNodes: { count: 4, promptIndex: 0 },
    }).addPrompt();
  },
  NameGeneratorRoster: (si) => {
    const age = si
      .addNodeType({ name: 'Person' })
      .addVariable({ name: 'age', type: 'number' }).id;
    si.addAsset({
      assetId: 'externalData',
      type: 'network',
      url: '/storybook/roster-100.json',
    });
    si.addStage('NameGeneratorRoster', {
      cardOptions: {
        additionalProperties: [{ label: 'Age', variable: age }],
      },
      searchOptions: {},
    }).addPrompt();
  },
  Narrative: (si) => {
    const advice = addAdvice(si);
    si.addStage('Narrative', PEOPLE).addPreset({
      edges: { display: [advice] },
      groupVariable: true,
      highlight: true,
    });
    si.addEdges(ADVICE_PAIRS, advice);
  },
  NarrativePedigree: (si) => addComprehensivePedigree(si),
  NetworkComposer: (si) => {
    const advice = addAdvice(si);
    si.addStage('NetworkComposer', PEOPLE).addEdgeType({ type: advice });
    si.addEdges(ADVICE_PAIRS, advice);
  },
  OneToManyDyadCensus: (si) => {
    addAdvice(si);
    si.addStage('OneToManyDyadCensus', PEOPLE).addPrompt();
  },
  OrdinalBin: (si) => {
    const closeness = si
      .addNodeType({ name: 'Person' })
      .addVariable({ name: 'Closeness', type: 'ordinal' }).id;
    si.addStage('OrdinalBin', PEOPLE).addPrompt({ variable: closeness });
    leaveUnplaced(si, closeness);
  },
  Sociogram: (si) => {
    const advice = addAdvice(si);
    si.addStage('Sociogram', PEOPLE).addPrompt({ edges: { create: advice } });
    si.addEdges(ADVICE_PAIRS, advice);
  },
  TieStrengthCensus: (si) => {
    addAdvice(si);
    si.addStage('TieStrengthCensus', PEOPLE).addPrompt();
  },
};

/**
 * An interview that opens on a stage of the given type, with a screen before
 * it and another after it.
 */
export function buildStageInterview(
  type: StageType,
  localization?: { defaultLocale: string; locales: string[] },
): ReturnType<SyntheticInterview['getInterviewPayload']> {
  const si = new SyntheticInterview(1);
  si.addInformationStage({ title: 'Welcome', text: 'Before the stage.' });
  ADD_STAGE[type](si);
  si.addInformationStage({ title: 'Complete', text: 'After the stage.' });
  if (localization) si.setLocalization(localization);

  const payload = si.getInterviewPayload();
  return {
    ...payload,
    currentStep: payload.protocol.stages.findLastIndex(
      (stage) => stage.type === type,
    ),
  };
}
