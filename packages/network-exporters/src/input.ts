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
 * protocol's languages and wording, and Network Canvas's own wording, which
 * words the default Label. Without Network Canvas's wording, a node whose
 * type uses the default Label has no label (and the export warns of it,
 * `node-label-unworded`) unless the protocol rewords the default Label.
 */
export type CurrentProtocolExportInput = ExportedProtocolIdentity & {
  schemaVersion?: undefined;
  /** The protocol's languages. */
  localization: LocalizationDeclaration;
  /**
   * The protocol's own wording of Network Canvas's text (`interfaceText`),
   * which may reword the default Label (`messages.defaultNodeLabel`).
   */
  interfaceText?: InterfaceText;
  /**
   * Network Canvas's wording in each language it supplies
   * (`@codaco/interview/supplied-wording`'s `SUPPLIED_WORDING`), for the
   * default Label of a node type where the protocol does not reword it.
   * Catalogues rather than a function, so the input can be sent to a worker.
   */
  suppliedWording: SuppliedWordingCatalogues;
};

export type ProtocolExportInput =
  | Schema8ProtocolExportInput
  | CurrentProtocolExportInput;

/**
 * The codebook as the formatters read it, with each layout's node types. The
 * export pipeline always gives them; a formatter called on its own without
 * them exports the layouts that rows hold positions in.
 */
export type ExportCodebook = Codebook &
  Partial<Pick<ProtocolExportInput, 'layoutNodeTypes'>>;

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
