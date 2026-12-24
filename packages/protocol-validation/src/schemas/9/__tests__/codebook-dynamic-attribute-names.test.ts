import { describe, expect, it } from 'vitest';

import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import {
  testId,
  testTypeId,
  testVariableId,
} from '../../../__tests__/testIds.ts';
import { CodebookSchema } from '../codebook/codebook.ts';
import { withDefaultNodeLabel } from '../default-node-label.ts';

const PERSON = testTypeId('person');
const KNOWS = testTypeId('knows');
const FIRST = testId('first');
const SECOND = testId('second');

const dynamicAttribute = (name: string) => ({
  name,
  type: 'number',
  value: { number: 1 },
});

const variables = (name: string, prefix: string) => ({
  [testVariableId(`${prefix}-${name}`)]: { name, type: 'text' },
});

/** A codebook whose node type, edge type and participant have `entity`. */
const codebookWith = (
  entity: Readonly<{
    variables?: Readonly<Record<string, unknown>>;
    dynamicAttributes?: Readonly<Record<string, unknown>>;
  }>,
  on: 'node' | 'edge' | 'ego',
) => ({
  node: {
    [PERSON]: withDefaultNodeLabel({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      ...(on === 'node' ? entity : {}),
    }),
  },
  edge: { [KNOWS]: { name: 'Knows', ...(on === 'edge' ? entity : {}) } },
  ego: on === 'ego' ? entity : {},
});

const pathOf = (on: 'node' | 'edge' | 'ego', id: string) =>
  on === 'node'
    ? `node.${PERSON}.dynamicAttributes.${id}.name`
    : on === 'edge'
      ? `edge.${KNOWS}.dynamicAttributes.${id}.name`
      : `ego.dynamicAttributes.${id}.name`;

const OWNERS = [
  ['node', 'this node type'],
  ['edge', 'this edge type'],
  ['ego', 'the participant'],
] as const;

