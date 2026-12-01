import { describe, expect, it } from 'vitest';

import { testVariableId } from '../../../testing/testId.ts';
import {
  fitPresetsToNodeTypes,
  fitPromptsToNodeTypes,
  presetsDescribeNodeType,
  promptsDescribeNodeType,
  promptsNameFocalType,
  promptsNeedingNodeType,
  SUBJECT_INDEPENDENT_FIELDS,
  SUBJECT_INDEPENDENT_PARTS,
  subjectDependentPaths,
  subjectDependentResets,
} from '../subjectReset.ts';

const NAME = testVariableId('name');

describe('what a subject change invalidates', () => {
  /**
   * Written out rather than derived from the constant. A test that feeds the
   * list back in cannot see a member leave it — deleting `'panelTitle'`
   * removes it from both sides at once and stays green — and the point of the
   * list is that a protocol edited in Architect and a protocol edited here
   * lose and keep exactly the same things.
   */
  it("keeps what Architect keeps, named one by one, and a pedigree's words", () => {
    expect([...SUBJECT_INDEPENDENT_FIELDS]).toEqual([
      'id',
      'type',
      'label',
      'interviewScript',
      'panelTitle',
      'subject',
      'allAddedNotice',
      'maxNodesNotice',
      'minNodesNotice',
      'unnamedLabel',
      'addNamePlaceholder',
      'unplacedNodesNotice',
      'outsideAreasLabel',
      'groupsHeading',
      'attributesHeading',
      'linksHeading',
      'conditionText',
      // The Family Pedigree's words for the participant, which only schema 9
      // stages hold: prose about the task, which Architect never edits.
      'wording',
    ]);
  });

  it('keeps only what does not describe the subject', () => {
    const resets = subjectDependentResets(
      [
        'id',
        'type',
        'label',
        'interviewScript',
        'subject',
        'prompts',
        'form',
        'panels',
      ],
      {},
    );

    expect(resets.map((reset) => reset.key)).toEqual([
      'form',
      'panels',
      'prompts',
    ]);
  });

  it('names a key only the interface template knows about', () => {
    const resets = subjectDependentResets(['prompts'], {
      behaviours: { removeAfterConsideration: true },
    });

    expect(resets).toEqual([
      { key: 'behaviours', value: { removeAfterConsideration: true } },
      { key: 'prompts', value: undefined },
    ]);
  });

  /**
   * A capability the researcher has never opened contributes nothing to the
   * form's values while still holding configuration that belongs to the old
   * subject. Reading only the form would leave it in the saved stage.
   */
  it('names a key the form has but the draft does not, and the reverse', () => {
    const resets = subjectDependentResets(['panels', 'quickAdd'], {});

    expect(resets.map((reset) => reset.key)).toEqual(['panels', 'quickAdd']);
  });

  it('keeps prose inside a key that describes the subject', () => {
    expect(SUBJECT_INDEPENDENT_PARTS).toEqual({
      nodeConfiguration: ['nameField'],
    });
    const nameField = { prompt: { en: 'Name' } };

    expect(
      subjectDependentResets(['nodeConfiguration'], {}, () => ({
        nameAttribute: NAME,
        nameField,
      })),
    ).toEqual([{ key: 'nodeConfiguration', value: { nameField } }]);
  });

  it('removes a key whose prose it keeps is absent', () => {
    expect(
      subjectDependentResets(['nodeConfiguration'], {}, () => ({
        nameAttribute: NAME,
      })),
    ).toEqual([{ key: 'nodeConfiguration', value: undefined }]);
  });

  it('counts as lost only the parts of a key it does not keep', () => {
    expect(
      subjectDependentPaths('nodeConfiguration', {
        nameAttribute: NAME,
        nameField: { prompt: { en: 'Name' } },
      }),
    ).toEqual(['nodeConfiguration.nameAttribute']);
    expect(
      subjectDependentPaths('nodeConfiguration', {
        nameField: { prompt: { en: 'Name' } },
      }),
    ).toEqual([]);
    expect(subjectDependentPaths('prompts', [])).toEqual(['prompts']);
  });
});

