import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';

import type { CodebookSection } from './codebookSections.ts';

const messages = defineMessages({
  nodeTypes: {
    id: 'protocolBuilder.codebook.sidebar.nodeTypes',
    defaultMessage: 'Node types',
    description:
      'Heading of the group of node types in the list of sections on the Codebook page. A node type is a kind of person or thing that participants name, such as Person. Read by the researcher who designs the protocol.',
  },
  edgeTypes: {
    id: 'protocolBuilder.codebook.sidebar.edgeTypes',
    defaultMessage: 'Edge types',
    description:
      'Heading of the group of edge types in the list of sections on the Codebook page. An edge type is a kind of relationship between two nodes, such as Friend. Read by the researcher who designs the protocol.',
  },
  createNodeType: {
    id: 'protocolBuilder.codebook.codebook.createNodeType',
    defaultMessage: 'Create node type',
    description:
      'Button beside the Node Types heading on the Codebook page that opens a dialog for creating a new node type. Create is a verb.',
  },
  createEdgeType: {
    id: 'protocolBuilder.codebook.codebook.createEdgeType',
    defaultMessage: 'Create edge type',
    description:
      'Button beside the Edge Types heading on the Codebook page that opens a dialog for creating a new edge type. Create is a verb.',
  },
  noNodeTypesYet: {
    id: 'protocolBuilder.codebook.codebook.noNodeTypesYet',
    defaultMessage: 'No node types yet.',
    description:
      'Message under the Node Types heading on the Codebook page when the protocol has no node types.',
  },
  noEdgeTypesYet: {
    id: 'protocolBuilder.codebook.codebook.noEdgeTypesYet',
    defaultMessage: 'No edge types yet.',
    description:
      'Message under the Edge Types heading on the Codebook page when the protocol has no edge types.',
  },
});

type SectionGroup = Readonly<{
  id: 'ego' | 'node' | 'edge' | 'interview' | 'layouts';
  heading?: MessageDescriptor;
  /** Says that the codebook has none of these. */
  empty?: MessageDescriptor;
  create?: Readonly<{ entity: 'node' | 'edge'; label: MessageDescriptor }>;
}>;

export const SECTION_GROUPS: readonly SectionGroup[] = [
  // The sections of the ego, the interview and the layouts name themselves.
  { id: 'ego' },
  {
    id: 'node',
    heading: messages.nodeTypes,
    empty: messages.noNodeTypesYet,
    create: { entity: 'node', label: messages.createNodeType },
  },
  {
    id: 'edge',
    heading: messages.edgeTypes,
    empty: messages.noEdgeTypesYet,
    create: { entity: 'edge', label: messages.createEdgeType },
  },
  { id: 'interview' },
  { id: 'layouts' },
];

export const sectionGroupOf = (section: CodebookSection): SectionGroup['id'] =>
  section.kind === 'layouts' ? 'layouts' : section.subject.entity;
