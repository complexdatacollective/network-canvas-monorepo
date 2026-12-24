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
import type {
  EditorPreferences,
  EditorPreview,
  EditorReviewStorage,
} from '@codaco/protocol-builder/host/editorHost';
import { isRecord } from '@codaco/shared-consts';

import { readStored, writeStored } from './browserStore';
import { createValue } from './createValue';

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

const REVIEW_WRITER = 'fresco:review-writer';
const OWN_REVIEW_MODEL = 'fresco:review-own-model';

const reviewName = (protocolId: string) => `fresco:review:${protocolId}`;

const isReviewOf = (
  value: unknown,
  protocolId: string,
): value is StoredReviewRecord =>
  isRecord(value) && value.protocolId === protocolId;

const readWriter = () => {
  const stored = readStored(REVIEW_WRITER);
  if (stored === OWN_MODEL) return OWN_MODEL;
  return (
    REVIEW_PROVIDERS.find((provider) => provider === stored) ??
    REVIEW_PROVIDERS[0]
  );
};

/** The reviews that this browser keeps. The server never gets them. */
export const reviewStorage: EditorReviewStorage = {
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
    writer: readWriter(),
    ownModel: completeOwnModelSettings(readStored(OWN_REVIEW_MODEL)),
  }),
  writeSettings: ({ writer, ownModel }) => {
    writeStored(REVIEW_WRITER, writer);
    if (ownModel !== null) writeStored(OWN_REVIEW_MODEL, ownModel);
  },
};