describe('fitting prompts to the node types a stage shows', () => {
  const [A, B, C] = ['type-a', 'type-b', 'type-c'];
  const byType = (order: readonly string[]) => ({
    id: 'rule-type',
    property: '@type',
    order,
  });
  const byAttribute = (type: string) => ({
    id: `rule-${type}`,
    type,
    property: 'attribute',
    direction: 'asc',
  });

  it('takes a removed type out of a node type rule and keeps the rest', () => {
    expect(
      fitPromptsToNodeTypes(
        [{ id: 'prompt-1', sortOrder: [byType([C, B, A])] }],
        [B],
        [A, C],
      ),
    ).toEqual([{ id: 'prompt-1', sortOrder: [byType([C, A])] }]);
  });

  it('does not put an added type into a node type rule', () => {
    expect(
      fitPromptsToNodeTypes(
        [{ id: 'prompt-1', bucketSortOrder: [byType([B, A])] }],
        [],
        [A, B, C],
      ),
    ).toBeUndefined();
  });

  it('removes a node type rule when the stage is left showing one type', () => {
    expect(
      fitPromptsToNodeTypes(
        [
          {
            id: 'prompt-1',
            sortOrder: [byType([B, A]), byAttribute(A), byAttribute(B)],
          },
        ],
        [B],
        [A],
      ),
    ).toEqual([{ id: 'prompt-1', sortOrder: [byAttribute(A)] }]);
  });

  it('removes a list that is left empty', () => {
    expect(
      fitPromptsToNodeTypes(
        [{ id: 'prompt-1', binSortOrder: [byType([B]), byAttribute(B)] }],
        [B],
        [A, C],
      ),
    ).toEqual([{ id: 'prompt-1' }]);
  });
});

describe('the prompts that need a node type', () => {
  const [A, B] = ['type-a', 'type-b'];
  const allowsOnly =
    (pair: readonly string[]) =>
    (_edgeType: string, types: readonly string[]) =>
      pair.every((type) => types.includes(type));

  it('names a highlight prompt that highlights only the type, by position', () => {
    expect(
      promptsNeedingNodeType(
        [
          { highlight: [{ type: A }, { type: B }] },
          { highlight: [{ type: A }] },
        ],
        A,
        [B],
        () => true,
      ),
    ).toEqual({ highlight: [2], connect: [], focal: [] });
  });

  it('names a connect prompt whose edge type joins none of the types left', () => {
    expect(
      promptsNeedingNodeType(
        [{ edges: { create: 'knows' } }, { edges: { display: ['knows'] } }],
        A,
        [B],
        allowsOnly([A, B]),
      ),
    ).toEqual({ highlight: [], connect: [1], focal: [] });
  });

  it('names no connect prompt whose edge type still joins the types left', () => {
    expect(
      promptsNeedingNodeType(
        [{ edges: { create: 'knows' } }, { edges: { create: 'likes' } }],
        A,
        [B],
        (edgeType, types) => edgeType === 'knows' && types.includes(B),
      ),
    ).toEqual({ highlight: [], connect: [2], focal: [] });
  });
});

describe('fitting focal node types to the node types a stage shows', () => {
  const [A, B, C] = ['type-a', 'type-b', 'type-c'];

  it('takes a removed type out of the focal node types, as it does from a sort rule', () => {
    expect(
      fitPromptsToNodeTypes(
        [{ id: 'prompt-1', createEdge: 'knows', focalTypes: [A, B] }],
        [B],
        [A, C],
        [A, B, C],
      ),
    ).toEqual([{ id: 'prompt-1', createEdge: 'knows', focalTypes: [A] }]);
    expect(promptsDescribeNodeType([{ focalTypes: [A, B] }], B)).toBe(true);
    expect(promptsNameFocalType([{ focalTypes: [A, B] }], B)).toBe(true);
    expect(promptsNameFocalType([{ focalTypes: [A] }, {}], B)).toBe(false);
  });

  it('gives a prompt with no focal node types the types the stage showed before, when a type is added', () => {
    expect(
      fitPromptsToNodeTypes(
        [
          { id: 'prompt-1', createEdge: 'knows' },
          { id: 'prompt-2', createEdge: 'knows', focalTypes: [A] },
        ],
        [],
        [A, B],
        [A],
      ),
    ).toEqual([
      { id: 'prompt-1', createEdge: 'knows', focalTypes: [A] },
      { id: 'prompt-2', createEdge: 'knows', focalTypes: [A] },
    ]);
    expect(
      fitPromptsToNodeTypes(
        [{ id: 'prompt-1', createEdge: 'knows' }],
        [B],
        [A, C],
        [A, B],
      ),
    ).toEqual([{ id: 'prompt-1', createEdge: 'knows', focalTypes: [A] }]);
  });

  it('gives focal node types only to the prompts of a One-to-Many Dyad Census stage', () => {
    expect(
      fitPromptsToNodeTypes(
        [{ id: 'prompt-1', createEdge: 'knows' }],
        [],
        [A, B],
      ),
    ).toBeUndefined();
  });

  it('leaves a prompt with no focal node types alone when a type is only removed', () => {
    expect(
      fitPromptsToNodeTypes(
        [{ id: 'prompt-1', createEdge: 'knows' }],
        [C],
        [A, B],
        [A, B, C],
      ),
    ).toBeUndefined();
  });

  it('removes the focal node types when the stage is left showing one type', () => {
    expect(
      fitPromptsToNodeTypes(
        [{ id: 'prompt-1', createEdge: 'knows', focalTypes: [A] }],
        [B],
        [A],
        [A, B],
      ),
    ).toEqual([{ id: 'prompt-1', createEdge: 'knows' }]);
  });
});

