'use client';

import { type ReactNode, useCallback, useMemo } from 'react';

import {
  AppIntlOverlay,
  type AppMessageOverride,
} from '@codaco/app-i18n/react';
import {
  type ContextualValues,
  INTERFACE_TEXT_MESSAGES,
  type InterfaceText,
  type LocalizationDeclaration,
  type LocalizedString,
} from '@codaco/protocol-validation';

import {
  ADDED_TEXT,
  addedTextById,
  type AddedTextCatalogues,
} from '../wording/addedText';
import { interfaceTextShown } from '../wording/suppliedWording';
import {
  ProtocolInterfaceTextProvider,
  useProtocolLocalization,
  useResolveAddedText,
  useResolveLocalizedString,
} from './ProtocolLocalizationProvider';

/**
 * The text the interview shows for each catalog message, by message id: the
 * protocol's own text in each language it holds, and Network Canvas's
 * wording in each language it does not (see `interfaceTextShown`).
 */
const shownTextById = (
  interfaceText: InterfaceText | undefined,
  localization: LocalizationDeclaration,
): ReadonlyMap<string, LocalizedString> => {
  const shown = new Map<string, LocalizedString>();
  for (const { group, key, id } of INTERFACE_TEXT_MESSAGES) {
    const value = interfaceTextShown(interfaceText, group, key, localization);
    if (value !== undefined) shown.set(id, value);
  }
  return shown;
};

/**
 * `values` as the contextual values of interface text, when every one is
 * plain text, a number or a yes-or-no, as the protocol's wording takes them.
 * A yes-or-no stays one, so that it chooses its wording's `true` version, or
 * else its `other` one.
 */
const plainValues = (
  values: Readonly<Record<string, unknown>> | undefined,
): ContextualValues | undefined => {
  const plain: Record<string, string | number | boolean> = {};
  for (const [name, value] of Object.entries(values ?? {})) {
    if (
      typeof value !== 'string' &&
      typeof value !== 'number' &&
      typeof value !== 'boolean'
    ) {
      return undefined;
    }
    plain[name] = value;
  }
  return plain;
};

/**
 * Shows the interview's shared words — Back, Continue, Exit interview and the
 * like — in the interview's language, wherever the interview and the controls
 * it uses ask their catalogs for them: as the protocol words them where it
 * holds them, and as Network Canvas words them where it does not. A message
 * with no text in any of the protocol's languages keeps its catalog wording.
 *
 * The protocol's wording shows the interview attributes (the interview's
 * dynamic values outside a stage, `InterviewDynamicValues`) and the values
 * the interface gives the message, as its contextual values.
 *
 * The protocol's interface text is also given to the protocol text that
 * `children` show, which words the default Label with it (see
 * `useTextFormatting`).
 *
 * Text a correction added to the interview, which no protocol holds, is shown
 * as Network Canvas words it, in the first language the participant would be
 * shown that it has wording in, or else in the protocol's fallback language
 * (see `resolveAddedText`). `addedText` is the catalogues of that text, which
 * only a test gives.
 */
export function InterfaceTextOverlay({
  interfaceText,
  addedText = ADDED_TEXT,
  children,
}: {
  interfaceText: InterfaceText | undefined;
  addedText?: AddedTextCatalogues;
  children: ReactNode;
}) {
  const resolve = useResolveLocalizedString();
  const resolveAdded = useResolveAddedText();
  const localization = useProtocolLocalization();
  const shown = useMemo(
    () => shownTextById(interfaceText, localization),
    [interfaceText, localization],
  );
  const added = useMemo(() => addedTextById(addedText), [addedText]);

  const override = useCallback<AppMessageOverride>(
    (message, values) => {
      if (message.id === undefined) return undefined;
      // A message given markup to wrap its words in keeps its catalog's
      // wording, since this text is plain.
      const plain = plainValues(values);
      if (plain === undefined) return undefined;

      // A protocol that needs a fallback language and names none shows the
      // catalog's wording: only one still being written, which Architect
      // previews, is like that.
      const addedWording = added.get(message.id);
      if (addedWording !== undefined) {
        return resolveAdded(addedWording, plain)?.text;
      }

      const value = shown.get(message.id);
      // Text with no words in any language keeps the catalog's wording: only
      // a protocol still being written in a language Network Canvas has no
      // wording in, which Architect previews, has it.
      if (value === undefined || Object.keys(value).length === 0) {
        return undefined;
      }
      return resolve(value, plain).text;
    },
    [shown, added, resolve, resolveAdded],
  );

  return (
    <AppIntlOverlay override={override}>
      <ProtocolInterfaceTextProvider interfaceText={interfaceText}>
        {children}
      </ProtocolInterfaceTextProvider>
    </AppIntlOverlay>
  );
}
