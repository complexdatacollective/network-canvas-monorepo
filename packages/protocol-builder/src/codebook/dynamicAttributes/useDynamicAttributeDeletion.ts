import { useState } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';

import type {
  CodebookSubject,
  ProtocolBuilderProtocolContext,
} from '../../protocol-context.ts';
import { dynamicAttributeDeletionRefusal } from './attributePlaces.ts';

type DeletedAttribute = Readonly<{ id: string; name: string }>;

const NONE: ReadonlySet<string> = new Set();

/**
 * Deletes a dynamic attribute of `owner` from a list of them with `onDelete`,
 * unless something in the protocol uses it (`dynamicAttributeUses`): then the
 * list shows why beside it (`refusalOf`), until it is no longer used, or
 * another is deleted.
 */
export function useDynamicAttributeDeletion(
  protocol: Pick<
    ProtocolBuilderProtocolContext,
    'codebook' | 'orderedStages' | 'interfaceText'
  >,
  owner: CodebookSubject,
  onDelete: (id: string) => void,
) {
  const intl = useAppIntl();
  const [refused, setRefused] = useState(NONE);
  const refusal = (attribute: DeletedAttribute) =>
    dynamicAttributeDeletionRefusal(
      intl,
      {
        codebook: protocol.codebook,
        stages: protocol.orderedStages,
        interfaceText: protocol.interfaceText,
      },
      owner,
      attribute,
    );
  return {
    remove: (attribute: DeletedAttribute) => {
      if (refusal(attribute) === undefined) {
        setRefused(NONE);
        onDelete(attribute.id);
      } else {
        setRefused((current) => new Set([...current, attribute.id]));
      }
    },
    refusalOf: (attribute: DeletedAttribute) =>
      refused.has(attribute.id) ? refusal(attribute) : undefined,
  };
}
