import { useMemo } from 'react';

import { SUPPLIED_WORDING } from '@codaco/interview/supplied-wording';
import {
  defaultNodeLabelWording,
  englishNodeLabelWording,
  type LocaleTag,
} from '@codaco/protocol-validation';

import { useProtocolLocalization } from '../localization/ProtocolLocalization.tsx';

/**
 * The wording of the starting Label (see `withDefaultNodeLabel`) in each of
 * the protocol's languages that Network Canvas supplies wording for: what a
 * new node type's Label is written with. Outside a protocol, as a story has
 * it, the English wording.
 */
export function useNewNodeLabelWording(): Readonly<Record<LocaleTag, string>> {
  const localization = useProtocolLocalization();
  return useMemo(
    () =>
      localization === undefined
        ? englishNodeLabelWording()
        : defaultNodeLabelWording(SUPPLIED_WORDING, localization.locales),
    [localization],
  );
}
