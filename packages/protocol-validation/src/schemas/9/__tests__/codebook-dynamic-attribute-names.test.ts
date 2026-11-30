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
  logic: 'same',
  wording: { en: 'Someone' },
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

  it('refuses a dynamic attribute of a node type called Label, which every node type already has', () => {
    for (const name of ['Label', 'label', 'LABEL']) {
      const codebook = codebookWith(
        { dynamicAttributes: { [FIRST]: dynamicAttribute(name) } },
        'node',
      );
      expect(parseIssues(CodebookSchema.safeParse(codebook))).toEqual([
        {
          path: pathOf('node', FIRST),
          code: 'custom',
          message: `A dynamic attribute cannot be called "${name}": every node type already has a dynamic attribute called Label.`,
        },
      ]);
    }
  });

  it('lets an attribute of a node type, and a dynamic attribute of an edge type or the participant, be called Label', () => {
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

describe('a node’s number in a codebook entity type’s dynamic attributes', () => {
  const nodeNumber = { interfaceText: 'nodeNumberLabel' };
  const showingNodeNumber = {
    [FIRST]: {
      name: 'Tie',
      logic: 'conditions',
      cases: [{ condition: SECOND, when: 'met', wording: { en: 'Close' } }],
      otherwise: nodeNumber,
    },
  };

  it('is shown by a node type’s dynamic attribute', () => {
    expect(
      parseIssues(
        CodebookSchema.safeParse(
          codebookWith({ dynamicAttributes: showingNodeNumber }, 'node'),
        ),
      ),
    ).toEqual([]);
  });

  it.each([
    ['edge', `edge.${KNOWS}`, 'an edge'],
    ['ego', 'ego', 'the participant'],
  ] as const)('is refused on an %s, which has none', (on, path, which) => {
    expect(
      parseIssues(
        CodebookSchema.safeParse(
          codebookWith({ dynamicAttributes: showingNodeNumber }, on),
        ),
      ),
    ).toEqual([
      {
        path: `${path}.dynamicAttributes.${FIRST}.otherwise`,
        code: 'custom',
        message: `Only a node type’s Label and dynamic attributes can show a node’s number, and ${which} has none. Give this version other wording.`,
      },
    ]);
  });
});
