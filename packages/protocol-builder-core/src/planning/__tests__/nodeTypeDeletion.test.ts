import { describe, expect, it } from 'vitest';

import { withoutSuppliedWording } from '@codaco/interview/supplied-wording';
import {
  type CurrentProtocol,
  dynamicValueNameFor,
  optionCaseKey,
  validateProtocol,
} from '@codaco/protocol-validation';

import { developmentProtocol } from '../../__tests__/developmentProtocol.ts';
import type { SectionDoc } from '../../sections/apply.ts';
import { protocolSections } from '../../sections/protocolSections.ts';
import { sectionId } from '../../sections/taxonomy.ts';
import { testId, testTypeId } from '../../testing/testId.ts';
import { assembledCurrentProtocol } from '../assembledCurrentProtocol.ts';
import { planDeleteEntityType } from '../codebookPlans.ts';
import { documentsAfter } from '../documentsAfter.ts';

const development = withoutSuppliedWording(developmentProtocol());
const ORG = testTypeId('org');
const ORG_SECTION = sectionId({ kind: 'codebookNode', typeId: ORG });
const PERSON =
  Object.entries(development.codebook.node ?? {}).find(
    ([, { name }]) => name === 'person',
  )?.[0] ?? '';

type Stage = CurrentProtocol['stages'][number];
type StageType = Stage['type'];

const stageOf = <Type extends StageType>(type: Type) => {
  const stage = development.stages.find(
    (each): each is Extract<Stage, { type: Type }> => each.type === type,
  );
  if (stage === undefined) throw new Error(`No ${type} stage`);
  return stage;
};

const nodeTypeName = (role: 'edgeFrom' | 'edgeTo' | 'dyadSource') =>
  dynamicValueNameFor({
    kind: 'contextualAttribute',
    attribute: 'nodeType',
    role,
  });

const validity = async (documents: Readonly<Record<string, SectionDoc>>) => {
  const result = await validateProtocol(assembledCurrentProtocol(documents));
  return result.success ? 'valid' : result.error;
};

/**
 * The stage after the node type Org is deleted from the development protocol
 * with `stage` in it. The protocol must be valid before and after.
 */
const stageAfterDeletion = async (stage: Stage) => {
  const section = sectionId({ kind: 'stage', stageId: stage.id });
  const documents: Record<string, SectionDoc> = {
    ...Object.fromEntries(protocolSections(development)),
    [ORG_SECTION]: {
      name: 'Org',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      label: { en: 'Organization' },
    },
    [section]: stage,
  };
  expect(await validity(documents)).toBe('valid');
  const plan = planDeleteEntityType(
    { documents, access: { callerHolds: () => true, blockedBy: () => [] } },
    'node',
    ORG,
  );
  if (plan.status !== 'ok') throw new Error(JSON.stringify(plan));
  const ids = plan.writes.map(([id]) => id);
  expect(ids).toEqual([...new Set(ids)]);
  const after = documentsAfter(documents, plan.writes);
  expect(await validity(after)).toBe('valid');
  return after[section];
};

