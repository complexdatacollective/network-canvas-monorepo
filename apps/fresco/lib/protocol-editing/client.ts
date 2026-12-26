import type {
  ProtocolEditorHost,
  Readable,
} from '@codaco/protocol-builder/host/editorHost';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import type { LostNames } from '~/lib/protocol-draft/types';

import type {
  LeaseRequest,
  LeaseView,
  Outcome,
  PublishReview,
  SaveState,
  SourceId,
} from './viewModels';

type PublishOutcome =
  | Outcome<Readonly<{ versionNumber: number }>>
  | Readonly<{ data: null; error: 'draft-changed' | 'not-editor' }>;

export type EditedFrom =
  | (Readonly<{ status: 'open' }> & LostNames)
  | Readonly<{ status: 'hasChanges' }>;

export type NewCopy = Readonly<{ lineageId: string }> & LostNames;

/** The only way in which the screens of one protocol reach the server. */
export type ProtocolEditingClient = Readonly<{
  host: (source: SourceId) => ProtocolEditorHost;
  lease: Readable<LeaseView> &
    Readonly<{
      acquire: () => void;
      /** Finds out who edits the draft, without taking the lease. */
      watch: () => void;
      release: () => void;
      request: () => Promise<Outcome<null>>;
      /**
       * Answers the request that the person saw. When somebody else has asked
       * since, nothing happens, and the view has the new request.
       */
      answer: (request: LeaseRequest, give: boolean) => Promise<Outcome<null>>;
      startNow: () => Promise<Outcome<null>>;
      reportActivity: () => void;
      reportOpenStage: (stageId: string | null) => void;
    }>;
  saves: Readable<SaveState> &
    Readonly<{
      /**
       * Whether everything is saved, once nothing is being saved. It is not
       * when a change is lost in the meantime.
       */
      settled: () => Promise<boolean>;
    }>;
  publish: Readonly<{
    review: () => Promise<Outcome<PublishReview>>;
    confirm: (
      input: Readonly<{
        reviewedSequence: number;
        note: string;
        /** The same for a repeated request, so that it publishes only once. */
        requestId: string;
      }>,
    ) => Promise<PublishOutcome>;
  }>;
  versions: Readonly<{
    /** A published version, or null when it has an older schema. */
    read: (rowId: string) => Promise<Outcome<CurrentProtocol | null>>;
    /** Uses a published version for new interviews. */
    makeLive: (rowId: string) => Promise<Outcome<null>>;
    /**
     * Starts the draft again from a version, and lets this tab edit it. A draft
     * with unpublished changes stays as it is, unless `replaceChanges` says
     * that a copy of it is to be kept.
     */
    editFrom: (
      input: Readonly<{ rowId: string; replaceChanges: boolean }>,
    ) => Promise<Outcome<EditedFrom>>;
    /** Makes a new protocol from the draft, or from the live version. */
    duplicate: () => Promise<Outcome<NewCopy>>;
    /** Without a published version, the protocol is deleted with its draft. */
    discard: () => Promise<Outcome<'discarded' | 'deleted'>>;
  }>;
}>;
