import { useCallback, useMemo } from 'react';

import { useProtocolReading } from '@codaco/protocol-builder/state/protocolContext';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { assembleProtocolSections } from '@codaco/studio-sync/protocol-document';

import { useRedcapEditor } from '../shell/editorContext.ts';
import type {
  LocaleOperationFailure,
  LocaleOperationResult,
} from './localeOperations.ts';
import { isReadableProtocol } from './readableProtocol.ts';
import {
  localizationCoverage,
  translationGroups,
  type LocalizationCoverage,
  type TranslationGroup,
} from './translationRows.ts';

const failureMessages: Record<LocaleOperationFailure, string> = {
  'invalid-tag': 'That is not a language code that can be used.',
  'already-declared': 'The protocol already has that language.',
  'not-declared': 'The protocol does not have that language any more.',
  'default-locale':
    'The default language cannot be removed. Make another language the default first.',
  'would-empty':
    'Some localized strings have a translation only in this language. Translate them into another language first.',
  'not-localized-string':
    'This localized string is no longer in the protocol. Reload this page.',
  'blank-text': 'A translation cannot be empty.',
  'not-fallback-choice': 'That language cannot be the fallback language.',
};

export type ProtocolLanguagesReading =
  | Readonly<{ status: 'reading' }>
  | Readonly<{ status: 'unreadable' }>
  | Readonly<{
      status: 'read';
      protocol: CurrentProtocol;
      groups: readonly TranslationGroup[];
      coverage: LocalizationCoverage;
    }>;

export function useProtocolLanguages(): ProtocolLanguagesReading {
  const reading = useProtocolReading();
  const sections = reading.status === 'read' ? reading.sections : undefined;
  return useMemo(() => {
    if (sections === undefined)
      return {
        status: reading.status === 'reading' ? 'reading' : 'unreadable',
      };
    const protocol = assembleProtocolSections(sections);
    if (!isReadableProtocol(protocol)) return { status: 'unreadable' };
    const groups = translationGroups(protocol);
    return {
      status: 'read',
      protocol,
      groups,
      coverage: localizationCoverage(protocol, groups),
    };
  }, [reading.status, sections]);
}

export function useLanguageChange() {
  const editor = useRedcapEditor();
  return useCallback(
    async (
      operation: (protocol: CurrentProtocol) => LocaleOperationResult,
    ): Promise<string | undefined> => {
      const outcome = await editor
        .rewrite<LocaleOperationFailure>((protocol) => {
          if (!isReadableProtocol(protocol))
            return { status: 'refuse', refusal: 'not-localized-string' };
          const result = operation(protocol);
          return result.ok
            ? { status: 'write', protocol: result.protocol }
            : { status: 'refuse', refusal: result.reason };
        })
        .catch(() => undefined);
      if (outcome === undefined)
        return 'REDCap did not answer, so the change may not have been saved. Try again.';
      switch (outcome.status) {
        case 'written':
        case 'unchanged':
          return undefined;
        case 'refused':
          return failureMessages[outcome.refusal];
        case 'held':
          return 'Part of the protocol that this change affects is open in an editor. Save or close it, then try again.';
        case 'conflict':
          return 'The protocol was saved in another window. Reload this page to go on editing it.';
        case 'invalid':
        case 'redcap':
          return outcome.issues
            .map((issue) => ('issue' in issue ? issue.issue : issue).message)
            .join(' ');
        default: {
          const unhandled: never = outcome;
          throw new Error('Unhandled outcome', { cause: unhandled });
        }
      }
    },
    [editor],
  );
}
