import { describe, expect, it } from 'vitest';

import type { Codebook, NodeDefinition } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  egoProperty,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  ncUUIDProperty,
  nodeExportIDProperty,
  protocolName,
} from '@codaco/shared-consts';

import { testTypeId, testVariableId } from '../../../__tests__/testIds';
import type { SessionWithResequencedIDs } from '../../../input';
import { attributeListRows } from '../attributeList';
import { mockCodebook, mockExportOptions } from './mockObjects';

const makeNetwork = (
  nodes: SessionWithResequencedIDs['nodes'],
): SessionWithResequencedIDs =>
  ({
    nodes,
    edges: [],
    sessionVariables: { [protocolName]: 'Protocol' },
  }) as unknown as SessionWithResequencedIDs;

describe('attributeListRows', () => {
  it('yields header followed by one row per node', () => {
    const network = makeNetwork([
      {
        [nodeExportIDProperty]: 1,
        [egoProperty]: 'ego-1',
        [entityPrimaryKeyProperty]: 'uid-1',
        type: testTypeId('mock-node-type'),
        [entityAttributesProperty]: { [testVariableId('mock-uuid-1')]: 'Jane' },
      } as SessionWithResequencedIDs['nodes'][number],
    ]);

    const rows = Array.from(
      attributeListRows(
        network,
        mockCodebook,
        mockExportOptions,
        () => undefined,
      ),
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain(nodeExportIDProperty);
    expect(rows[0]).toContain(egoProperty);
    expect(rows[0]).toContain(ncUUIDProperty);
    expect(rows[0]).toContain('firstName');
    expect(rows[1]).toContain('Jane');
  });

  it('neutralizes a formula-injection attribute value in the emitted CSV', () => {
    const network = makeNetwork([
      {
        [nodeExportIDProperty]: 1,
        [egoProperty]: 'ego-1',
        [entityPrimaryKeyProperty]: 'uid-1',
        type: testTypeId('mock-node-type'),
        [entityAttributesProperty]: {
          [testVariableId('mock-uuid-1')]:
            '=HYPERLINK("https://evil.example","click")',
        },
      } as SessionWithResequencedIDs['nodes'][number],
    ]);

    const rows = Array.from(
      attributeListRows(
        network,
        mockCodebook,
        mockExportOptions,
        () => undefined,
      ),
    );

    // The cell is both prefixed (formula neutralized) and quoted (contains a comma).
    expect(rows[1]).toContain(
      '"\'=HYPERLINK(""https://evil.example"",""click"")"',
    );
    expect(rows[1]).not.toContain(',=HYPERLINK');
  });

  it('guards a header that could run as a formula, as it does the answers', () => {
    const codebook = {
      node: {
        [testTypeId('mock-node-type')]: withDefaultNodeLabel<
          Omit<NodeDefinition, 'label'>
        >({
          name: 'person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {
            [testVariableId('v-total')]: { name: '=total', type: 'text' },
            [testVariableId('v-score')]: {
              name: '-score, adjusted',
              type: 'text',
            },
          },
        }),
      },
    } satisfies Codebook;
    const network = makeNetwork([
      {
        [nodeExportIDProperty]: 1,
        [egoProperty]: 'ego-1',
        [entityPrimaryKeyProperty]: 'uid-1',
        type: testTypeId('mock-node-type'),
        [entityAttributesProperty]: {
          [testVariableId('v-total')]: '=1+1',
          [testVariableId('v-score')]: '-2',
        },
      } as SessionWithResequencedIDs['nodes'][number],
    ]);

    const [header, row] = Array.from(
      attributeListRows(network, codebook, mockExportOptions, () => undefined),
    );

    expect(header).toBe(
      `${nodeExportIDProperty},${egoProperty},${ncUUIDProperty},'=total,"'-score, adjusted"\r\n`,
    );
    expect(row).toBe("1,ego-1,uid-1,'=1+1,'-2\r\n");
  });

  it('yields only the header for an empty network', () => {
    const network = makeNetwork([]);
    const rows = Array.from(
      attributeListRows(
        network,
        mockCodebook,
        mockExportOptions,
        () => undefined,
      ),
    );
    expect(rows).toHaveLength(1);
  });

  it('includes declared columns that are unanswered by every node', () => {
    const network = makeNetwork([
      {
        [nodeExportIDProperty]: 1,
        [egoProperty]: 'ego-1',
        [entityPrimaryKeyProperty]: 'uid-1',
        type: testTypeId('mock-node-type'),
        [entityAttributesProperty]: {},
      } as SessionWithResequencedIDs['nodes'][number],
    ]);

    const rows = Array.from(
      attributeListRows(
        network,
        mockCodebook,
        mockExportOptions,
        () => undefined,
      ),
    );

    expect(rows[0]).toContain('unusedBool');
  });

  it('includes present external attributes', () => {
    const network = makeNetwork([
      {
        [nodeExportIDProperty]: 1,
        [egoProperty]: 'ego-1',
        [entityPrimaryKeyProperty]: 'uid-1',
        type: testTypeId('mock-node-type'),
        [entityAttributesProperty]: { externalAttribute: 'external value' },
      } as SessionWithResequencedIDs['nodes'][number],
    ]);

    const rows = Array.from(
      attributeListRows(
        network,
        mockCodebook,
        mockExportOptions,
        () => undefined,
      ),
    );

    expect(rows[0]).toContain('externalAttribute');
    expect(rows[1]).toContain('external value');
  });

  it.each([
    { label: 'metadata without a salt', metadata: { iv: [15, 243, 77, 120] } },
    {
      label: 'schema 8 metadata with a salt',
      metadata: { iv: [15, 243, 77, 120], salt: [44, 130, 213, 61] },
    },
  ])(
    'writes the marker in place of an encrypted value, with $label',
    ({ metadata }) => {
      const codebook = {
        node: {
          [testTypeId('mock-node-type')]: withDefaultNodeLabel<
            Omit<NodeDefinition, 'label'>
          >({
            name: 'person',
            color: 'node-color-seq-1',
            shape: { default: 'circle' },
            variables: {
              [testVariableId('v-name')]: {
                name: 'name',
                type: 'text',
                encrypted: true,
              },
              [testVariableId('v-city')]: { name: 'city', type: 'text' },
            },
          }),
        },
      } satisfies Codebook;
      const ciphertext = [201, 17, 93, 4, 250, 66, 128, 7, 33, 180, 2, 99];
      const network = makeNetwork([
        {
          [nodeExportIDProperty]: 1,
          [egoProperty]: 'ego-1',
          [entityPrimaryKeyProperty]: 'uid-1',
          type: testTypeId('mock-node-type'),
          [entityAttributesProperty]: {
            [testVariableId('v-name')]: ciphertext,
            [testVariableId('v-city')]: 'Lisbon',
          },
          [entitySecureAttributesMeta]: {
            [testVariableId('v-name')]: metadata,
          },
        },
      ]);

      const [header, row] = Array.from(
        attributeListRows(
          network,
          codebook,
          mockExportOptions,
          () => undefined,
        ),
      );

      expect(header).toBe(
        `${nodeExportIDProperty},${egoProperty},${ncUUIDProperty},name,city\r\n`,
      );
      expect(row).toBe('1,ego-1,uid-1,ENCRYPTED,Lisbon\r\n');
    },
  );
});
