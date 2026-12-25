'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import type { ProtocolEditorHost } from '@codaco/protocol-builder/host/editorHost';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import {
  createReviewSession,
  type ReviewSession,
} from '@codaco/protocol-builder/review/reviewSession';

import { useProtocol } from '../_shell/ProtocolContext';
import { useReviewSessionStore } from './ReviewSessionProvider';

/**
 * The host with the review of the protocol under the id of the protocol. The
 * draft and each version have ids of their own, and a person who reads a
 * version sees the same review as the person who edits the draft.
 */
const withReviewOfProtocol = (
  { protocol, edit, reportError, review }: ProtocolEditorHost,
  lineageId: string,
) => ({
  protocol,
  edit,
  reportError,
  review: {
    ...review,
    storage: {
      ...review.storage,
      read: async (protocolId: string) => ({
        ...(await review.storage.read(lineageId)),
        protocolId,
      }),
      write: (record: Parameters<typeof review.storage.write>[0]) =>
        review.storage.write({ ...record, protocolId: lineageId }),
    },
  },
});

/** The review of the open protocol, or null until the page is shown. */
export function useReviewSession(): ReviewSession | null {
  const host = useEditorHost();
  const { lineageId } = useProtocol().summary;
  const intl = useAppIntl();
  const locale = useRef(intl.locale);
  const store = useReviewSessionStore();

  useEffect(() => {
    locale.current = intl.locale;
  }, [intl.locale]);

  useEffect(() => {
    store.open(host, () =>
      createReviewSession(withReviewOfProtocol(host, lineageId), {
        locale: () => locale.current,
      }),
    );
  }, [host, lineageId, store]);

  return useSyncExternalStore(
    store.subscribe,
    () => store.read(host),
    () => null,
  );
}
