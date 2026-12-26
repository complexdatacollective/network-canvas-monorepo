import type { EditorPlace } from '@codaco/protocol-builder/host/editorHost';

export type SourceId = 'draft' | `v${number}`;

/** A place in a protocol in Fresco, which also has an overview of it. */
export type FrescoPlace = EditorPlace | Readonly<{ page: 'overview' }>;

export type Person = Readonly<{ userId: string; username: string }>;

export type VersionSummary = Readonly<{
  rowId: string;
  versionNumber: number;
  schemaVersion: number;
  publishedAt: string | null;
  publishedBy: string | null;
  note: string | null;
  isLive: boolean;
  stageCount: number;
  interviews: Readonly<{
    total: number;
    completed: number;
    inProgress: number;
    notExported: number;
  }>;
}>;

export type DraftSummary = Readonly<{
  basedOnVersion: number | null;
  sequence: number;
  changedSincePublish: number;
  lastEditedAt: string;
  lastEditedBy: string | null;
  editor: Person | null;
}>;

export type ProtocolListItem = Readonly<{
  /** The id of the first version, which is also in the onboarding link. */
  lineageId: string;
  name: string;
  description: string | null;
  live: VersionSummary | null;
  versionCount: number;
  draft: DraftSummary | null;
  interviews: VersionSummary['interviews'];
  lastInterviewAt: string | null;
}>;

export type ProtocolSummary = ProtocolListItem &
  Readonly<{ versions: readonly VersionSummary[] }>;

/** Another person, or another tab, that asks to edit the draft. */
export type LeaseRequest = Readonly<{ person: Person; requestedAt: string }>;

/** Who may edit the draft, as this tab shows it. */
export type LeaseView =
  | Readonly<{ status: 'connecting' }>
  | Readonly<{
      status: 'editing';
      request: LeaseRequest | null;
    }>
  | Readonly<{
      status: 'following';
      editor: Person;
      tab: 'other-user' | 'own-other-tab';
      openStageId: string | null;
      savedAt: string | null;
      canStartNow: boolean;
      requested: boolean;
    }>
  | Readonly<{ status: 'free' }>
  /**
   * The protocol was deleted while it was open. `host('draft')` keeps the last
   * draft that this tab received, so that the person can download it.
   */
  | Readonly<{ status: 'deleted' }>
  /** The same, but the protocol still has its published versions. */
  | Readonly<{ status: 'discarded' }>
  /** A published version, which nobody can edit. */
  | Readonly<{ status: 'version' }>;

export type SaveState =
  | 'saved'
  | 'saving'
  | Readonly<{ failed: true; retry: () => void }>;

export type Issue = Readonly<{
  id: string;
  severity: 'blocks-publishing' | 'advice';
  /** The part of the protocol, then the parts in it: Stage “Welcome”, “Prompt 2”. */
  location?: readonly string[];
  message: string;
  /** The message is the validator's own, which is always English. */
  inEnglish?: boolean;
  detail?: string;
  place: FrescoPlace | null;
}>;

export type Outcome<T> =
  | Readonly<{ data: T; error: null }>
  | Readonly<{ data: null; error: string }>;

export type ProtocolChange = Readonly<{
  id: string;
  area: 'path' | 'stage' | 'codebook' | 'resources' | 'languages' | 'details';
  kind: 'added' | 'edited' | 'moved' | 'removed';
  label: string;
  /** What the label names, such as “Node type”. */
  what: string;
  /** The value in each version, where the change has one that can be shown. */
  before: string | null;
  after: string | null;
  detail: readonly string[];
  /** Whether interviews of the later version lack data of the earlier one. */
  affectsData: boolean;
  /** Where it is in the later version, or null when it is not there. */
  place: FrescoPlace | null;
}>;

export type PublishReview = Readonly<{
  /** The state of the draft that was reviewed. */
  sequence: number;
  nextVersion: number;
  /** The live version that the changes are counted from, or null without one. */
  liveVersion: number | null;
  /** Whether nothing would change, also in the files of the resources. */
  unchanged: boolean;
  issues: readonly Issue[];
  /** Null when the live version has an older schema, and cannot be compared. */
  changes: readonly ProtocolChange[] | null;
  dataChanges: readonly string[];
  basedOnOlderThanLive: Readonly<{ based: number; live: number }> | null;
  staying: readonly Readonly<{
    versionNumber: number;
    inProgress: number;
    completed: number;
  }>[];
}>;
