import {
  createInterviewReads,
  dynamicAttributeReading,
  type InterviewReads,
  type InterviewValues,
  type RuleSubject,
} from '@codaco/network-query/label-reading';
import {
  entityAttributesProperty,
  type NcEntity,
  type NcNetwork,
  type VariableValue,
  VariableValueSchema,
  readOwnProperty,
} from '@codaco/shared-consts';

import type { ProtocolExportInput } from '../input';
import { ENCRYPTED_VALUE } from '../utils/encryptedAttribute';

/**
 * The value of each of `definitions`, the dynamic attributes of `subject`, by
 * id, as an answer of its type is stored. One without a value is left out, as
 * an unanswered attribute is. One that shows an encrypted answer, which an
 * export has no plaintext of, is written as the answer itself is.
 */
const valuesOf = (
  definitions: Readonly<Record<string, unknown>> | undefined,
  subject: RuleSubject,
  interview: InterviewReads,
): [id: string, value: VariableValue][] =>
  Object.keys(definitions ?? {}).flatMap((id) => {
    const reading = dynamicAttributeReading(subject, id, interview);
    if (reading.missing) return [];
    return [
      [
        id,
        reading.encrypted === undefined
          ? VariableValueSchema.parse(reading.value)
          : ENCRYPTED_VALUE,
      ],
    ];
  });

const withValues = <Entity extends NcEntity>(
  entity: Entity,
  values: readonly [id: string, value: VariableValue][],
): Entity => ({
  ...entity,
  [entityAttributesProperty]: {
    ...entity[entityAttributesProperty],
    ...Object.fromEntries(values),
  },
});

/**
 * `network` with the value of every dynamic attribute of the protocol among
 * the answers of its owner, under its id, so that the formatters write it as
 * they write an answer of its type. Those of the interview are among the
 * participant's, with which they are exported.
 *
 * The values are worked out here because they are never stored with an
 * interview. `network` must be the whole network as the interview recorded
 * it, before an export numbers its nodes and divides it into files: the
 * definitions count nodes and ask about edges. `date` is what Today's date is
 * (`exportedInterviewDate`), and `interviewValues` the interview's ID and the
 * protocol's name (`exportedInterviewValues`). The network that is given is not changed. A
 * schema 8 protocol has no dynamic attributes.
 */
export const addDynamicAttributeValues = (
  network: NcNetwork,
  protocol: ProtocolExportInput,
  date: string | undefined,
  interviewValues: InterviewValues,
): NcNetwork => {
  if (protocol.schemaVersion === 8) return network;
  const { codebook } = protocol;
  const interview = createInterviewReads({
    network,
    codebook,
    today: date,
    interviewValues,
  });
  return {
    nodes: network.nodes.map((node) =>
      withValues(
        node,
        valuesOf(
          readOwnProperty(codebook.node, node.type)?.dynamicAttributes,
          { entity: 'node', of: node },
          interview,
        ),
      ),
    ),
    edges: network.edges.map((edge) =>
      withValues(
        edge,
        valuesOf(
          readOwnProperty(codebook.edge, edge.type)?.dynamicAttributes,
          { entity: 'edge', of: edge },
          interview,
        ),
      ),
    ),
    ego: withValues(network.ego, [
      ...valuesOf(
        codebook.ego?.dynamicAttributes,
        { entity: 'ego' },
        interview,
      ),
      ...valuesOf(
        codebook.interview?.dynamicAttributes,
        { entity: 'interview' },
        interview,
      ),
    ]),
  };
};
