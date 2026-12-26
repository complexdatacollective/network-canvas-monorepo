import {
  createAppIntl,
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import type { StageType } from '@codaco/protocol-validation';

import { interfaceDisplayName } from '../interfaces/interfaceNames.ts';

const descriptionMessages = defineMessages({
  NameGenerator: {
    id: 'protocolBuilder.stageChooser.description.NameGenerator',
    defaultMessage:
      'A name generator interface which provides a form that participants complete when creating an alter.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  NameGeneratorQuickAdd: {
    id: 'protocolBuilder.stageChooser.description.NameGeneratorQuickAdd',
    defaultMessage:
      'A name generator interface designed for low response-burden. Only requires a label in order to create an alter.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  NameGeneratorRoster: {
    id: 'protocolBuilder.stageChooser.description.NameGeneratorRoster',
    defaultMessage:
      'A name generator specifically for roster data, allowing sorting and filtering of the roster.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  FamilyPedigree: {
    id: 'protocolBuilder.stageChooser.description.FamilyPedigree',
    defaultMessage:
      'An interface where participants draw their family: they select a person and add that person’s parents, siblings, partners or children, describing each new person as they go.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  NarrativePedigree: {
    id: 'protocolBuilder.stageChooser.description.NarrativePedigree',
    defaultMessage:
      'A read-only visualization interface that overlays disease status and inheritance patterns onto a family pedigree collected by a Family Pedigree stage.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  DyadCensus: {
    id: 'protocolBuilder.stageChooser.description.DyadCensus',
    defaultMessage:
      'A name interpreter interface that creates edges by systematically surveying all alters in the interview network.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  OneToManyDyadCensus: {
    id: 'protocolBuilder.stageChooser.description.OneToManyDyadCensus',
    defaultMessage:
      'A name interpreter interface that creates edges by systematically surveying one alter against many others in the interview network.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  TieStrengthCensus: {
    id: 'protocolBuilder.stageChooser.description.TieStrengthCensus',
    defaultMessage:
      'Combines a dyad census with an ordinal attribute to simultaneously capture the strength of ties between alters.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  Sociogram: {
    id: 'protocolBuilder.stageChooser.description.Sociogram',
    defaultMessage:
      'Designed for spatially arranging alters (either manually or automatically), creating edges between them, and nominating alters, which highlights them on the canvas.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  NetworkComposer: {
    id: 'protocolBuilder.stageChooser.description.NetworkComposer',
    defaultMessage:
      'A free-form, single-screen canvas for building a whole network — create nodes, draw multiple edge types, and capture node and edge attributes in one place.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  Narrative: {
    id: 'protocolBuilder.stageChooser.description.Narrative',
    defaultMessage:
      'A qualitative interface that uses "presets" to switch between different views of the data in the network.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  OrdinalBin: {
    id: 'protocolBuilder.stageChooser.description.OrdinalBin',
    defaultMessage:
      'A name interpreter interface that captures ordinal data by allowing the participant to drag and drop alters into bins.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  CategoricalBin: {
    id: 'protocolBuilder.stageChooser.description.CategoricalBin',
    defaultMessage:
      'A name interpreter interface that collects nominal data by allowing the participant to drag and drop alters into circles representing a category.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  AlterForm: {
    id: 'protocolBuilder.stageChooser.description.AlterForm',
    defaultMessage:
      'An interface that allows the participant to fill out a form for each alter in the interview network.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  Geospatial: {
    id: 'protocolBuilder.stageChooser.description.Geospatial',
    defaultMessage:
      'An interface that captures geospatial data by allowing the user to select items on a map',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  AlterEdgeForm: {
    id: 'protocolBuilder.stageChooser.description.AlterEdgeForm',
    defaultMessage:
      'An edge interpreter interface that captures attribute data via a form.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  EgoForm: {
    id: 'protocolBuilder.stageChooser.description.EgoForm',
    defaultMessage:
      'An interface that collects data on your participant (ego).',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  Information: {
    id: 'protocolBuilder.stageChooser.description.Information',
    defaultMessage:
      'A general purpose screen that can be used to present information to participants using a variety of text and media resources.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  LanguageChooser: {
    id: 'protocolBuilder.stageChooser.description.LanguageChooser',
    defaultMessage:
      'A screen where participants choose the language for the rest of the interview, from the languages your protocol offers.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
  FinishSession: {
    id: 'protocolBuilder.stageChooser.description.FinishSession',
    defaultMessage:
      'A screen that ends the interview. Add more than one to end it in different ways, such as a separate ending for participants who are not eligible.',
    description:
      'Description of the interview interface in the New Stage chooser. Stages that end the interview always sit together at the end of the protocol.',
  },
  Anonymisation: {
    id: 'protocolBuilder.stageChooser.description.Anonymisation',
    defaultMessage:
      'An interface that allows the participant to set a passphrase for node anonymisation.',
    description:
      'Description of the interview interface in the New Stage chooser.',
  },
});

const CATEGORIES = {
  GENERATORS: 'Name and Edge Generators',
  SOCIOGRAMS: 'Sociograms',
  INTERPRETERS: 'Name and Edge Interpreters',
  UTILITIES: 'Utilities',
} as const;

export const TAGS = {
  CREATE_NODES: 'Create nodes',
  CREATE_EDGES: 'Create edges',
  EGO_DATA: 'Capture Ego data',
  NODE_ATTRIBUTES: 'Capture Node Attributes',
  EDGE_ATTRIBUTES: 'Capture Edge Attributes',
  ROSTER_DATA: 'Use Roster Data',
  SHOW_MEDIA: 'Display Media',
  PROVIDE_INFORMATION: 'Display Data',
  UTILITIES: 'Utilities',
} as const;
const tagMessages = defineMessages({
  [TAGS.CREATE_NODES]: {
    id: 'protocolBuilder.stageChooser.capability.createNodes',
    defaultMessage: 'Create nodes',
    description:
      'Capability filter and badge on an interface card; the value remains a stable internal key.',
  },
  [TAGS.CREATE_EDGES]: {
    id: 'protocolBuilder.stageChooser.capability.createEdges',
    defaultMessage: 'Create edges',
    description:
      'Capability filter and badge on an interface card; the value remains a stable internal key.',
  },
  [TAGS.EGO_DATA]: {
    id: 'protocolBuilder.stageChooser.capability.egoData',
    defaultMessage: 'Capture Ego data',
    description:
      'Capability filter and badge on an interface card; the value remains a stable internal key.',
  },
  [TAGS.NODE_ATTRIBUTES]: {
    id: 'protocolBuilder.stageChooser.capability.nodeAttributes',
    defaultMessage: 'Capture Node Attributes',
    description:
      'Capability filter and badge on an interface card; the value remains a stable internal key.',
  },
  [TAGS.EDGE_ATTRIBUTES]: {
    id: 'protocolBuilder.stageChooser.capability.edgeAttributes',
    defaultMessage: 'Capture Edge Attributes',
    description:
      'Capability filter and badge on an interface card; the value remains a stable internal key.',
  },
  [TAGS.ROSTER_DATA]: {
    id: 'protocolBuilder.stageChooser.capability.rosterData',
    defaultMessage: 'Use Roster Data',
    description:
      'Capability filter and badge on an interface card; the value remains a stable internal key.',
  },
  [TAGS.SHOW_MEDIA]: {
    id: 'protocolBuilder.stageChooser.capability.showMedia',
    defaultMessage: 'Display Media',
    description:
      'Capability filter and badge on an interface card; the value remains a stable internal key.',
  },
  [TAGS.PROVIDE_INFORMATION]: {
    id: 'protocolBuilder.stageChooser.capability.provideInformation',
    defaultMessage: 'Display Data',
    description:
      'Capability filter and badge on an interface card; the value remains a stable internal key.',
  },
  [TAGS.UTILITIES]: {
    id: 'protocolBuilder.stageChooser.capability.utilities',
    defaultMessage: 'Utilities',
    description:
      'Capability filter and badge on an interface card, for stages that set up the interview (such as choosing its language or setting a passphrase) rather than collect or display network data.',
  },
});

const isTag = (tag: string): tag is Tag => Object.hasOwn(tagMessages, tag);

export const interfaceTagLabel = (tag: string, intl: IntlShape): string => {
  const descriptor: MessageDescriptor | undefined = isTag(tag)
    ? tagMessages[tag]
    : undefined;
  return descriptor ? intl.formatMessage(descriptor) : tag;
};

export const TAG_COLORS = {
  [TAGS.CREATE_NODES]: 'neon-coral',
  [TAGS.CREATE_EDGES]: 'mustard',
  [TAGS.EGO_DATA]: 'sea-green',
  [TAGS.NODE_ATTRIBUTES]: 'cerulean-blue',
  [TAGS.EDGE_ATTRIBUTES]: 'purple-pizazz',
  [TAGS.ROSTER_DATA]: 'paradise-pink',
  [TAGS.SHOW_MEDIA]: 'neon-carrot',
  [TAGS.PROVIDE_INFORMATION]: 'barbie-pink',
  [TAGS.UTILITIES]: 'kiwi',
} as const;

// Define the interface types as a const array first
const INTERFACE_TYPE_NAMES = [
  'NameGenerator',
  'NameGeneratorQuickAdd',
  'NameGeneratorRoster',
  'FamilyPedigree',
  'NarrativePedigree',
  'DyadCensus',
  'OneToManyDyadCensus',
  'TieStrengthCensus',
  'Sociogram',
  'NetworkComposer',
  'Narrative',
  'OrdinalBin',
  'CategoricalBin',
  'AlterForm',
  'Geospatial',
  'AlterEdgeForm',
  'EgoForm',
  'Information',
  'LanguageChooser',
  'Anonymisation',
  'FinishSession',
] as const;

// Type helpers
type InterfaceTypeName = (typeof INTERFACE_TYPE_NAMES)[number];
type Category = (typeof CATEGORIES)[keyof typeof CATEGORIES];
type Tag = (typeof TAGS)[keyof typeof TAGS];

export type InterfaceType = {
  type: InterfaceTypeName;
  tags: Tag[];
  category: Category;
  title: string;
  keywords: string;
  description: string;
};

/**
 * Everything about an interface EXCEPT what it is called. The title is not
 * written here: it is the same researcher-facing name the map of the
 * stages announces, so both read it from `@codaco/protocol-builder`. Held apart, the
 * two drifted for six interfaces.
 */
type InterfaceDefinition = Omit<InterfaceType, 'title' | 'description'> & {
  description: MessageDescriptor;
};

const INTERFACE_DEFINITIONS: InterfaceDefinition[] = [
  {
    category: CATEGORIES.GENERATORS,
    tags: [TAGS.CREATE_NODES, TAGS.NODE_ATTRIBUTES, TAGS.ROSTER_DATA],
    keywords: 'namegenerator name generator form attributes nodes node roster',
    type: 'NameGenerator',
    description: descriptionMessages.NameGenerator,
  },
  {
    category: CATEGORIES.GENERATORS,
    tags: [TAGS.CREATE_NODES, TAGS.ROSTER_DATA],
    keywords:
      'namegenerator name generator quick add simple easy nodes node create roster',
    type: 'NameGeneratorQuickAdd',
    description: descriptionMessages.NameGeneratorQuickAdd,
  },
  {
    category: CATEGORIES.GENERATORS,
    tags: [TAGS.CREATE_NODES, TAGS.ROSTER_DATA],
    keywords:
      'namegenerator name generator search add import list filter roster nodes node csv create',
    type: 'NameGeneratorRoster',
    description: descriptionMessages.NameGeneratorRoster,
  },
  {
    category: CATEGORIES.GENERATORS,
    // Captures node attributes (name, gender, sex, form fields) and edge
    // attributes (relationship kind, gestational carrier, current partner).
    tags: [
      TAGS.CREATE_NODES,
      TAGS.CREATE_EDGES,
      TAGS.NODE_ATTRIBUTES,
      TAGS.EDGE_ATTRIBUTES,
    ],
    keywords:
      'family pedigree tree census namegenerator name generator nodes node edges edge',
    type: 'FamilyPedigree',
    description: descriptionMessages.FamilyPedigree,
  },
  {
    category: CATEGORIES.SOCIOGRAMS,
    // Read-only visualisation: displays data, captures nothing.
    tags: [TAGS.PROVIDE_INFORMATION],
    keywords:
      'narrative pedigree disease visualize visualise genetics inheritance focal hereditary',
    type: 'NarrativePedigree',
    description: descriptionMessages.NarrativePedigree,
  },
  {
    category: CATEGORIES.GENERATORS,
    tags: [TAGS.CREATE_EDGES],
    keywords: 'edge tie generator edges create add',
    type: 'DyadCensus',
    description: descriptionMessages.DyadCensus,
  },
  {
    category: CATEGORIES.GENERATORS,
    tags: [TAGS.CREATE_EDGES],
    keywords: 'edge tie generator edges create add',
    type: 'OneToManyDyadCensus',
    description: descriptionMessages.OneToManyDyadCensus,
  },
  {
    category: CATEGORIES.GENERATORS,
    tags: [TAGS.CREATE_EDGES, TAGS.EDGE_ATTRIBUTES],
    keywords: 'edge tie generator census dyad edges create strength ordinal',
    type: 'TieStrengthCensus',
    description: descriptionMessages.TieStrengthCensus,
  },
  {
    category: CATEGORIES.SOCIOGRAMS,
    tags: [TAGS.CREATE_EDGES, TAGS.NODE_ATTRIBUTES, TAGS.SHOW_MEDIA],
    keywords: 'sociogram visual edges highlight visualize visualise',
    type: 'Sociogram',
    description: descriptionMessages.Sociogram,
  },
  {
    category: CATEGORIES.SOCIOGRAMS,
    tags: [
      TAGS.CREATE_NODES,
      TAGS.CREATE_EDGES,
      TAGS.NODE_ATTRIBUTES,
      TAGS.EDGE_ATTRIBUTES,
    ],
    keywords:
      'network composer sociogram free form notepad build construct nodes edges attributes single screen',
    type: 'NetworkComposer',
    description: descriptionMessages.NetworkComposer,
  },
  {
    category: CATEGORIES.SOCIOGRAMS,
    tags: [TAGS.PROVIDE_INFORMATION, TAGS.SHOW_MEDIA],
    keywords:
      'sociogram narrative visual visualize highlight community qualitative',
    type: 'Narrative',
    description: descriptionMessages.Narrative,
  },
  {
    category: CATEGORIES.INTERPRETERS,
    tags: [TAGS.NODE_ATTRIBUTES],
    keywords: 'ordinal bin node attributes categorical name interpreter',
    type: 'OrdinalBin',
    description: descriptionMessages.OrdinalBin,
  },
  {
    category: CATEGORIES.INTERPRETERS,
    tags: [TAGS.NODE_ATTRIBUTES],
    keywords: 'categorical bin node attributes name interpreter',
    type: 'CategoricalBin',
    description: descriptionMessages.CategoricalBin,
  },
  {
    category: CATEGORIES.INTERPRETERS,
    tags: [TAGS.NODE_ATTRIBUTES],
    keywords: 'alter attributes node interpreter form forms',
    type: 'AlterForm',
    description: descriptionMessages.AlterForm,
  },
  {
    category: CATEGORIES.INTERPRETERS,
    tags: [TAGS.NODE_ATTRIBUTES],
    keywords: 'alter attributes node interpreter map',
    type: 'Geospatial',
    description: descriptionMessages.Geospatial,
  },
  {
    category: CATEGORIES.INTERPRETERS,
    tags: [TAGS.EDGE_ATTRIBUTES],
    keywords: 'edge attributes form forms edge interpreter',
    type: 'AlterEdgeForm',
    description: descriptionMessages.AlterEdgeForm,
  },
  {
    category: CATEGORIES.INTERPRETERS,
    tags: [TAGS.EGO_DATA],
    keywords: 'ego survey participant form forms',
    type: 'EgoForm',
    description: descriptionMessages.EgoForm,
  },
  {
    category: CATEGORIES.UTILITIES,
    tags: [TAGS.SHOW_MEDIA, TAGS.PROVIDE_INFORMATION, TAGS.UTILITIES],
    keywords:
      'instruction text participant guide intro image video audio media resource',
    type: 'Information',
    description: descriptionMessages.Information,
  },
  {
    category: CATEGORIES.UTILITIES,
    tags: [TAGS.UTILITIES],
    keywords:
      'language languages translation translate multilingual locale choose chooser participant',
    type: 'LanguageChooser',
    description: descriptionMessages.LanguageChooser,
  },
  {
    category: CATEGORIES.UTILITIES,
    tags: [TAGS.UTILITIES],
    keywords:
      'anonymisation anonymization anonymise anonymize passphrase password encrypt encryption encrypted privacy protect security participant',
    type: 'Anonymisation',
    description: descriptionMessages.Anonymisation,
  },
  {
    category: CATEGORIES.UTILITIES,
    tags: [TAGS.UTILITIES],
    keywords:
      'finish end ending complete completed close closing screen outcome ineligible eligible terminate thank you',
    type: 'FinishSession',
    description: descriptionMessages.FinishSession,
  },
];

/**
 * The interfaces the New Stage screen offers, each carrying the one name this
 * app uses for it. `InterfaceTypeName` is a subset of the schema's `StageType`
 * — TypeScript rejects this lookup if one ever names a stage the schema does
 * not — so a new interface cannot reach this list without also being named.
 */
const defaultIntl = createAppIntl({ locale: 'en' });
export const getInterfaceTypes = (
  intl: IntlShape = defaultIntl,
): InterfaceType[] =>
  INTERFACE_DEFINITIONS.map((definition) => ({
    ...definition,
    title:
      interfaceDisplayName(definition.type satisfies StageType, intl) ??
      definition.type,
    description: intl.formatMessage(definition.description),
    keywords: `${definition.keywords} ${definition.tags.map((tag) => interfaceTagLabel(tag, intl)).join(' ')}`,
  }));
