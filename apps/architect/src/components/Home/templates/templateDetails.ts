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
export type ArtworkPlacement = {
  /** The most of the card's height that the drawing takes, in percent. */
  max: number;
  /**
   * The outline of what no text may lie on, as steps. Each is a width, counted
   * from the end of the drawing, and the height that its pieces reach up to
   * there, both as parts of the size of the drawing. Hills in a quiet colour do
   * not count.
   */
  outline: (readonly [width: number, height: number])[];
  /**
   * The part of the drawing's width that has to stay beside the question on an
   * open card, counted from the end. What reaches further lies below it.
   */
  beside: number;
  /**
   * Whether the drawing is mirrored in a right-to-left language. A world map
   * and a pedigree have a direction of their own, so they are not.
   */
  mirrors: boolean;
};

type TemplateDetails = {
  summary: MessageDescriptor;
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
      outline: [[1, 0.48]],
      beside: 0.93,
      mirrors: false,
    },
  },
  'mental-health-networks': {
    summary: templateSummaries.mentalHealth,
    description: templateDescriptions.mentalHealth,
    question: {
      stageId: '4451e2a9-3925-540e-b067-8188777de961',
      promptId: 'd4e93f98-2c88-5bcb-880b-8b81f51a7a9a',
    },
    tags: ['types-of-support'],
    Artwork: MentalHealthNetworks,
    artwork: {
      max: 80,
      outline: [
        [0.11, 0.95],
        [0.26, 0.75],
        [1, 0.46],
      ],
      beside: 0.76,
      mirrors: true,
    },
  },
  'social-connection-isolation': {
    summary: templateSummaries.socialConnection,
    description: templateDescriptions.socialConnection,
    question: {
      stageId: '7c48a912-1080-56e4-a7f1-aa5340f19428',
      promptId: 'b4c69670-b40b-5823-b7fb-bed8890fcc9e',
    },
    tags: ['types-of-support'],
    Artwork: SocialConnectionIsolation,
    artwork: {
      max: 88,
      outline: [
        [0.2, 1],
        [0.29, 0.8],
        [0.44, 0.6],
        [0.9, 0.24],
      ],
      beside: 0.72,
      mirrors: true,
    },
  },
  'behavioural-influence-networks': {
    summary: templateSummaries.behaviouralInfluence,
    description: templateDescriptions.behaviouralInfluence,
    question: {
      stageId: '75f2298b-89aa-58c7-bb16-4e1ad7707fbb',
      promptId: '48ca9130-e055-5f69-a437-d25363926276',
    },
    tags: [],
    Artwork: BehaviouralInfluenceNetworks,
    artwork: {
      max: 80,
      outline: [
        [0.36, 0.74],
        [0.46, 0.55],
        [0.98, 0.43],
      ],
      beside: 0.72,
      mirrors: true,
    },
  },
  'care-support-networks': {
    summary: templateSummaries.careSupport,
    description: templateDescriptions.careSupport,
    question: {
      stageId: '74f0c369-3d21-5171-847b-4c8c992cee2a',
      promptId: '8b16941a-d37d-580c-a171-be203b720879',
    },
    tags: ['types-of-support'],
    Artwork: CareSupportNetworks,
    artwork: {
      max: 88,
      outline: [
        [0.58, 0.57],
        [0.73, 0.35],
      ],
      beside: 0.72,
      mirrors: true,
    },
  },
  'sexual-injection-risk-networks': {
    summary: templateSummaries.sexualInjectionRisk,
    description: templateDescriptions.sexualInjectionRisk,
    question: {
      stageId: '6aaa0321-18f5-5412-80fe-a313b547d127',
      promptId: 'd1c59bac-5974-5c8d-9825-909444faeeba',
    },
    tags: [],
    Artwork: SexualInjectionRiskNetworks,
    artwork: {
      max: 66,
      outline: [
        [0.28, 0.68],
        [0.42, 0.55],
        [0.91, 0.44],
        [1, 0.19],
      ],
      beside: 0.8,
      mirrors: true,
    },
  },
  'ipv-help-seeking-networks': {
    summary: templateSummaries.helpSeeking,
    description: templateDescriptions.helpSeeking,
    question: {
      stageId: 'efea833d-1d16-5e25-95a9-87b833f5fc39',
      promptId: '97d42946-20fc-41ef-a6b3-8ddb40f6b23c',
    },
    tags: ['types-of-support'],
    Artwork: IpvHelpSeekingNetworks,
    artwork: {
      max: 78,
      outline: [
        [0.33, 0.68],
        [0.76, 0.31],
        [1, 0.19],
      ],
      beside: 0.72,
      mirrors: true,
    },
  },
  'life-transition-networks': {
    summary: templateSummaries.lifeTransitions,
    description: templateDescriptions.lifeTransitions,
    question: {
      stageId: '14499150-b419-56f9-b160-63ea966c3be4',
    },
    tags: [],
    Artwork: LifeTransitionNetworks,
    artwork: {
      max: 84,
      outline: [
        [0.1, 0.8],
        [0.25, 0.6],
        [0.56, 0.5],
        [1, 0.42],
      ],
      beside: 0.76,
      mirrors: true,
    },
  },
  'eco-genetic-relationship-maps': {
    summary: templateSummaries.ecoGenetic,
    description: templateDescriptions.ecoGenetic,
    question: {
      stageId: '8da19c98-4b25-576b-8a59-f5a86fd277aa',
      promptId: '6ceeaaea-65ec-519b-aa57-f430a8dbbdc4',
    },
    tags: ['types-of-support'],
    Artwork: EcoGeneticRelationshipMaps,
    artwork: {
      max: 70,
      outline: [
        [0.36, 0.7],
        [0.9, 0.38],
      ],
      beside: 0.72,
      mirrors: false,
    },
  },
};
