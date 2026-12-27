import type { ComponentType } from 'react';

import type { MessageDescriptor } from '@codaco/app-i18n/messages';

import BehaviouralInfluenceNetworks from './artwork/BehaviouralInfluenceNetworks';
import CareSupportNetworks from './artwork/CareSupportNetworks';
import EcoGeneticRelationshipMaps from './artwork/EcoGeneticRelationshipMaps';
import IpvHelpSeekingNetworks from './artwork/IpvHelpSeekingNetworks';
import LifeTransitionNetworks from './artwork/LifeTransitionNetworks';
import MentalHealthNetworks from './artwork/MentalHealthNetworks';
import SexualInjectionRiskNetworks from './artwork/SexualInjectionRiskNetworks';
import SocialConnectionIsolation from './artwork/SocialConnectionIsolation';
import TransnationalNetworks from './artwork/TransnationalNetworks';
import type { ExampleQuestionSource } from './exampleQuestion';
import type { TaggedFeature } from './templateFeatures';
import { templateDescriptions, templateSummaries } from './templateMessages';

/** How a drawing is placed in a card. `cut-paper.css` explains the values. */
type ArtworkPlacement = {
  /** The most of the card's height that the drawing takes, in percent. */
  max: number;
  /** The part of the drawing's height that has to stay below the text. */
  clear: number;
  /**
   * The same in an open card, whose question is wider than the summary and so
   * reaches the high part of some drawings. `clear`, unless it is given.
   */
  clearWhenOpen?: number;
  /** In a slim card above or below the open one: height and offset, in percent. */
  band: { height: number; offset: number };
  /** In a slim card beside the open one: width and offset, in percent. */
  tall: { width: number; offset: number };
  /**
   * Whether the drawing is mirrored in a right-to-left language. A world map
   * and a pedigree have a direction of their own, so they are not.
   */
  mirrors: boolean;
};

type TemplateDetails = {
  summary: MessageDescriptor;
  /** How much of the card's width the summary takes, in percent. */
  summaryWidth: { wall: number; stacked: number };
  description: MessageDescriptor;
  question: ExampleQuestionSource;
  /** Features that cannot be read from the protocol (see `templateFeatures`). */
  tags: TaggedFeature[];
  Artwork: ComponentType;
  artwork: ArtworkPlacement;
};

/**
 * What the start screen says and draws for each bundled template, by the
 * template's id. Its name, stages and other features come from the protocol.
 * A unit test fails when a bundled template has no entry.
 */
