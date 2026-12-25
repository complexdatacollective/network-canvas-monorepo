import type { ReactNode } from 'react';

import type { ReadOnlyReason } from '@codaco/protocol-builder-core/contract/schemas';
import type { DownloadRefusal } from '@codaco/protocol-builder-core/download/downloadRefusal';
import type {
  OperationRefusal,
  ProtocolOperation,
} from '@codaco/protocol-builder-core/operations/types';
import type { StoredReviewRecord } from '@codaco/protocol-builder-core/review/record';
import type {
  CurrentProtocol,
  LocaleTag,
  StageType,
} from '@codaco/protocol-validation';

import type { CodebookLink } from '../display/codebookLinks.ts';
import type {
  HostedReviewService,
  ReviewBrowserSettings,
  ReviewFeedbackService,
} from '../review/reviewServices.ts';
import type { ProtocolBuilderAdapter } from '../state/context.ts';

/** A value that React reads with useSyncExternalStore. */
export type Readable<T> = Readonly<{
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => T;
}>;

export type EditorAccess =
  | Readonly<{ state: 'pending' }>
  | Readonly<{ state: 'editing' }>
  | Readonly<{
      state: 'readOnly';
      reason: ReadOnlyReason;
      /**
       * What an open editor says when it is not allowed to save, as an error
       * message (`createMessageError`). Absent: a sentence for `reason`.
       */
      saveRefusal?: string;
      /** Present while nobody edits the protocol, so the researcher may. */
      startEditing?: () => void;
    }>;

export type ProtocolSnapshot = Readonly<{
  protocolId: string;
  /** Opaque; changes with every stored change. */
  revision: string;
  protocol: CurrentProtocol;
  /** The same object until the access changes. */
  access: EditorAccess;
}>;

export type EditOutcome =
  | Readonly<{
      status: 'saved' | 'unchanged';
      protocol: CurrentProtocol;
      revision: string;
    }>
  | Readonly<{ status: 'refused'; refusal: OperationRefusal }>
  | Readonly<{ status: 'readOnly'; reason: ReadOnlyReason }>
  | Readonly<{ status: 'failed'; retryable: boolean }>;

/**
 * Which strings the translation table shows: every string, those that miss a
 * translation into any language it shows, or those that miss one into a single
 * language.
 */
export type MissingFilter =
  | Readonly<{ kind: 'all' }>
  | Readonly<{ kind: 'any' }>
  | Readonly<{ kind: 'language'; locale: LocaleTag }>;

export type EditorPlace =
  | Readonly<{ page: 'stages'; stageId?: string }>
  | Readonly<{ page: 'stage'; stageId: string }>
  | Readonly<{ page: 'newStage'; type: StageType; position?: number }>
  | Readonly<{ page: 'codebook'; link?: CodebookLink }>
  | Readonly<{ page: 'resources'; resourceId?: string }>
  | Readonly<{ page: 'languages' }>
  | Readonly<{
      page: 'translations';
      missing: MissingFilter;
      focusedLocale?: LocaleTag;
    }>
  | Readonly<{ page: 'summary' }>
  | Readonly<{ page: 'details'; part?: 'name' | 'experiments' }>;

export type EditorLinks = Readonly<{
  current: Readable<EditorPlace | null>;
  href: (place: EditorPlace) => string;
  navigate: (
    place: EditorPlace,
    options?: Readonly<{ replace?: boolean }>,
  ) => void;
  /** Back when Languages opened the table, otherwise replace with Languages. */
  leaveTranslations: () => void;
  Link: (
    props: Readonly<{
      place: EditorPlace;
      className?: string;
      onClick?: () => void;
      children: ReactNode;
    }>,
  ) => ReactNode;
}>;

export type HistoryOutcome = Readonly<{
  applied: boolean;
  movedTo: EditorPlace | null;
}>;

export type EditorHistory = Readonly<{
  state: Readable<Readonly<{ canUndo: boolean; canRedo: boolean }>>;
  undo: () => Promise<HistoryOutcome>;
  redo: () => Promise<HistoryOutcome>;
}>;

export type ResourceImportFailure = Readonly<{
  fileName: string;
  code: string;
  /** Already in the researcher's language. */
  message: string;
  detail?: string;
}>;

export type ResourceImportOutcome =
  | Readonly<{
      status: 'imported';
      resourceId: string;
      duplicateRows: number;
    }>
  | Readonly<{ status: 'failed'; failure: ResourceImportFailure }>;

/** What the alerts must know about a key whose value the host withholds. */
export type ApiKeyOrigin = 'own' | 'testing' | 'retired';