describe('the names of a codebook entity type’s dynamic attributes', () => {
  it.each(OWNERS)(
    'accepts names on a %s that no attribute or other dynamic attribute has',
    (on) => {
      const codebook = codebookWith(
        {
          variables: variables('Nickname', on),
          dynamicAttributes: {
            [FIRST]: dynamicAttribute('Short name'),
            [SECOND]: dynamicAttribute('Pronoun'),
          },
        },
        on,
      );
      expect(parseIssues(CodebookSchema.safeParse(codebook))).toEqual([]);
    },
  );

  it.each(OWNERS)(
    'refuses on a %s the name of one of its attributes, in any case',
    (on, owner) => {
      const codebook = codebookWith(
        {
          variables: variables('Café', on),
          dynamicAttributes: { [FIRST]: dynamicAttribute('CAFÉ') },
        },
        on,
      );
      expect(parseIssues(CodebookSchema.safeParse(codebook))).toEqual([
        {
          path: pathOf(on, FIRST),
          code: 'custom',
          message: `"CAFÉ" is already the name of an attribute of ${owner}. Give the dynamic attribute a name that no attribute or other dynamic attribute of ${owner} has.`,
        },
      ]);
    },
  );

  it.each(OWNERS)(
    'refuses on a %s the name of another of its dynamic attributes, once',
    (on, owner) => {
      const codebook = codebookWith(
        {
          dynamicAttributes: {
            [FIRST]: dynamicAttribute('Pronoun'),
            [SECOND]: dynamicAttribute('pronoun'),
          },
        },
        on,
      );
      expect(parseIssues(CodebookSchema.safeParse(codebook))).toEqual([
        {
          path: pathOf(on, SECOND),
          code: 'custom',
          message: `"pronoun" is already the name of another dynamic attribute of ${owner}. Give the dynamic attribute a name that no attribute or other dynamic attribute of ${owner} has.`,
        },
      ]);
    },
  );

  it('holds a dynamic attribute’s name to the rules of any name in the codebook', () => {
    const codebook = codebookWith(
      { dynamicAttributes: { [FIRST]: dynamicAttribute(' Pronoun') } },
      'node',
    );
    expect(parseIssues(CodebookSchema.safeParse(codebook))).toEqual([
      {
        path: pathOf('node', FIRST),
        code: 'custom',
        message: 'A name cannot start or end with whitespace',
      },
    ]);
  });

  it('refuses the interview a name that the participant has, because both are exported to one file', () => {
    const interview = {
      dynamicAttributes: {
        [FIRST]: dynamicAttribute('nickname'),
        [SECOND]: dynamicAttribute('PRONOUN'),
        [testId('third')]: dynamicAttribute('Size'),
        [testId('fourth')]: dynamicAttribute('size'),
      },
    };
    const problem = (id: string, name: string, of: string, others: string) => ({
      path: `interview.dynamicAttributes.${id}.name`,
      code: 'custom',
      message: `"${name}" is already the name of ${of}. Give the dynamic attribute a name that no attribute or other dynamic attribute of ${others} has.`,
    });
    const own = problem(
      testId('fourth'),
      'size',
      'another dynamic attribute of the interview',
      'the interview',
    );
    const both = 'the participant or the interview';
    const codebook = codebookWith(
      {
        variables: variables('Nickname', 'ego'),
        dynamicAttributes: { [testId('own')]: dynamicAttribute('Pronoun') },
      },
      'ego',
    );
    const issues = parseIssues(
      CodebookSchema.safeParse({ ...codebook, interview }),
    );
    expect(issues).toHaveLength(3);
    expect(issues).toEqual(
      expect.arrayContaining([
        problem(FIRST, 'nickname', 'an attribute of the participant', both),
        problem(
          SECOND,
          'PRONOUN',
          'a dynamic attribute of the participant',
          both,
        ),
        own,
      ]),
    );
    // The names of a node type or an edge type are in other files, and there
    // may be no participant.
    const { ego: _ego, ...others } = codebookWith(
      { variables: variables('Nickname', 'node') },
      'node',
    );
    expect(
      parseIssues(CodebookSchema.safeParse({ ...others, interview })),
    ).toEqual([own]);
  });

  it('compares two ordinary attributes exactly, so gender and GENDER are two names', () => {
    for (const on of ['node', 'edge', 'ego'] as const) {
      const both = {
        ...variables('gender', on),
        ...variables('GENDER', on),
      };
      expect(
        parseIssues(
          CodebookSchema.safeParse(codebookWith({ variables: both }, on)),
        ),
      ).toEqual([]);
      const third = codebookWith(
        {
          variables: both,
          dynamicAttributes: { [FIRST]: dynamicAttribute('Gender') },
        },
        on,
      );
      expect(
        parseIssues(CodebookSchema.safeParse(third)).map(({ path }) => path),
      ).toEqual([pathOf(on, FIRST)]);
    }
  });

  it('refuses a layout the name of a dynamic attribute of a node type, or of one of its columns', () => {
    const LAYOUT = testVariableId('layout');
    const layoutProblems = (layout: string, name: string) =>
      parseIssues(
        CodebookSchema.safeParse({
          ...codebookWith(
            { dynamicAttributes: { [FIRST]: dynamicAttribute(name) } },
            'node',
          ),
          layouts: { [LAYOUT]: { name: layout } },
        }),
      );
    expect(layoutProblems('Map', 'Size')).toEqual([]);
    expect(layoutProblems('Map', 'map')).toEqual([
      {
        path: `layouts.${LAYOUT}.name`,
        code: 'custom',
        message:
          'Layout "Map" has the name of the dynamic attribute "map" of node type "Person"',
      },
    ]);
    expect(layoutProblems('Map', 'Map_x')).toEqual([
      {
        path: `layouts.${LAYOUT}.name`,
        code: 'custom',
        message:
          'Layout "Map" would be exported to a column called "Map_x", which the dynamic attribute "Map_x" of node type "Person" is also exported to',
      },
    ]);
  });

  it('compares names only within one entity type', () => {
    const codebook = {
      ...codebookWith(
        {
          variables: variables('Nickname', 'node'),
          dynamicAttributes: { [FIRST]: dynamicAttribute('Pronoun') },
        },
        'node',
      ),
      edge: {
        [KNOWS]: {
          name: 'Knows',
          dynamicAttributes: {
            [SECOND]: dynamicAttribute('Nickname'),
            [testId('third')]: dynamicAttribute('Pronoun'),
          },
        },
      },
    };
    expect(parseIssues(CodebookSchema.safeParse(codebook))).toEqual([]);
  });

  it('refuses a dynamic attribute of a node type called label', () => {
    for (const name of ['Label', 'label', 'LABEL']) {
      const codebook = codebookWith(
        { dynamicAttributes: { [FIRST]: dynamicAttribute(name) } },
        'node',
      );
      expect(parseIssues(CodebookSchema.safeParse(codebook))).toEqual([
        {
          path: pathOf('node', FIRST),
          code: 'custom',
          message: `The name "${name}" is used for the label of the node type. Choose another name.`,
        },
      ]);
    }
  });

  it('lets an attribute of a node type, and a dynamic attribute of an edge type or the participant, be called label', () => {
    expect(
      parseIssues(
        CodebookSchema.safeParse(
          codebookWith({ variables: variables('label', 'node') }, 'node'),
        ),
      ),
    ).toEqual([]);
    for (const on of ['edge', 'ego'] as const) {
      expect(
        parseIssues(
          CodebookSchema.safeParse(
            codebookWith(
              { dynamicAttributes: { [FIRST]: dynamicAttribute('Label') } },
              on,
            ),
          ),
        ),
      ).toEqual([]);
    }
  });
});
