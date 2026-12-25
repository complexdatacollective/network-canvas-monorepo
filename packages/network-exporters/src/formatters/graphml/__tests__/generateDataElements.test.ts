import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type Codebook,
  DEFAULT_NODE_LABEL_WORDING,
  dynamicValueNameFor,
  type NodeDefinition,
} from '@codaco/protocol-validation';
import {
  nodeTypeFixture,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation/testing';
import {
  egoProperty,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  nodeExportIDProperty,
} from '@codaco/shared-consts';

import {
  testObjectId,
  testTypeId,
  testVariableId,
} from '../../../__tests__/testIds';
import type { NodeWithResequencedID } from '../../../input';
import type { ExportOptions } from '../../../options';
import getDataElementGenerator from '../generateDataElements';
import getKeyElementGenerator from '../generateKeyElements';
import { type LabelledProtocol, nodeLabeller } from '../nodeLabel';

const exportOptions: ExportOptions = {
  exportGraphML: true,
  exportCSV: false,
  globalOptions: {
    useScreenLayoutCoordinates: false,
    screenLayoutHeight: 1080,
    screenLayoutWidth: 1920,
  },
};

const PERSON = testTypeId('person');
const NAME = testVariableId('name-uuid');
const NICKNAME = testVariableId('nickname-uuid');

const personVariables = (encrypted = false): NodeDefinition['variables'] => ({
  [NAME]: { name: 'name', type: 'text', encrypted },
  [NICKNAME]: { name: 'nickname', type: 'text' },
});

const codebookWith = (type: Record<string, unknown>): Codebook =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a test codebook whose node type may lack parts a schema 9 codebook requires (a schema 8 type has no Label)
  ({ node: { [PERSON]: type } }) as unknown as Codebook;

const personCodebook = (
  partial: Partial<Omit<NodeDefinition, 'label'>> = {},
  label?: NodeDefinition['label'],
): Codebook =>
  codebookWith({
    ...nodeTypeFixture({ variables: personVariables(), ...partial }),
    ...(label !== undefined && { label }),
  });

const node = (
  id: string,
  attributes: NodeWithResequencedID[typeof entityAttributesProperty],
  extra: Partial<NodeWithResequencedID> = {},
): NodeWithResequencedID => ({
  [entityPrimaryKeyProperty]: id,
  [egoProperty]: 'ego-1',
  [nodeExportIDProperty]: Number(id),
  type: PERSON,
  [entityAttributesProperty]: attributes,
  ...extra,
});

/** The GraphML label of each of `nodes`, null where a node has none. */
const labelsOf = async (
  nodes: NodeWithResequencedID[],
  protocol: LabelledProtocol,
) => {
  const { keyIds } = await getKeyElementGenerator(
    protocol.codebook,
    exportOptions,
  )({ ego: [], node: nodes, edge: [] });
  const fragment = getDataElementGenerator(
    protocol.codebook,
    exportOptions,
    keyIds,
    nodeLabeller(protocol, {
      nodes,
      edges: [],
      ego: {
        [entityPrimaryKeyProperty]: 'ego-1',
        [entityAttributesProperty]: {},
      },
      date: undefined,
    }),
  )(nodes);
  return Array.from(fragment.children).map((nodeElement) => {
    const labels = Array.from(nodeElement.getElementsByTagName('data')).filter(
      (element) => element.getAttribute('key') === 'label',
    );
    expect(labels.length).toBeLessThanOrEqual(1);
    return labels[0]?.textContent ?? null;
  });
};

describe('GraphML node labels', () => {
  it("writes the starting Label: a name, else 'Node' and the node's number among the nodes of its type", async () => {
    expect(
      await labelsOf(
        [node('1', { [NAME]: 'Alice' }), node('2', {}), node('3', {})],
        { codebook: personCodebook() },
      ),
    ).toEqual(['Alice', 'Node 2', 'Node 3']);
  });

  it('finds the name through an attribute whose name contains "name", and ignores other text attributes', async () => {
    const codebook = personCodebook({
      variables: {
        [NICKNAME]: { name: 'nickname', type: 'text' },
        [NAME]: { name: 'alter_name', type: 'text' },
      },
    });
    expect(
      await labelsOf(
        [
          node('1', { [NAME]: 'Bea' }),
          node('2', { [NICKNAME]: 'Bee' }),
          node('3', {}),
        ],
        { codebook },
      ),
    ).toEqual(['Bea', 'Bee', 'Node 3']);
    expect(
      await labelsOf([node('1', { [NICKNAME]: 'Bee' })], {
        codebook: personCodebook({
          variables: { [NICKNAME]: { name: 'alias', type: 'text' } },
        }),
      }),
    ).toEqual(['Node 1']);
  });

  it("writes a node's label when it has no name: the answer to an attribute whose name contains \"label\", else 'Node' and its number", async () => {
    const LABEL = testVariableId('label-uuid');
    const PARTNER_LABEL = testVariableId('partner-label-uuid');
    const codebook = personCodebook({
      variables: {
        [NAME]: { name: 'name', type: 'text' },
        [NICKNAME]: { name: 'alias', type: 'text' },
        [PARTNER_LABEL]: { name: 'partner_label', type: 'text' },
        [LABEL]: { name: 'label', type: 'text' },
      },
    });
    expect(
      await labelsOf(
        [
          node('1', { [LABEL]: 'Cousin', [PARTNER_LABEL]: 'Partner' }),
          node('2', { [PARTNER_LABEL]: 'Partner' }),
          node('3', { [NICKNAME]: 'Bee' }),
          node('4', { [NAME]: 'Ada', [LABEL]: 'Cousin' }),
        ],
        { codebook },
      ),
    ).toEqual(['Cousin', 'Partner', 'Node 3', 'Ada']);
  });

  it("writes the Label in the protocol's default language", async () => {
    const codebook = personCodebook(
      {},
      {
        en: `Person {${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: NICKNAME })}}`,
        fr: `Personne {${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: NICKNAME })}}`,
      },
    );
    expect(
      await labelsOf([node('1', { [NICKNAME]: 'Bee' })], {
        codebook,
        localization: { defaultLocale: 'fr', locales: ['en', 'fr'] },
      }),
    ).toEqual(['Personne Bee']);
    expect(
      await labelsOf([node('1', {}), node('2', {})], {
        codebook: codebookWith(
          withDefaultNodeLabel(
            nodeTypeFixture({ variables: personVariables() }),
            {
              en: DEFAULT_NODE_LABEL_WORDING.en,
              fr: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Nœud {number}}}}}',
            },
          ),
        ),
        localization: { defaultLocale: 'fr', locales: ['en', 'fr'] },
      }),
    ).toEqual(['Nœud 1', 'Nœud 2']);
  });

  it("writes the node type's own wording of the starting Label, without its bold and italics", async () => {
    expect(
      await labelsOf([node('1', { [NAME]: 'Alice' }), node('2', {})], {
        codebook: codebookWith(
          withDefaultNodeLabel(
            nodeTypeFixture({ variables: personVariables() }),
            {
              en: '{hasName, select, true {*{name}*} other {{hasLabel, select, true {{label}} other {Person **{number}**}}}}',
            },
          ),
        ),
      }),
    ).toEqual(['Alice', 'Person 2']);
  });

  // As the interview shows a number: in full where the stored value's own
  // text is, and in scientific notation where that text switches to an
  // exponent.
  it('writes a number the Label shows as the interview shows it', async () => {
    const AGE = testVariableId('age-uuid');
    const codebook = personCodebook(
      { variables: { [AGE]: { name: 'age', type: 'number' } } },
      {
        en: `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: AGE })}}`,
      },
    );
    expect(
      await labelsOf(
        [
          node('1', { [AGE]: 1234.5 }),
          node('2', { [AGE]: 1e-7 }),
          node('3', { [AGE]: 2.5e21 }),
        ],
        { codebook },
      ),
    ).toEqual(['1,234.5', '1E-7', '2.5E21']);
  });

  it("writes a researcher's Label, choosing its words by its conditional text", async () => {
    const HAS_NICKNAME = testObjectId('has-nickname-condition');
    const nickname = `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: NICKNAME })}}`;
    const hasNickname = dynamicValueNameFor({
      kind: 'condition',
      conditionId: HAS_NICKNAME,
    });
    const codebook = personCodebook(
      {
        conditions: {
          [HAS_NICKNAME]: {
            about: 'node',
            rules: [
              {
                type: 'node',
                id: testObjectId('has-nickname-rule'),
                options: {
                  type: PERSON,
                  attribute: asEntityAttributeReference(NICKNAME),
                  operator: 'EXISTS',
                },
              },
            ],
          },
        },
      },
      {
        en: `{${hasNickname}, select, true {**${nickname}** 🌟} other {Someone}}`,
      },
    );
    expect(
      await labelsOf([node('1', { [NICKNAME]: 'Bee' }), node('2', {})], {
        codebook,
      }),
    ).toEqual(['Bee 🌟', 'Someone']);
  });

  it('writes no label for a node whose Label comes out blank', async () => {
    const codebook = personCodebook(
      {},
      {
        en: `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: NICKNAME })}}`,
      },
    );
    expect(
      await labelsOf([node('1', { [NAME]: 'Alice' }), node('2', {})], {
        codebook,
      }),
    ).toEqual([null, null]);
  });

  describe('of a schema 8 node type, which has no Label, as before schema 9', () => {
    const schema8Type = (variables: NodeDefinition['variables']) =>
      codebookWith({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables,
      });
    const AGE = testVariableId('age-uuid');
    const FRIEND = testVariableId('friend-uuid');

    it('by the attribute named "name", else the node type\'s name', async () => {
      expect(
        await labelsOf([node('1', { [NAME]: 'Alice' }), node('2', {})], {
          codebook: schema8Type(personVariables()),
        }),
      ).toEqual(['Alice', 'Person']);
    });

    it('by a column of a data file that the codebook does not declare, stored under its heading "name"', async () => {
      const codebook = schema8Type({
        [AGE]: { name: 'age', type: 'number' },
        [FRIEND]: { name: 'close friend', type: 'boolean' },
      });
      expect(
        await labelsOf(
          [node('1', { name: 'Alice', [AGE]: 40, [FRIEND]: true })],
          { codebook },
        ),
      ).toEqual(['Alice']);
    });

    it('by a number, a date or a location named "name", as it is stored', async () => {
      expect(
        await labelsOf([node('1', { [AGE]: 7 })], {
          codebook: schema8Type({ [AGE]: { name: 'Name', type: 'number' } }),
        }),
      ).toEqual(['7']);
    });

    it('by the first text attribute with an answer when no attribute is a name', async () => {
      const codebook = schema8Type({
        [AGE]: { name: 'age', type: 'number' },
        [NICKNAME]: { name: 'nickname', type: 'text' },
      });
      expect(
        await labelsOf([node('1', { [AGE]: 40, [NICKNAME]: 'Bee' })], {
          codebook,
        }),
      ).toEqual(['Bee']);
    });

    it('as "Encrypted" when the attribute that labels it is encrypted', async () => {
      expect(
        await labelsOf([node('1', { [NAME]: [12, 34, 56] })], {
          codebook: schema8Type(personVariables(true)),
        }),
      ).toEqual(['Encrypted']);
    });

    it("by the node's ID when the codebook does not declare its type", async () => {
      expect(
        await labelsOf([node('1', { [AGE]: 40 })], {
          codebook: { node: {} },
        }),
      ).toEqual(['1']);
    });
  });

  it('labels a node "Encrypted" when the Label shows an encrypted name through Find attribute', async () => {
    const encrypted = node('1', { [NAME]: [12, 34, 56] });
    expect(
      await labelsOf([encrypted], {
        codebook: personCodebook({ variables: personVariables(true) }),
      }),
    ).toEqual(['Encrypted']);
  });

  it('labels a node only "Encrypted" when its Label shows an encrypted answer beside others', async () => {
    const attribute = (variableId: string) =>
      `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId })}}`;
    const codebook = personCodebook(
      { variables: personVariables(true) },
      { en: `${attribute(NAME)} ${attribute(NICKNAME)}` },
    );
    expect(
      await labelsOf(
        [
          node('1', { [NAME]: [12, 34, 56], [NICKNAME]: 'Bee' }),
          node('2', { [NAME]: 'Alice', [NICKNAME]: 'Bee' }),
        ],
        { codebook },
      ),
    ).toEqual(['Encrypted', 'Alice Bee']);
  });

  it('labels a node "Encrypted" when its name was saved as ciphertext, though the codebook no longer asks for encryption', async () => {
    const encrypted = node(
      '1',
      { [NAME]: [12, 34, 56] },
      { [entitySecureAttributesMeta]: { [NAME]: { iv: [1], salt: [2] } } },
    );
    expect(
      await labelsOf([encrypted], {
        codebook: personCodebook(),
      }),
    ).toEqual(['Encrypted']);
  });

  it('labels a node with its name when the name was saved as plaintext, though the codebook now asks for encryption', async () => {
    expect(
      await labelsOf([node('1', { [NAME]: 'Alice' })], {
        codebook: personCodebook({ variables: personVariables(true) }),
      }),
    ).toEqual(['Alice']);
  });

  it('labels a node with its name when the name is plaintext, though metadata from an encrypted name it replaced was left with it', async () => {
    const plaintext = node(
      '1',
      { [NAME]: 'Alice' },
      { [entitySecureAttributesMeta]: { [NAME]: { iv: [1], salt: [2] } } },
    );
    expect(
      await labelsOf([plaintext], {
        codebook: personCodebook({ variables: personVariables(true) }),
      }),
    ).toEqual(['Alice']);
  });
});
