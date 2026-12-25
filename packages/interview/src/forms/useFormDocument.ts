'use client';

import { useMemo } from 'react';

import {
  type FormDocumentReading,
  formDocumentReading,
} from '@codaco/network-query';
import type { LocalizedString } from '@codaco/protocol-validation';

import { useResolveLocalizedSource } from '../localization/ProtocolLocalizationProvider';

type DocumentForm<Field> = Readonly<{
  content: LocalizedString;
  fields: readonly Field[];
}>;

type FormDocument<Field> = Readonly<{
  /** The form's document in the language shown, for its logic to read. */
  reading: FormDocumentReading | undefined;
  /**
   * The fields that the document places, in the order that it places them,
   * in any version of its conditional sections.
   */
  fields: readonly Field[];
}>;

const NO_FIELDS: readonly never[] = [];

/**
 * `form` in the language that the participant reads. A field that only
 * another language's document places is not part of this form: it is not
 * asked, and its stored answer is neither shown nor changed. So it is no
 * reason to ask for the passphrase, and everything that decides what the
 * form reads, writes or protects reads these fields, never `form.fields`.
 */
export function useFormDocument<
  Field extends Readonly<{ id: string; variable: string }>,
>(form: DocumentForm<Field> | undefined): FormDocument<Field> {
  const resolveSource = useResolveLocalizedSource();
  const resolved = form === undefined ? undefined : resolveSource(form.content);
  // Keyed on the resolved text, which `resolveSource` returns in a new
  // object on every call.
  const text = resolved?.text;
  const locale = resolved?.locale;
  return useMemo(() => {
    if (form === undefined || text === undefined || locale === undefined) {
      return { reading: undefined, fields: NO_FIELDS };
    }
    const reading = formDocumentReading(form, { text, locale });
    const fields = [...reading.fieldVariables.keys()].flatMap((id) => {
      const field = form.fields.find((entry) => entry.id === id);
      return field === undefined ? [] : [field];
    });
    return { reading, fields };
  }, [form, text, locale]);
}