export type EditorResources = Readonly<{
  /** `null` while unavailable, with the reason that the page shows. */
  importUnavailable: Readable<string | null>;
  importFile: (
    input: Readonly<{ file: File }>,
  ) => Promise<ResourceImportOutcome>;
  addApiKey: (
    input: Readonly<{ name: string; value: string }>,
  ) => Promise<ResourceImportOutcome>;
  /** `repairMissing` keeps the id; `newVersion` creates a new asset. */
  replaceFile: (
    input: Readonly<{
      resourceId: string;
      file: File;
      mode: 'repairMissing' | 'newVersion';
    }>,
  ) => Promise<ResourceImportOutcome>;
  remove: (resourceId: string) => Promise<EditOutcome>;
  /** The caller releases the URL. `null`: the file is missing. */
  openUrl: (
    resourceId: string,
  ) => Promise<Readonly<{ url: string; release: () => void }> | null>;
  readBlob: (resourceId: string) => Promise<Blob | null>;
  missing: Readable<ReadonlySet<string>>;
  apiKeyOrigins: Readable<ReadonlyMap<string, ApiKeyOrigin>>;
}>;

export type PreviewOptions = Readonly<{
  useSyntheticData: boolean;
  earlierStageData: boolean;
  respectSkipLogic: boolean;
}>;

export type PreviewLaunch = PreviewOptions &
  Readonly<{ protocol: CurrentProtocol; startStage: number }>;

export type EditorPreview = Readonly<{
  options: Readable<PreviewOptions>;
  setOptions: (change: Partial<PreviewOptions>) => void;
  /**
   * Opens the preview in a new window. A browser allows that only while it
   * handles a click, so a caller that has more to find out first gives a
   * promise. The window then waits for it, and closes again for null
   * (`withdrawn`).
   */
  open: (launch: PreviewLaunch | Promise<PreviewLaunch | null>) => Promise<
    Readonly<{
      kind: 'delivered' | 'popup-blocked' | 'popup-closed' | 'withdrawn';
    }>
  >;
}>;

export type EditorPreferences = Readonly<{
  dismissedMissingTranslations: Readable<number | null>;
  dismissMissingTranslations: (count: number) => void;
  languageChooserNoteDismissed: Readable<boolean>;
  dismissLanguageChooserNote: () => void;
}>;

/**
 * Where reviews are kept: with the researcher, never on a server and never in
 * the protocol. A host whose browser more than one account uses keeps each
 * account's records and settings apart, because a record quotes the protocol
 * and the settings contain the key of the researcher's own model.
 */
export type EditorReviewStorage = Readonly<{
  read: (protocolId: string) => Promise<StoredReviewRecord>;
  write: (record: StoredReviewRecord) => Promise<void>;
  readSettings: () => ReviewBrowserSettings;
  writeSettings: (settings: ReviewBrowserSettings) => void;
  /**
   * Changes whenever every record is cleared, for a host that can do that. A
   * review that finishes afterwards is not saved.
   */
  clearCount?: () => number;
}>;

export type EditorReview = Readonly<{
  storage: EditorReviewStorage;
  /** Absent in Fresco: only "Your own model" is offered. */
  hosted?: HostedReviewService;
  /** Absent in Fresco: no comment, rating or sharing control is drawn. */
  feedback?: ReviewFeedbackService;
}>;

export type EditorEvent =
  | Readonly<{ name: 'protocol_previewed'; useSyntheticData: boolean }>
  | Readonly<{ name: 'walkthrough_scene_failed'; scene: string }>
  | Readonly<{ name: 'technical_details_copied' }>;

export type ProtocolEditorHost = Readonly<{
  /** Inserted where a sentence must name the app: 'Architect', 'Fresco'. */
  appName: string;
  /**
   * Whether the app shows the number of a stage. Without numbers, a sentence
   * names a stage by its label alone.
   */
  numbersStages: boolean;
  adapter: ProtocolBuilderAdapter;
  protocol: Readable<ProtocolSnapshot>;
  /** Resolves after `protocol` has the change. */
  edit: (operation: ProtocolOperation) => Promise<EditOutcome>;
  history: EditorHistory;
  links: EditorLinks;
  resources: EditorResources;
  preview: EditorPreview;
  preferences: EditorPreferences;
  review: EditorReview;
  download: () => Promise<DownloadOutcome>;
  reportError: (error: unknown, context: string) => void;
  recordEvent: (event: EditorEvent) => void;
}>;

export type DownloadOutcome =
  | Readonly<{ status: 'downloaded' }>
  | Readonly<{ status: 'refused'; refusals: readonly DownloadRefusal[] }>
  | Readonly<{ status: 'missingFiles'; names: readonly string[] }>
  | Readonly<{ status: 'failed' }>;
