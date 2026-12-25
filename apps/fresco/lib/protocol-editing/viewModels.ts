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

/** Who may edit the draft, as this tab shows it. */
export type LeaseView =
  | Readonly<{ status: 'connecting' }>
  | Readonly<{
      status: 'editing';
      request: Readonly<{ person: Person; requestedAt: string }> | null;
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
  /** A published version, which nobody can edit. */
  | Readonly<{ status: 'version' }>;

export type SaveState =
  | 'saved'
  | 'saving'
  | Readonly<{ failed: true; retry: () => void }>;

export type Issue = Readonly<{
  id: string;
  severity: 'blocks-publishing' | 'advice';
  message: string;
  detail?: string;
  place: FrescoPlace | null;
  dismissible: boolean;
}>;

export type Outcome<T> =
  | Readonly<{ data: T; error: null }>
  | Readonly<{ data: null; error: string }>;

export type ProtocolChange = Readonly<{
  id: string;
  area: 'path' | 'stage' | 'codebook' | 'resources' | 'languages' | 'details';
  kind: 'added' | 'edited' | 'moved' | 'removed';
  label: string;
  detail: readonly string[];
}>;

export type PublishReview = Readonly<{
  /** The state of the draft that was reviewed. */
  sequence: number;
  nextVersion: number;
  issues: readonly Issue[];
  changes: readonly ProtocolChange[];
  dataChanges: readonly string[];
  basedOnOlderThanLive: Readonly<{ based: number; live: number }> | null;
  staying: readonly Readonly<{
    versionNumber: number;
    inProgress: number;
    completed: number;
  }>[];
}>;
