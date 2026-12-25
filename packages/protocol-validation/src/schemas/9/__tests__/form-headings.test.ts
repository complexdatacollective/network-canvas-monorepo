import { describe, expect, it } from 'vitest';

import { testId, withTestIds } from '../../../__tests__/testIds.ts';
import {
  findContentDocumentTextProblem,
  headingAboveTopProblem,
} from '../../../localization/contentDocumentProblems.ts';
import { fieldBlockMarkdown } from '../../../localization/fieldBlock.ts';
import { localizedTextShapeAt } from '../../../utils/collectLocalizedStrings.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';
import { ProtocolSchemaV9 } from '../schema.ts';
import { alterEdgeFormStage } from '../stages/alter-edge-form.ts';
import { alterFormStage } from '../stages/alter-form.ts';
import { egoFormStage } from '../stages/ego-form.ts';
import { familyPedigreeStage } from '../stages/family-pedigree.ts';
import { nameGeneratorStage } from '../stages/name-generator.ts';
import { completeProtocol } from './complete-localized-protocol.ts';

type Fields = Record<string, unknown>;

const FORM_CONTENT = ['form', 'content'];

/**
 * The problems of the complete protocol, with `before` written above the
 * fields of the form of the stage `stageId`.
 */
const problemsWith = (stageId: string, before: string) => {
  const protocol = withTestIds(completeProtocol());
  const stages = protocol.stages as Fields[];
  const index = stages.findIndex((stage) => stage.id === testId(stageId));
  const stage = stages[index] as Fields & {
    form: Fields & { content: Record<string, string> };
  };
  stages[index] = {
    ...stage,
    form: {
      ...stage.form,
      content: { en: `${before}\n\n${stage.form.content.en}` },
    },
  };
  const result = ProtocolSchemaV9.safeParse(protocol);
  return {
    path: `stages.${index}.form.content.en`,
    problems: result.success
      ? []
      : result.error.issues.map(({ path, message }) => ({
          path: path.join('.'),
          message,
        })),
  };
};

const BELOW_TITLE = headingAboveTopProblem(3);

describe('headings in a form shown under a title', () => {
  it('are limited to Heading 3 and Heading 4 by the Family Pedigree and the Name Generator', () => {
    expect(
      localizedTextShapeAt(familyPedigreeStage, FORM_CONTENT).topHeadingLevel,
    ).toBe(3);
    expect(
      localizedTextShapeAt(nameGeneratorStage, FORM_CONTENT).topHeadingLevel,
    ).toBe(3);
  });

  it('are not limited in a form shown as a page', () => {
    for (const stage of [egoFormStage, alterFormStage, alterEdgeFormStage]) {
      expect(
        localizedTextShapeAt(stage, FORM_CONTENT).topHeadingLevel,
      ).toBeUndefined();
    }
  });

  it.each(['familyPedigree', 'nameGenerator'])(
    'refuses a Heading 1 or a Heading 2 in the form of %s',
    (stageId) => {
      for (const heading of ['# Health', '## Health', 'Health\n===']) {
        const { path, problems } = problemsWith(stageId, heading);
        expect(problems).toContainEqual({ path, message: BELOW_TITLE });
      }
    },
  );

  it.each(['familyPedigree', 'nameGenerator'])(
    'accepts a Heading 3 and a Heading 4 in the form of %s',
    (stageId) => {
      expect(
        problemsWith(stageId, '### Health\n\nSome words.\n\n#### Diet')
          .problems,
      ).toEqual([]);
    },
  );

  it('accepts every heading in an Ego Form', () => {
    expect(
      problemsWith('egoForm', '# About you\n\n## Health').problems,
    ).toEqual([]);
  });
});

describe('a heading above the limit', () => {
  const SHAPE = {
    format: 'markdown',
    lines: 'multiple',
    fieldBlocks: true,
    topHeadingLevel: 3,
  } as const;
  const FIELD = fieldBlockMarkdown(testId('field'));
  const condition = dynamicValueNameFor({
    kind: 'condition',
    conditionId: testId('condition'),
  });
  const problemOf = (message: string) =>
    findContentDocumentTextProblem(message, SHAPE);

  it('is found in a version of a conditional section', () => {
    expect(
      problemOf(
        `${FIELD}\n\n{${condition}, select, true {## Health\n\n${FIELD}} other {}}`,
      ),
    ).toBe(BELOW_TITLE);
    expect(
      problemOf(
        `${FIELD}\n\n{${condition}, select, true {### Health\n\n${FIELD}} other {}}`,
      ),
    ).toBeUndefined();
  });

  it('is found in a version of conditional text that starts a line', () => {
    expect(
      problemOf(
        `Some words.\n{${condition}, select, true {# Health} other {Diet}}\n\n${FIELD}`,
      ),
    ).toBe(BELOW_TITLE);
  });

  it('is not found in a version of conditional text inside a sentence', () => {
    expect(
      problemOf(
        `Count the {${condition}, select, true {# of people} other {people}} here.\n\n${FIELD}`,
      ),
    ).toBeUndefined();
  });

  it('is not found where the headings are not limited', () => {
    expect(
      findContentDocumentTextProblem(`# Health\n\n${FIELD}`, {
        ...SHAPE,
        topHeadingLevel: undefined,
      }),
    ).toBeUndefined();
  });
});