export const templateDetails: Record<string, TemplateDetails | undefined> = {
  'transnational-networks': {
    summary: templateSummaries.transnational,
    summaryWidth: { wall: 98, stacked: 74 },
    description: templateDescriptions.transnational,
    question: {
      stageId: 'c7c259c8-eccd-51ce-9dc6-39b2f2a3b4d5',
      promptId: '3c035e52-8a27-5fcc-93e9-1bf9e59beb39',
      sentence: 1,
    },
    tags: ['types-of-support'],
    Artwork: TransnationalNetworks,
    artwork: {
      max: 88,
      clear: 0.5,
      band: { height: 310, offset: -2.5 },
      tall: { width: 400, offset: -25 },
      mirrors: false,
    },
  },
  'mental-health-networks': {
    summary: templateSummaries.mentalHealth,
    summaryWidth: { wall: 78, stacked: 74 },
    description: templateDescriptions.mentalHealth,
    question: {
      stageId: '4451e2a9-3925-540e-b067-8188777de961',
      promptId: 'd4e93f98-2c88-5bcb-880b-8b81f51a7a9a',
    },
    tags: ['types-of-support'],
    Artwork: MentalHealthNetworks,
    artwork: {
      max: 80,
      clear: 0.4,
      band: { height: 310, offset: -2.5 },
      tall: { width: 330, offset: -76 },
      mirrors: true,
    },
  },
  'social-connection-isolation': {
    summary: templateSummaries.socialConnection,
    summaryWidth: { wall: 71, stacked: 52 },
    description: templateDescriptions.socialConnection,
    question: {
      stageId: '7c48a912-1080-56e4-a7f1-aa5340f19428',
      promptId: 'b4c69670-b40b-5823-b7fb-bed8890fcc9e',
    },
    tags: ['types-of-support'],
    Artwork: SocialConnectionIsolation,
    artwork: {
      max: 88,
      clear: 0.36,
      band: { height: 310, offset: -15 },
      tall: { width: 360, offset: -10 },
      mirrors: true,
    },
  },
  'behavioural-influence-networks': {
    summary: templateSummaries.behaviouralInfluence,
    summaryWidth: { wall: 76, stacked: 48 },
    description: templateDescriptions.behaviouralInfluence,
    question: {
      stageId: '75f2298b-89aa-58c7-bb16-4e1ad7707fbb',
      promptId: '48ca9130-e055-5f69-a437-d25363926276',
    },
    tags: [],
    Artwork: BehaviouralInfluenceNetworks,
    artwork: {
      max: 80,
      clear: 0.48,
      clearWhenOpen: 0.8,
      band: { height: 310, offset: -17 },
      tall: { width: 330, offset: -57 },
      mirrors: true,
    },
  },
  'care-support-networks': {
    summary: templateSummaries.careSupport,
    summaryWidth: { wall: 98, stacked: 74 },
    description: templateDescriptions.careSupport,
    question: {
      stageId: '74f0c369-3d21-5171-847b-4c8c992cee2a',
      promptId: '8b16941a-d37d-580c-a171-be203b720879',
    },
    tags: ['types-of-support'],
    Artwork: CareSupportNetworks,
    artwork: {
      max: 88,
      clear: 0.54,
      band: { height: 310, offset: -5 },
      tall: { width: 330, offset: -70 },
      mirrors: true,
    },
  },
  'sexual-injection-risk-networks': {
    summary: templateSummaries.sexualInjectionRisk,
    summaryWidth: { wall: 90, stacked: 74 },
    description: templateDescriptions.sexualInjectionRisk,
    question: {
      stageId: '6aaa0321-18f5-5412-80fe-a313b547d127',
      promptId: 'd1c59bac-5974-5c8d-9825-909444faeeba',
    },
    tags: [],
    Artwork: SexualInjectionRiskNetworks,
    artwork: {
      max: 66,
      clear: 0.6,
      band: { height: 310, offset: -46 },
      tall: { width: 400, offset: -4 },
      mirrors: true,
    },
  },
  'ipv-help-seeking-networks': {
    summary: templateSummaries.helpSeeking,
    summaryWidth: { wall: 75, stacked: 74 },
    description: templateDescriptions.helpSeeking,
    question: {
      stageId: 'efea833d-1d16-5e25-95a9-87b833f5fc39',
      promptId: '97d42946-20fc-41ef-a6b3-8ddb40f6b23c',
    },
    tags: ['types-of-support'],
    Artwork: IpvHelpSeekingNetworks,
    artwork: {
      max: 78,
      clear: 0.28,
      clearWhenOpen: 0.75,
      band: { height: 310, offset: -17 },
      tall: { width: 380, offset: -6 },
      mirrors: true,
    },
  },
  'life-transition-networks': {
    summary: templateSummaries.lifeTransitions,
    summaryWidth: { wall: 98, stacked: 74 },
    description: templateDescriptions.lifeTransitions,
    question: {
      stageId: '14499150-b419-56f9-b160-63ea966c3be4',
    },
    tags: [],
    Artwork: LifeTransitionNetworks,
    artwork: {
      max: 84,
      clear: 0.56,
      band: { height: 310, offset: -5 },
      tall: { width: 272, offset: -54 },
      mirrors: true,
    },
  },
  'eco-genetic-relationship-maps': {
    summary: templateSummaries.ecoGenetic,
    summaryWidth: { wall: 90, stacked: 74 },
    description: templateDescriptions.ecoGenetic,
    question: {
      stageId: '8da19c98-4b25-576b-8a59-f5a86fd277aa',
      promptId: '6ceeaaea-65ec-519b-aa57-f430a8dbbdc4',
    },
    tags: ['types-of-support'],
    Artwork: EcoGeneticRelationshipMaps,
    artwork: {
      max: 70,
      clear: 0.65,
      band: { height: 298, offset: 1 },
      tall: { width: 380, offset: -146 },
      mirrors: false,
    },
  },
};
