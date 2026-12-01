import type {
  Codebook,
  FinishOutcome,
  InterfaceText,
  LocalizationDeclaration,
  SuppliedWordingCatalogues,
} from '@codaco/protocol-validation';
import type {
  NcEdge,
  NcNetwork,
  NcNode,
  caseProperty,
  codebookHashProperty,
  edgeExportIDProperty,
  egoProperty,
  finishOutcomeProperty,
  ncSourceUUID,
  ncTargetUUID,
  nodeExportIDProperty,
  protocolName,
  protocolProperty,
  sessionExportTimeProperty,
  sessionFinishTimeProperty,
  sessionProperty,
  sessionStartTimeProperty,
} from '@codaco/shared-consts';

type NodeWithEgo = NcNode & {
  [egoProperty]: string;
};

type EdgeWithEgo = NcEdge & {
  [egoProperty]: string;
};

export type SessionVariables = {
  [caseProperty]: string;
  [sessionProperty]: string;
  [protocolProperty]: string;
  [protocolName]: string;
  [codebookHashProperty]: string;
  [finishOutcomeProperty]: FinishOutcome | null;
  [sessionExportTimeProperty]: string;
  [sessionStartTimeProperty]: string | undefined;
  [sessionFinishTimeProperty]: string | undefined;
  COMMIT_HASH: string;
  APP_VERSION: string;
};

export type FormattedSession = NcNetwork & {
  sessionVariables: SessionVariables;
};

export type SessionWithNetworkEgo = Omit<
  FormattedSession,
  'nodes' | 'edges'
> & {
  nodes: NodeWithEgo[];
  edges: EdgeWithEgo[];
};

export type NodeWithResequencedID = NodeWithEgo & {
  [nodeExportIDProperty]: number;
};

export type EdgeWithResequencedID = EdgeWithEgo & {
  [ncSourceUUID]: string;
  [ncTargetUUID]: string;
  [edgeExportIDProperty]: number;
};

export type SessionWithResequencedIDs = Omit<
  FormattedSession,
  'nodes' | 'edges'
> & {
  nodes: NodeWithResequencedID[];
  edges: EdgeWithResequencedID[];
};

export type ProtocolExportInput = {
  hash: string;
  name: string;
  codebook: Codebook;
  /**
   * The protocol's languages. GraphML labels each node with its Label in the
   * default language, or in English where this is missing. A schema 8
   * protocol has neither languages nor Labels, and its nodes are labelled as
   * they were before schema 9, so it needs none of `localization`,
   * `interfaceText` and `suppliedWording`.
   */
  localization?: LocalizationDeclaration;
  /**
   * The protocol's own wording of Network Canvas's text (`interfaceText`),
   * which may reword the default Label (`messages.defaultNodeLabel`).
   */
  interfaceText?: InterfaceText;
  /**
   * Network Canvas's wording in each language it supplies
   * (`@codaco/interview/supplied-wording`'s catalogues), for the default
   * Label of a node type where the protocol does not reword it. Catalogues
   * rather than a function, so the input can be sent to a worker. Without
   * them, a node whose type uses the default Label has no label unless the
   * protocol rewords it.
   */
  suppliedWording?: SuppliedWordingCatalogues;
};

export type InterviewExportInput = {
  id: string;
  participantIdentifier: string;
  startTime: Date;
  finishTime: Date | null;
  network: NcNetwork;
  protocolHash: string;
  /**
   * How the interview ended: the outcome of the finish stage it ended at, or
   * `null` for an interview that is not finished, or was finished before
   * finish outcomes were recorded.
   */
  finishOutcome: FinishOutcome | null;
};
