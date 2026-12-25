import type {
  Codebook,
  FinishOutcome,
  LocalizationDeclaration,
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
  protocolVersionProperty,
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
  [protocolVersionProperty]?: number;
  [codebookHashProperty]: string;
  [finishOutcomeProperty]: FinishOutcome | null;
  [sessionExportTimeProperty]: string;
  [sessionStartTimeProperty]: string | undefined;
  [sessionFinishTimeProperty]: string | undefined;
  COMMIT_HASH: string;
  APP_VERSION: string;
};

export type FormattedSession = NcNetwork & {
  protocolKey: string;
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

type ExportedProtocolIdentity = {
  hash: string;
  name: string;
  codebook: Codebook;
  /**
   * For each layout of the codebook, the node types a stage sets it for: the
   * `nodeTypes` of the layout's entry in `getLayoutUsage`. A node type has columns for the
   * layouts it is listed under, and for any layout a node of it holds a
   * position in.
   */
  layoutNodeTypes: Readonly<Record<string, readonly string[]>>;
};

/**
 * A schema 8 protocol, exported as it was collected. It has neither languages
 * nor Labels, so its nodes are labelled from the codebook alone, as they were
 * before schema 9. Its codebook is typed as the current one: the exporter
 * reads only what the two schemas share.
 */
export type Schema8ProtocolExportInput = ExportedProtocolIdentity & {
  schemaVersion: 8;
};

/**
 * A protocol of the current schema. GraphML labels each node with its type's
 * Label in the protocol's default language, so the export needs the
 * protocol's languages.
 */
export type CurrentProtocolExportInput = ExportedProtocolIdentity & {
  schemaVersion?: undefined;
  /** The protocol's languages. */
  localization: LocalizationDeclaration;
};

export type ProtocolExportInput =
  | Schema8ProtocolExportInput
  | CurrentProtocolExportInput;

/**
 * The protocol's own codebook, with each layout's node types. The formatters
 * read a node's Label with it, and make their columns from the codebook that
 * `columnCodebook` derives from it, which has the dynamic attributes among the
 * attributes. The export pipeline always gives the node types; a formatter
 * called on its own without them exports the layouts in which rows have
 * positions.
 */
export type ExportCodebook = Codebook &
  Partial<Pick<ProtocolExportInput, 'layoutNodeTypes'>>;

export type InterviewExportInput = {
  id: string;
  participantIdentifier: string;
  startTime: Date;
  finishTime: Date | null;
  network: NcNetwork;
  /**
   * What the host calls the interview's protocol: `ProtocolRepository` is asked
   * for it, and returns the protocol under it. Two protocols can have the same
   * hash, so a host that stores versions gives each version a key of its own.
   */
  protocolKey: string;
  /**
   * The number of the protocol's version. A host that has no versions leaves it
   * out, and its files then do not mention one.
   */
  protocolVersion?: number;
  /**
   * How the interview ended: the outcome of the finish stage it ended at, or
   * `null` for an interview that is not finished, or was finished before
   * finish outcomes were recorded.
   */
  finishOutcome: FinishOutcome | null;
};
