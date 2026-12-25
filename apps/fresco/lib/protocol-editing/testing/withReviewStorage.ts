import { emptyReviewRecord } from '@codaco/protocol-builder-core/review/record';
import type { StoredReviewRecord } from '@codaco/protocol-builder-core/review/record';
import type {
  EditorReviewStorage,
  ProtocolEditorHost,
} from '@codaco/protocol-builder/host/editorHost';
import type { ReviewBrowserSettings } from '@codaco/protocol-builder/review/reviewServices';

import type { ProtocolEditingClient } from '../client';

/** Review storage in memory, with the records and the settings that it has. */
export const createReviewStorage = (
  initial: readonly StoredReviewRecord[] = [],
  ownModel: ReviewBrowserSettings['ownModel'] = null,
) => {
  const records = new Map(
    initial.map((record) => [record.protocolId, record] as const),
  );
  let settings: ReviewBrowserSettings = { writer: 'own', ownModel };
  const storage: EditorReviewStorage = {
    read: (id) => Promise.resolve(records.get(id) ?? emptyReviewRecord(id)),
    write: (record) => {
      records.set(record.protocolId, record);
      return Promise.resolve();
    },
    readSettings: () => settings,
    writeSettings: (next) => {
      settings = next;
    },
  };
  return { records, storage };
};

/** The client with one review storage for the draft and every version. */
export const withReviewStorage = (
  client: ProtocolEditingClient,
  storage: EditorReviewStorage,
): ProtocolEditingClient => {
  const adapted = new WeakMap<ProtocolEditorHost, ProtocolEditorHost>();
  return {
    ...client,
    host: (source) => {
      const host = client.host(source);
      const existing = adapted.get(host);
      if (existing !== undefined) return existing;
      const next = { ...host, review: { ...host.review, storage } };
      adapted.set(host, next);
      return next;
    },
  };
};
