import { describe, expect, it } from 'vitest';

import {
  type Codebook,
  type Stage,
  stageSchema,
} from '@codaco/protocol-validation';
import type { SectionDoc } from '@codaco/studio-sync/apply';

import { testId, testTypeId } from '../../testing/testId.ts';
import {
  heldByDraft,
  stagesLeftWithoutWork,
  stagesLeftWithUnworkableOneToManyTypes,
  stagesWithDraft,
  stageWorkWithDraft,
} from '../edgeTypeStages.ts';

const EDGE = testTypeId('edge');
const PERSON = testTypeId('person');
const UNDER_EDIT = testId('stage/under-edit');
const OTHER = testId('stage/other');

const census = (id: string, prompt: SectionDoc = {}): SectionDoc => ({
  id,
  type: 'OneToManyDyadCensus',
  label: { 'en-US': id },
  subject: { entity: 'node', types: [PERSON] },
  prompts: [
    {
      id: testId(`${id}/prompt`),
      text: { 'en-US': 'Who does this person know?' },
      createEdge: EDGE,
      focalTypes: [PERSON],
      listedTypes: [PERSON],
      ...prompt,
    },
  ],
});

const asStage = (document: SectionDoc): Stage => stageSchema.parse(document);

const OTHER_STAGE = asStage(census(OTHER));
const SAVED = [OTHER_STAGE, asStage(census(UNDER_EDIT))];

describe('the stages an edge type edit inside a stage edit is judged against', () => {
  it('judges the stage under edit by its draft', () => {
    const draft = census(UNDER_EDIT, { focalRole: 'target' });
    expect(stagesWithDraft(SAVED, UNDER_EDIT, draft)).toEqual([
      OTHER_STAGE,
      asStage(draft),
    ]);
  });

  it('keeps the stored copy while the draft is not a valid stage yet', () => {
    const draft = { ...census(UNDER_EDIT), label: { 'en-US': '' } };
    expect(stageSchema.safeParse(draft).success).toBe(false);
    expect(stagesWithDraft(SAVED, UNDER_EDIT, draft)).toEqual(SAVED);
  });

  it('adds a new stage once its draft is a valid stage', () => {
    const draft = census(UNDER_EDIT);
    expect(stagesWithDraft([OTHER_STAGE], UNDER_EDIT, draft)).toEqual([
      OTHER_STAGE,
      asStage(draft),
    ]);
    expect(
      stagesWithDraft([OTHER_STAGE], UNDER_EDIT, { ...draft, prompts: [] }),
    ).toEqual([OTHER_STAGE]);
  });
});

describe('the stages that the checks of an edge type’s allowed connections judge inside a stage edit', () => {
  const PLACE = testTypeId('place');
  const codebook: Codebook = {
    node: {},
    edge: { [EDGE]: { name: 'edge', color: 'edge-color-seq-1' } },
  };
  const placesOnly: SectionDoc = {
    endpointRules: [{ sourceType: PLACE, targetType: PLACE }],
  };
  const name = ({ label }: { label: unknown }) => JSON.stringify(label);
  const unnamed = (document: SectionDoc) => ({
    ...document,
    label: { 'en-US': '' },
  });

  it('judges the prompts of a census draft that is not a valid stage yet, named as the protocol stores it', () => {
    const draft = unnamed(census(UNDER_EDIT));
    // The protocol stores the stage with a prompt on another edge type.
    const stored = asStage(
      census(UNDER_EDIT, { createEdge: testTypeId('another') }),
    );
    expect(stageSchema.safeParse(draft).success).toBe(false);

    expect(
      stagesLeftWithoutWork(
        stageWorkWithDraft([stored], UNDER_EDIT, draft),
        codebook,
        EDGE,
        { stored: {}, document: placesOnly },
        name,
      ),
    ).toEqual([JSON.stringify({ 'en-US': UNDER_EDIT })]);
  });

  it('judges a new census stage before its draft is valid', () => {
    const draft = unnamed(
      census(UNDER_EDIT, {
        focalTypes: [PERSON, PLACE],
        listedTypes: [PERSON, PLACE],
      }),
    );
    const leftUnworkable = stagesLeftWithUnworkableOneToManyTypes(
      stageWorkWithDraft([OTHER_STAGE], UNDER_EDIT, {
        ...draft,
        subject: { entity: 'node', types: [PERSON, PLACE] },
      }),
      codebook,
      EDGE,
      {
        stored: {},
        document: {
          endpointRules: [{ sourceType: PERSON, targetType: PERSON }],
        },
      },
      name,
    );
    expect(leftUnworkable).toEqual([JSON.stringify({ 'en-US': '' })]);
  });

  it('keeps the stored copy of a draft that is not a census', () => {
    const draft = { id: UNDER_EDIT, type: 'Sociogram', prompts: 'unreadable' };
    expect(stageWorkWithDraft(SAVED, UNDER_EDIT, draft)).toEqual(SAVED);
  });
});