describe('the One-to-Many Dyad Census prompts that need a node type', () => {
  const [PERSON, PLACE, GROUP] = ['person', 'place', 'group'];
  // Knows joins a person to a place, and a group to a group.
  const allowsAnyPair = (_edgeType: string, types: readonly string[]) =>
    (types.includes(PERSON) && types.includes(PLACE)) || types.includes(GROUP);
  const isAskedAbout = (
    _edgeType: string,
    focalType: string,
    focalRole: 'source' | 'target',
    types: readonly string[],
  ) => {
    if (focalType === GROUP) return types.includes(GROUP);
    if (focalRole === 'target') return false;
    return types.includes(focalType === PERSON ? PLACE : PERSON);
  };

  it('names a prompt that would be left with no focal node types', () => {
    expect(
      promptsNeedingNodeType(
        [
          { createEdge: 'knows', focalTypes: [GROUP] },
          { createEdge: 'knows', focalTypes: [GROUP, PERSON] },
        ],
        GROUP,
        [PERSON, PLACE],
        allowsAnyPair,
        isAskedAbout,
      ),
    ).toEqual({ highlight: [], connect: [], focal: [1] });
  });

  it('names a prompt with a focal node type that would have nobody to be asked about', () => {
    expect(
      promptsNeedingNodeType(
        [
          { createEdge: 'knows', focalTypes: [PERSON] },
          { createEdge: 'knows', focalTypes: [GROUP] },
          { createEdge: 'knows' },
        ],
        PLACE,
        [PERSON, GROUP],
        allowsAnyPair,
        isAskedAbout,
      ),
    ).toEqual({ highlight: [], connect: [], focal: [1, 3] });
  });

  it('judges a focal node type in the direction set on the prompt', () => {
    // As a target, a person was never asked about anybody, so removing the
    // place takes nothing from it.
    expect(
      promptsNeedingNodeType(
        [{ createEdge: 'knows', focalTypes: [PERSON], focalRole: 'target' }],
        PLACE,
        [PERSON, GROUP],
        allowsAnyPair,
        isAskedAbout,
      ),
    ).toEqual({ highlight: [], connect: [], focal: [] });
  });

  it('judges focal node types only on a One-to-Many Dyad Census stage', () => {
    expect(
      promptsNeedingNodeType(
        [{ createEdge: 'knows', focalTypes: [GROUP] }],
        GROUP,
        [PERSON, PLACE],
        allowsAnyPair,
      ),
    ).toEqual({ highlight: [], connect: [], focal: [] });
  });
});

describe('fitting Narrative presets to the node types a stage shows', () => {
  const PERSON = 'person';
  const PLACE = 'place';
  const attribute = (type: string) => ({
    id: `attribute-${type}`,
    type,
    variable: `flag-${type}`,
  });
  const preset = (highlight: Record<string, unknown>[]) => ({
    id: 'preset',
    label: { en: 'Everyone' },
    layout: 'layout',
    highlight,
  });
  const entry = (id: string, types: string[]) => ({
    id,
    label: { en: id },
    attributes: types.map(attribute),
  });

  it('removes the highlight list when its only entry names only the removed type', () => {
    expect(
      fitPresetsToNodeTypes(
        [preset([entry('place-only', [PLACE])])],
        [PLACE],
        [PERSON],
      ),
    ).toEqual([{ id: 'preset', label: { en: 'Everyone' }, layout: 'layout' }]);
  });

  it('changes nothing when no entry names the removed type', () => {
    expect(
      fitPresetsToNodeTypes(
        [preset([entry('person-only', [PERSON])])],
        [PLACE],
        [PERSON],
      ),
    ).toBeUndefined();
  });

  it('says whether an entry names a type', () => {
    const presets = [preset([entry('person-only', [PERSON])])];

    expect(presetsDescribeNodeType(presets, PERSON)).toBe(true);
    expect(presetsDescribeNodeType(presets, PLACE)).toBe(false);
  });
});
