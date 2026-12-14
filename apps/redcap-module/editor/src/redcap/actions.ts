import type { Names } from './names.ts';

type FieldChange = { field: string; columns: string[] };

export type SyncInfo = {
  at: string;
  outcome: 'applied' | 'drafted' | 'held' | 'refused' | 'manual' | 'error';
  byResearcher?: boolean;
  rightsSet?: string[];
  ms?: number;
  added?: string[];
  changed?: FieldChange[];
  removed?: string[];
  error?: string;
  repeatingSet?: string[];
  projectStatus: number;
  draftMode: number;
};

export type Published = {
  version: number;
  revision: number;
  at: string;
  by: string;
  file: string;
  auto: boolean;
};

export type Status = {
  projectStatus: number;
  draftMode: number;
  revision: number;
  saved: { at: string; by: string; revision: number } | null;
  pending: boolean;
  sync: SyncInfo | null;
  fieldProblems: string[];
  repeatingMissing: string[];
  hostInstrument: string;
  published: Published | null;
  canPublish: boolean;
  publishBlocked: string | null;
  upToDate: boolean;
  hostFirst: boolean;
  firstInstrument: string | null;
  draftWrites: boolean;
  publishError: { revision: number; error: string } | null;
};

export type ResourceLink = {
  hash: string;
  size: number;
  type: string;
  url: string;
};

export type UploadTarget = { url: string; chunkBytes: number; csrf: string };

export type LoadResponse = {
  names: Names | null;
  revision: number;
  protocol: string | null;
  maxRequestBytes: number | null;
  startFrom: {
    name: string;
    protocol: string;
    names: Names | null;
    resources: Record<string, ResourceLink>;
  } | null;
  resources: Record<string, ResourceLink>;
  upload: UploadTarget;
  netcanvasUrl?: string;
  hostInstrument: string;
  status: Status;
  projectFields?: string[];
};

export type SaveResponse =
  | { conflict: true; revision: number }
  | {
      ok: true;
      revision: number;
      sync: SyncInfo | null;
      status: Status;
      saveMs: number;
      publishMs: number | null;
      ms: number;
    };