describe('what a stage draft of any shape binds an edge type to', () => {
  it('reads the focal roles of a One-to-Many census that is not a valid stage yet', () => {
    const draft = {
      ...census(UNDER_EDIT, { focalRole: 'source' }),
      label: { 'en-US': '' },
    };
    expect(heldByDraft(draft, EDGE)).toEqual({
      pedigree: false,
      focalRoles: true,
    });
    expect(heldByDraft(census(UNDER_EDIT), EDGE).focalRoles).toBe(false);
  });

  it('reads the relationship type of a Family Pedigree', () => {
    const draft = {
      id: UNDER_EDIT,
      type: 'FamilyPedigree',
      edgeConfiguration: { type: EDGE },
    };
    expect(heldByDraft(draft, EDGE)).toEqual({
      pedigree: true,
      focalRoles: false,
    });
    expect(heldByDraft(draft, testTypeId('another')).pedigree).toBe(false);
  });
});

describe('the stages that an edge type change leaves with an unworkable focal or listed node type', () => {
  const PLACE = testTypeId('place');
  const stage = asStage({
    ...census(UNDER_EDIT),
    subject: { entity: 'node', types: [PERSON, PLACE] },
    prompts: [
      {
        id: testId('places-prompt'),
        text: { 'en-US': 'Who visits this place?' },
        createEdge: EDGE,
        focalTypes: [PLACE],
        listedTypes: [PERSON],
      },
      {
        id: testId('people-prompt'),
        text: { 'en-US': 'Who does this person know?' },
        createEdge: EDGE,
        focalTypes: [PERSON],
        listedTypes: [PERSON],
      },
    ],
  });
  const rules = (sourceType: string, targetType: string): SectionDoc => ({
    endpointRules: [{ sourceType, targetType }],
  });
  const leftUnworkable = (stored: SectionDoc, document: SectionDoc) =>
    stagesLeftWithUnworkableOneToManyTypes(
      [stage],
      {
        node: {},
        edge: { [EDGE]: { name: 'edge', color: 'edge-color-seq-1' } },
      },
      EDGE,
      { stored, document },
      ({ id }) => id,
    );

  it('names a stage when the change breaks a prompt, though another prompt of the stage was already broken', () => {
    // Only people may know each other, so the places prompt is already
    // broken. Letting only places connect breaks the people prompt as well.
    expect(leftUnworkable(rules(PERSON, PERSON), rules(PLACE, PLACE))).toEqual([
      UNDER_EDIT,
    ]);
  });

  it('names a stage when the change leaves a listed node type with no focal node type', () => {
    const peopleAndPlaces = asStage({
      ...census(OTHER),
      subject: { entity: 'node', types: [PERSON, PLACE] },
      prompts: [
        {
          id: testId('people-and-places-prompt'),
          text: { 'en-US': 'Who and where does this person know?' },
          createEdge: EDGE,
          focalTypes: [PERSON],
          listedTypes: [PERSON, PLACE],
        },
      ],
    });
    const peopleKnowPeople = { sourceType: PERSON, targetType: PERSON };
    // Each person still lists people, but places are never listed.
    expect(
      stagesLeftWithUnworkableOneToManyTypes(
        [peopleAndPlaces],
        {
          node: {},
          edge: { [EDGE]: { name: 'edge', color: 'edge-color-seq-1' } },
        },
        EDGE,
        {
          stored: {
            endpointRules: [
              peopleKnowPeople,
              { sourceType: PERSON, targetType: PLACE },
            ],
          },
          document: { endpointRules: [peopleKnowPeople] },
        },
        ({ id }) => id,
      ),
    ).toEqual([OTHER]);
  });

  it('does not name a stage whose broken prompt stays as broken as it was', () => {
    expect(
      leftUnworkable(rules(PERSON, PERSON), {
        endpointRules: [
          { sourceType: PERSON, targetType: PERSON },
          { sourceType: PERSON, targetType: PERSON },
        ],
      }),
    ).toEqual([]);
  });
});
