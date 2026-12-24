import type {
  ProtocolEditorHost,
  Readable,
} from '@codaco/protocol-builder/host/editorHost';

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

/** The only way in which the screens of one protocol reach the server. */
export type ProtocolEditingClient = Readonly<{
  host: (source: SourceId) => ProtocolEditorHost;
  lease: Readable<LeaseView> &
    Readonly<{
      acquire: () => void;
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
}>;
