import {
  familyPedigreeWordingIn,
  interfaceTextAsShown,
} from '../../../__tests__/suppliedWording.ts';
import { localized, localizedOptions } from '../../../utils/test-utils.ts';
import {
  PEDIGREE_RELATIONSHIP_KIND_OPTIONS,
  PEDIGREE_RELATIVES_NOT_RECORDED_OPTIONS,
  PEDIGREE_SEX_ASSIGNED_AT_BIRTH_OPTIONS,
} from '../family-pedigree-values.ts';
import { DEFAULT_FINISH_SESSION_TEXT } from '../finish-session-defaults.ts';
import {
  pedigreeCompletenessText,
  pedigreeNameField,
} from './family-pedigree-text.ts';

const shape = { default: 'circle' };

const options = (...labels: [string, string | number][]) =>
  labels.map(([label, value]) => ({ label: localized(label), value }));

/**
 * One protocol holding every participant-facing field family the schema
 * declares, each carrying copy. `localization-coverage.test.ts` lists exactly
 * those values. It holds the interface text it uses, as every protocol must.
 */
export const completeProtocol = () => {
  const protocol = protocolDocument();
  return { ...protocol, interfaceText: interfaceTextAsShown(protocol) };
};

const protocolDocument = () => ({
  name: 'Localization coverage',
  schemaVersion: 9 as const,
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {
    img: { id: 'img', type: 'image', name: 'img.png', source: 'img.png' },
    roster: {
      id: 'roster',
      type: 'network',
      name: 'roster.csv',
      source: 'roster.csv',
    },
    token: { id: 'token', type: 'apikey', name: 'token', value: 'pk.test' },
    map: {
      id: 'map',
      type: 'geojson',
      name: 'map.geojson',
      source: 'map.geojson',
    },
  },
  codebook: {
    layouts: { layoutPosition: { name: 'LayoutPosition' } },
    ego: {
      variables: {
        egoName: {
          name: 'EgoName',
          type: 'text',
          component: 'Text',
          validation: { required: true, minLength: 2, maxLength: 40 },
        },
        // Every validation rule and date bound, so the protocol holds every
        // validation message.
        egoNameAgain: {
          name: 'EgoNameAgain',
          type: 'text',
          component: 'Text',
          validation: { sameAs: 'egoName' },
        },
        egoNickname: {
          name: 'EgoNickname',
          type: 'text',
          component: 'Text',
          validation: { differentFrom: 'egoName' },
        },
        egoAge: {
          name: 'EgoAge',
          type: 'number',
          component: 'Number',
          validation: { minValue: 0, maxValue: 120 },
        },
        egoFirstAge: {
          name: 'EgoFirstAge',
          type: 'number',
          component: 'Number',
          validation: { lessThanVariable: 'egoAge' },
        },
        egoLastAge: {
          name: 'EgoLastAge',
          type: 'number',
          component: 'Number',
          validation: {
            greaterThanVariable: 'egoFirstAge',
            lessThanOrEqualToVariable: 'egoAge',
          },
        },
        egoMovedAge: {
          name: 'EgoMovedAge',
          type: 'number',
          component: 'Number',
          validation: { greaterThanOrEqualToVariable: 'egoFirstAge' },
        },
        egoBorn: {
          name: 'EgoBorn',
          type: 'datetime',
          component: 'DatePicker',
          parameters: { min: '1900-01-01', max: '2020-12-31' },
        },
      },
    },
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape,
        variables: {
          name: {
            name: 'Name',
            type: 'text',
            component: 'Text',
            validation: { unique: true },
          },
          nickname: {
            name: 'Nickname',
            type: 'text',
            component: 'Text',
          },
          category: {
            name: 'Category',
            type: 'categorical',
            options: options(['Friend', 'friend'], ['Family', 'family']),
            validation: { minSelected: 1, maxSelected: 2 },
          },
          other: {
            name: 'Other',
            type: 'text',
          },
          strength: {
            name: 'Strength',
            type: 'ordinal',
            options: options(['Weak', 1], ['Strong', 2]),
          },
          closeness: {
            name: 'Closeness',
            type: 'scalar',
            component: 'VisualAnalogScale',
            parameters: {
              minLabel: localized('Distant'),
              maxLabel: localized('Close'),
            },
          },
          flag: {
            name: 'Flag',
            type: 'boolean',
            component: 'Boolean',
            options: [
              { label: localized('Yes'), value: true },
              { label: localized('No'), value: false },
            ],
          },
          region: {
            name: 'Region',
            type: 'location',
          },
        },
      },
      relative: {
        name: 'Relative',
        color: 'node-color-seq-2',
        shape,
        variables: {
          isEgo: { name: 'IsEgo', type: 'boolean' },
          displayName: {
            name: 'DisplayName',
            type: 'text',
          },
          sex: {
            name: 'Sex',
            type: 'categorical',
            options: localizedOptions(PEDIGREE_SEX_ASSIGNED_AT_BIRTH_OPTIONS),
          },
          relativesNotRecorded: {
            name: 'RelativesNotRecorded',
            type: 'categorical',
            options: localizedOptions(PEDIGREE_RELATIVES_NOT_RECORDED_OPTIONS),
          },
          birthYear: {
            name: 'BirthYear',
            type: 'number',
            component: 'Number',
          },
          affected: {
            name: 'Affected',
            type: 'boolean',
          },
          nominated: {
            name: 'Nominated',
            type: 'boolean',
          },
        },
      },
    },
    edge: {
      knows: {
        name: 'Knows',
        color: 'edge-color-seq-1',
        variables: {
          tieStrength: {
            name: 'TieStrength',
            type: 'ordinal',
            options: options(['Weak tie', 1], ['Strong tie', 2]),
          },
          note: {
            name: 'Note',
            type: 'text',
            component: 'Text',
          },
        },
      },
      family: {
        name: 'Family',
        color: 'edge-color-seq-2',
        variables: {
          relType: {
            name: 'RelType',
            type: 'categorical',
            options: localizedOptions(PEDIGREE_RELATIONSHIP_KIND_OPTIONS),
          },
          isActive: {
            name: 'IsActive',
            type: 'boolean',
          },
          isGc: {
            name: 'IsGc',
            type: 'boolean',
          },
        },
      },
    },
  },
  stages: [
    {
      id: 'chooser',
      type: 'LanguageChooser',
      label: localized('Language'),
      title: localized('Language title'),
    },
    {
      id: 'information',
      type: 'Information',
      label: localized('Welcome'),
      content: localized(
        '# Welcome title\n\nWelcome text\n\n![Image caption](asset:img)',
      ),
    },
    {
      id: 'egoForm',
      type: 'EgoForm',
      label: localized('About you'),
      introductionPanel: {
        title: localized('About you title'),
        text: localized('About you text'),
      },
      form: {
        fields: [
          {
            id: 'field-1',
            variable: 'egoName',
            prompt: localized('What is your name?'),
            hint: localized('First name is fine'),
          },
        ],
      },
    },
    {
      id: 'nameGenerator',
      type: 'NameGenerator',
      label: localized('Name people'),
      subject: { entity: 'node', types: ['person'] },
      form: {
        title: localized('Add a person'),
        fields: [
          { id: 'field-1', variable: 'name', prompt: localized('Their name') },
        ],
      },
      behaviours: { minNodes: 1, maxNodes: 5 },
      minNodesNotice: localized(
        '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
      ),
      maxNodesNotice: localized(
        'You have completed this task. Click the next arrow to continue.',
      ),
      panels: [
        {
          id: 'panel',
          title: localized('People so far'),
          dataSource: 'existing',
        },
        {
          id: 'external',
          title: localized('From the roster'),
          dataSource: 'roster',
        },
      ],
      prompts: [{ id: 'p1', text: localized('Who do you know?') }],
    },
    {
      id: 'quickAdd',
      type: 'NameGeneratorQuickAdd',
      addNamePlaceholder: localized('Type a name, then press Enter'),
      label: localized('Quick add'),
      subject: { entity: 'node', types: ['person'] },
      quickAdd: 'name',
      prompts: [{ id: 'p1', text: localized('Who else?') }],
    },
    {
      id: 'roster',
      type: 'NameGeneratorRoster',
      allAddedNotice: localized('There is nothing left to add from this list.'),
      label: localized('Roster'),
      subject: { entity: 'node', types: ['person'] },
      dataSource: 'roster',
      panelTitle: localized('Available to add'),
      behaviours: { minNodes: 1, maxNodes: 5 },
      minNodesNotice: localized(
        '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
      ),
      maxNodesNotice: localized(
        'You have completed this task. Click the next arrow to continue.',
      ),
      searchOptions: { fuzziness: 0.5, matchProperties: ['name'] },
      cardOptions: {
        additionalProperties: [
          { label: localized('Card detail'), variable: 'name' },
        ],
      },
      sortOptions: {
        sortableProperties: [{ label: localized('Sort by'), variable: 'name' }],
      },
      unnamedLabel: localized('Unnamed {count}'),
      prompts: [{ id: 'p1', text: localized('Pick from the roster') }],
    },
    {
      id: 'sociogram',
      type: 'Sociogram',
      label: localized('Sociogram'),
      subject: { entity: 'node', types: ['person'] },
      background: { concentricCircles: 3 },
      layout: 'layoutPosition',
      behaviours: { automaticLayout: true },
      prompts: [
        {
          id: 'p1',
          task: 'layout',
          text: localized('Place people'),
        },
        {
          id: 'p2',
          task: 'highlight',
          text: localized('Tap the people you trust'),
          highlight: [{ id: 'highlight-1', type: 'person', variable: 'flag' }],
        },
        {
          id: 'p3',
          task: 'connect',
          text: localized('Connect people who know each other'),
          edges: { create: 'knows', display: ['knows'] },
        },
      ],
    },
    {
      id: 'composer',
      type: 'NetworkComposer',
      label: localized('Composer'),
      layout: 'layoutPosition',
      background: { concentricCircles: 3 },
      convexHullVariable: 'category',
      nodes: [
        {
          id: 'personEntry',
          subject: { entity: 'node', type: 'person' },
          label: localized('Person'),
          quickAdd: 'name',
          form: {
            fields: [
              {
                id: 'field-1',
                variable: 'closeness',
                component: 'VisualAnalogScale',
                label: localized('How close?'),
                hint: localized('Drag the slider'),
                parameters: {
                  minLabel: localized('Not at all'),
                  maxLabel: localized('Very'),
                },
              },
              {
                id: 'field-2',
                variable: 'nickname',
                component: 'Text',
                label: localized('Nickname?'),
              },
            ],
          },
        },
      ],
      edges: [
        {
          id: 'knowsEdge',
          subject: { entity: 'edge', type: 'knows' },
          label: localized('Knows'),
          form: {
            fields: [
              {
                id: 'knows-field-1',
                variable: 'note',
                component: 'Text',
                label: localized('Anything to add?'),
              },
            ],
          },
        },
      ],
    },
    {
      id: 'alterForm',
      type: 'AlterForm',
      label: localized('About them'),
      subject: { entity: 'node', types: ['person'] },
      form: {
        fields: [
          {
            id: 'field-1',
            variable: 'nickname',
            prompt: localized('Nickname'),
          },
        ],
      },
    },
    {
      id: 'alterEdgeForm',
      type: 'AlterEdgeForm',
      label: localized('About ties'),
      subject: { entity: 'edge', type: 'knows' },
      form: {
        fields: [
          { id: 'field-1', variable: 'note', prompt: localized('Note') },
        ],
      },
    },
    {
      id: 'dyadCensus',
      type: 'DyadCensus',
      label: localized('Pairs'),
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: 'p1',
          text: localized('Do they know each other?'),
          createEdge: 'knows',
        },
      ],
    },
    {
      id: 'tieStrength',
      type: 'TieStrengthCensus',
      label: localized('Tie strength'),
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: 'p1',
          text: localized('How well?'),
          createEdge: 'knows',
          edgeVariable: 'tieStrength',
          negativeLabel: localized('Not at all'),
        },
      ],
    },
    {
      id: 'ordinalBin',
      type: 'OrdinalBin',
      label: localized('Ordinal'),
      subject: { entity: 'node', types: ['person'] },
      behaviours: { requireCompletePlacement: true },
      unplacedNodesNotice: localized('Place everyone to continue'),
      prompts: [
        {
          id: 'p1',
          text: localized('How strong?'),
          variable: 'strength',
          color: 'ord-color-seq-1',
        },
      ],
    },
    {
      id: 'categoricalBin',
      type: 'CategoricalBin',
      label: localized('Categorical'),
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: 'p1',
          text: localized('Which category?'),
          variable: 'category',
          otherVariable: 'other',
          otherVariablePrompt: localized('Which other?'),
          otherOptionLabel: localized('Something else'),
        },
      ],
    },
    {
      id: 'narrative',
      type: 'Narrative',
      label: localized('Narrative'),
      subject: { entity: 'node', types: ['person'] },
      background: { concentricCircles: 3 },
      presets: [
        {
          id: 'preset',
          label: localized('Preset'),
          layout: 'layoutPosition',
          highlight: [
            {
              label: localized('Flagged'),
              attributes: [
                { id: 'preset-highlight-1', type: 'person', variable: 'flag' },
              ],
            },
          ],
          edges: { display: [{ type: 'knows', label: localized('Knows') }] },
          groupVariable: 'category',
        },
      ],
      behaviours: { automaticLayout: true, freeDraw: true },
      attributesHeading: localized('Attributes'),
      linksHeading: localized('Links'),
      groupsHeading: localized('Groups'),
    },
    {
      id: 'anonymisation',
      type: 'Anonymisation',
      label: localized('Privacy'),
      explanationText: localized('# Privacy title\n\nPrivacy body'),
    },
    {
      id: 'oneToMany',
      type: 'OneToManyDyadCensus',
      label: localized('One to many'),
      subject: { entity: 'node', types: ['person'] },
      behaviours: { removeAfterConsideration: false },
      prompts: [
        { id: 'p1', text: localized('Who knows whom?'), createEdge: 'knows' },
      ],
    },
    {
      id: 'geospatial',
      type: 'Geospatial',
      outsideAreasLabel: localized('Outside Selectable Areas'),
      label: localized('Map'),
      subject: { entity: 'node', types: ['person'] },
      mapOptions: {
        tokenAssetId: 'token',
        style: 'mapbox://styles/mapbox/standard',
        center: [0, 0],
        initialZoom: 1,
        dataSourceAssetId: 'map',
        color: 'node-color-seq-1',
        targetFeatureProperty: 'name',
        allowSearch: true,
      },
      prompts: [
        {
          id: 'p1',
          text: localized('Where do they live?'),
          variable: 'region',
        },
      ],
    },
    {
      id: 'familyPedigree',
      type: 'FamilyPedigree',
      wording: familyPedigreeWordingIn(),
      label: localized('Family'),
      subject: { entity: 'node', types: ['relative'] },
      prompt: localized('Build your family'),
      // Participants choose the words, so the protocol holds the framing
      // question's text.
      framing: 'participantPreference',
      nodeConfiguration: {
        nameAttribute: 'displayName',
        nameField: pedigreeNameField(),
        sexAssignedAtBirthAttribute: 'sex',
        egoAttribute: 'isEgo',
      },
      edgeConfiguration: {
        type: 'family',
        kindAttribute: 'relType',
        gestationalCarrierAttribute: 'isGc',
        currentPartnerAttribute: 'isActive',
      },
      completeness: {
        scope: 'parents',
        enforcement: 'recommended',
        relativesNotRecordedAttribute: 'relativesNotRecorded',
        ...pedigreeCompletenessText(),
      },
      form: {
        fields: [
          {
            id: 'field-1',
            variable: 'birthYear',
            prompt: localized('Birth year?'),
            hint: localized('Approximate is fine'),
          },
        ],
      },
      nominationPrompts: [
        {
          id: 'n1',
          text: localized('Who is affected?'),
          attribute: 'nominated',
        },
      ],
    },
    {
      id: 'narrativePedigree',
      type: 'NarrativePedigree',
      label: localized('Family health'),
      sourceStageId: 'familyPedigree',
      diseases: [
        {
          id: 'd1',
          label: localized('Condition'),
          color: 'node-color-seq-3',
          attribute: 'affected',
          inheritancePattern: 'autosomalDominant',
        },
      ],
      showAtRiskStatuses: true,
      saveSnapshot: localized('Save snapshot'),
      conditionText: {
        selectCondition: localized('Select a condition'),
        snapshotCondition: localized('{title}: {condition}'),
        snapshotInheritance: localized(
          '{title}: {condition} — inheritance for {name}',
        ),
      },
    },
    // Schema 8 has no finish stage; the migration adds this one, with this
    // id and the supplied text.
    {
      id: 'finish',
      type: 'FinishSession',
      mode: 'confirmation',
      label: localized(DEFAULT_FINISH_SESSION_TEXT.en.label),
      content: localized(DEFAULT_FINISH_SESSION_TEXT.en.content),
      finishedContent: localized(
        DEFAULT_FINISH_SESSION_TEXT.en.finishedContent,
      ),
      // The English Network Canvas supplies, as the migration writes it.
      finishLabel: localized('Finish'),
      finishConfirmation: localized(
        'Are you sure you want to finish the interview?',
      ),
      finishFailed: localized(
        'The interview could not be finished. Please try again. If the problem continues, contact the study organizer.',
      ),
      outcome: 'completed',
    },
  ],
});
