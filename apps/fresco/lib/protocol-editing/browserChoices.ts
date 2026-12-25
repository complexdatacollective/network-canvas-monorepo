import { z } from 'zod/mini';

import { REVIEW_PROVIDERS } from '@codaco/protocol-builder-core/review/contract';
import {
  completeOwnModelSettings,
  OWN_MODEL,
} from '@codaco/protocol-builder-core/review/ownModel';
import {
  emptyReviewRecord,
  type StoredReviewRecord,
} from '@codaco/protocol-builder-core/review/record';
import { createValue } from '@codaco/protocol-builder/host/createValue';
import type {
  EditorPreferences,
  EditorPreview,
  EditorReviewStorage,
} from '@codaco/protocol-builder/host/editorHost';
import { isRecord } from '@codaco/shared-consts';

import { readStored, writeStored } from './browserStore';

const PreviewOptionsSchema = z.object({
  useSyntheticData: z.boolean(),
  earlierStageData: z.boolean(),
  respectSkipLogic: z.boolean(),
});

const PREVIEW_OPTIONS = 'fresco:preview-options';

/** How this browser previews every protocol. */
export function createPreviewOptions(): Pick<
  EditorPreview,
  'options' | 'setOptions'
> {
  const stored = PreviewOptionsSchema.safeParse(readStored(PREVIEW_OPTIONS));
  const options = createValue(
    stored.success
      ? stored.data
      : {
          useSyntheticData: true,
          earlierStageData: false,
          respectSkipLogic: false,
        },
  );
  return {
    options: options.readable,
    setOptions: (change) => {
      const next = { ...options.readable.getSnapshot(), ...change };
      writeStored(PREVIEW_OPTIONS, next);
      options.set(next);
    },
  };
}

const PreferencesSchema = z.object({
  missingTranslations: z.nullable(z.number()),
  languageChooserNote: z.boolean(),
});

/** Which notes about one protocol were dismissed in this browser. */
export function createPreferences(protocolId: string): EditorPreferences {
  const name = `fresco:dismissed-notes:${protocolId}`;
  const stored = PreferencesSchema.safeParse(readStored(name));
  const { missingTranslations, languageChooserNote } = stored.success
    ? stored.data
    : { missingTranslations: null, languageChooserNote: false };
  const count = createValue(missingTranslations);
  const note = createValue(languageChooserNote);
  const store = () =>
    writeStored(name, {
      missingTranslations: count.readable.getSnapshot(),
      languageChooserNote: note.readable.getSnapshot(),
    });
  return {
    dismissedMissingTranslations: count.readable,
    dismissMissingTranslations: (dismissed) => {
      count.set(dismissed);
      store();
    },
    languageChooserNoteDismissed: note.readable,
    dismissLanguageChooserNote: () => {
      note.set(true);
      store();
    },
  };
}

const isReviewOf = (
  value: unknown,
  protocolId: string,
): value is StoredReviewRecord =>
  isRecord(value) && value.protocolId === protocolId;

const writerOf = (stored: unknown) => {
  if (stored === OWN_MODEL) return OWN_MODEL;
  return (
    REVIEW_PROVIDERS.find((provider) => provider === stored) ??
    REVIEW_PROVIDERS[0]
  );
};

/**
 * The reviews and the settings of one person. The server never gets them, and
 * another person who signs in to the same browser does not get them either.
 */
export function createReviewStorage(userId: string): EditorReviewStorage {
  const reviewName = (protocolId: string) =>
    `fresco:review:${userId}:${protocolId}`;
  const writerName = `fresco:review-writer:${userId}`;
  const ownModelName = `fresco:review-own-model:${userId}`;
  return {
    read: (protocolId) => {
      const stored = readStored(reviewName(protocolId));
      return Promise.resolve(
        isReviewOf(stored, protocolId) ? stored : emptyReviewRecord(protocolId),
      );
    },
    write: (record) => {
      writeStored(reviewName(record.protocolId), record);
      return Promise.resolve();
    },
    readSettings: () => ({
      writer: writerOf(readStored(writerName)),
      ownModel: completeOwnModelSettings(readStored(ownModelName)),
    }),
    writeSettings: ({ writer, ownModel }) => {
      writeStored(writerName, writer);
      if (ownModel !== null) writeStored(ownModelName, ownModel);
    },
  };
}