describe('deleting a node type', () => {
  it('keeps a census prompt, and removes the wording for the type from every translation', async () => {
    const stage = stageOf('DyadCensus');
    const [prompt] = stage.prompts;
    if (prompt === undefined) throw new Error('No prompt');
    const wording = (cases: string) =>
      `{${nodeTypeName('dyadSource')}, select, ${cases}other {Is this person}} a friend?`;
    const org = `${optionCaseKey(ORG)} {Is this organization} `;
    const person = `${optionCaseKey(PERSON)} {Is this human} `;
    expect(
      await stageAfterDeletion({
        ...stage,
        prompts: [
          {
            ...prompt,
            nodeTypes: [PERSON, ORG],
            text: { en: wording(org), es: wording(org + person) },
          },
        ],
      }),
    ).toEqual({
      ...stage,
      prompts: [
        {
          ...prompt,
          nodeTypes: [PERSON],
          text: { en: wording(''), es: wording(person) },
        },
      ],
    });
  });

  it('keeps the field of an edge form whose question has wording for the type', async () => {
    const stage = stageOf('AlterEdgeForm');
    const [field, ...others] = stage.form.fields;
    if (field === undefined || others.length === 0) throw new Error('No field');
    const question = (cases: string) => ({
      en: `{${nodeTypeName('edgeFrom')}, select, ${cases}other {How close are they}}?`,
    });
    const withQuestion = (cases: string) => ({
      ...stage,
      form: {
        ...stage.form,
        fields: [{ ...field, prompt: question(cases) }, ...others],
      },
    });
    expect(
      await stageAfterDeletion(
        withQuestion(`${optionCaseKey(ORG)} {How large is it} `),
      ),
    ).toEqual(withQuestion(''));
  });

  it('removes a rule that compares the node type only with the type', async () => {
    const stage = stageOf('AlterEdgeForm');
    const CONDITION = testId('condition');
    const rule = (
      label: string,
      role: 'edgeFrom' | 'edgeTo',
      operator: 'INCLUDES' | 'EXCLUDES' | 'EXACTLY',
      value: string | string[],
    ) => ({
      id: testId(label),
      type: 'contextual' as const,
      options: { attribute: nodeTypeName(role), operator, value },
    });
    const kept = rule('kept', 'edgeTo', 'EXACTLY', PERSON);
    const listed = rule('listed', 'edgeTo', 'INCLUDES', [PERSON]);
    const shown = {
      ...stage,
      form: {
        ...stage.form,
        content: {
          en: `{condition_${CONDITION.replaceAll('-', '_')}, select, true {Hello} other {}}\n\n${stage.form.content.en}`,
        },
      },
    };
    expect(
      await stageAfterDeletion({
        ...shown,
        conditions: {
          [CONDITION]: {
            join: 'OR',
            rules: [
              rule('included', 'edgeFrom', 'INCLUDES', [ORG]),
              kept,
              rule('excluded', 'edgeFrom', 'EXCLUDES', [ORG]),
              rule('listed', 'edgeTo', 'INCLUDES', [ORG, PERSON]),
            ],
          },
        },
      }),
    ).toMatchObject({
      conditions: { [CONDITION]: { rules: [kept, listed] } },
    });
  });

  const byNodeType = (order: string[], label = 'by node type') => ({
    id: testId(label),
    contextual: 'nodeType' as const,
    order,
  });
  const byNodeNumber = {
    id: testId('by node number'),
    contextual: 'nodeNumber' as const,
    direction: 'asc' as const,
  };

  // The second order does not name the deleted type, so only the types of the
  // stage say that the rule must go.
  it.each([
    ['the type', [ORG, PERSON]],
    ['only the other type', [PERSON]],
  ])(
    'removes a sort rule by node type that lists %s from a Sociogram left with one type',
    async (_case, order) => {
      const stage = stageOf('Sociogram');
      const [prompt] = stage.prompts;
      if (prompt === undefined) throw new Error('No prompt');
      const { sortOrder: _sortOrder, ...unsorted } = prompt;
      expect(
        await stageAfterDeletion({
          ...stage,
          subject: { entity: 'node', types: [PERSON, ORG] },
          prompts: [
            { ...unsorted, sortOrder: [byNodeType(order), byNodeNumber] },
            {
              ...unsorted,
              id: testId('second prompt'),
              sortOrder: [byNodeType(order, 'second rule')],
            },
          ],
        }),
      ).toEqual({
        ...stage,
        subject: { entity: 'node', types: [PERSON] },
        prompts: [
          { ...unsorted, sortOrder: [byNodeNumber] },
          { ...unsorted, id: testId('second prompt') },
        ],
      });
    },
  );

  it('removes a sort rule by node type from only the order of a One-to-Many Dyad Census prompt that is left with one type', async () => {
    const stage = stageOf('OneToManyDyadCensus');
    const [prompt] = stage.prompts;
    if (prompt === undefined) throw new Error('No prompt');
    const other = Object.keys(development.codebook.node ?? {}).find(
      (typeId) => typeId !== PERSON,
    );
    if (other === undefined) throw new Error('No other type');
    const { bucketSortOrder: _bucketSortOrder, ...unsorted } = prompt;
    expect(
      await stageAfterDeletion({
        ...stage,
        prompts: [
          {
            ...prompt,
            focalTypes: [PERSON, ORG],
            listedTypes: [PERSON, ORG, other],
            bucketSortOrder: [byNodeType([ORG, PERSON])],
            binSortOrder: [byNodeType([other, ORG, PERSON], 'bin')],
          },
        ],
      }),
    ).toEqual({
      ...stage,
      prompts: [
        {
          ...unsorted,
          focalTypes: [PERSON],
          listedTypes: [PERSON, other],
          binSortOrder: [byNodeType([other, PERSON], 'bin')],
        },
      ],
    });
  });
});
