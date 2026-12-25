import { useCallback, useMemo } from 'react';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import type {
  CodebookDynamicAttribute,
  Label,
} from '@codaco/protocol-validation';
import { normalizeCodebookName } from '@codaco/shared-consts';

import {
  ownerWithDefinitions,
  ownerWithDynamicAttribute,
} from '../codebook/codebookOwners.ts';
import {
  documentWithEntityProperties,
  entityDocumentAsSaved,
} from '../codebook/editing.ts';
import {
  type CodebookWriteOutcome,
  useCodebookSectionWrite,
} from '../codebook/writes.ts';
import type { TextDefinitions } from '../fields/dynamicText/editorEnvironment.ts';
import type { CodebookSubject } from '../protocol-context.ts';
import { useProtocolLocalization } from './ProtocolLocalization.tsx';

/**
 * A dynamic attribute to be saved, with the conditions and functions that its
 * value reads, which its owner declares beside it.
 */
export type DynamicAttributeResult = Readonly<{
  attribute: CodebookDynamicAttribute;
}> &
  TextDefinitions;

/**
 * A dynamic attribute as it is stored: its name normalized, and its
 * description without surrounding space, left out when it is empty.
 */
export const dynamicAttributeAsSaved = ({
  description,
  ...attribute
}: CodebookDynamicAttribute): CodebookDynamicAttribute => {
  const described = description?.trim() ?? '';
  return {
    ...attribute,
    name: normalizeCodebookName(attribute.name),
    ...(described !== '' && { description: described }),
  };
};

export type CodebookDynamicAttributeWrites = Readonly<{
  /**
   * Writes the dynamic attribute `id` of `owner` (creating it, when the owner
   * has none with that id), with the conditions and functions that it reads.
   * The first of the interview's creates the interview's section.
   */
  saveDynamicAttribute: (
    owner: CodebookSubject,
    id: string,
    result: DynamicAttributeResult,
  ) => Promise<CodebookWriteOutcome>;
  /**
   * Writes the Label of the node type `type`, with the conditions and
   * functions that it reads.
   */
  saveLabel: (
    type: string,
    label: Label,
    definitions: TextDefinitions,
  ) => Promise<CodebookWriteOutcome>;
}>;

/**
 * The codebook writes of the editors of a codebook owner's definitions that
 * are opened outside the owner's own editor, such as from a pill in text. Each
 * write is laid over the section as the host holds it when the lock is
 * taken, adds the conditions and functions that the definition reads, and
 * leaves out those that nothing reads any more (`entityDocumentAsSaved`).
 *
 * Inside a stage editor each write is kept with the stage (see
 * `StagedCodebookStore`): Save stage writes it with the stage, and Cancel
 * throws it away. Elsewhere it is written at once.
 */
export function useCodebookDynamicAttributes(): CodebookDynamicAttributeWrites {
  const write = useCodebookSectionWrite();
  const localization = useProtocolLocalization();

  /** Writes the owner as `change` makes it of the document as it is stored. */
  const writeOwner = useCallback(
    (
      subject: CodebookSubject,
      change: (document: Readonly<SectionDoc>) => SectionDoc,
    ) =>
      write(subject, (authoritativeDocument) => {
        const saved = entityDocumentAsSaved(
          change(authoritativeDocument),
          localization,
        );
        return documentWithEntityProperties({
          subject,
          authoritativeDocument,
          draft: saved.document,
          unsetProperties: saved.unsetProperties,
        });
      }),
    [localization, write],
  );

  const saveDynamicAttribute = useCallback(
    (owner: CodebookSubject, id: string, result: DynamicAttributeResult) =>
      writeOwner(owner, (document) =>
        ownerWithDynamicAttribute(document, id, {
          ...result,
          attribute: dynamicAttributeAsSaved(result.attribute),
        }),
      ),
    [writeOwner],
  );

  const saveLabel = useCallback(
    (type: string, label: Label, definitions: TextDefinitions) =>
      writeOwner({ entity: 'node', type }, (document) =>
        ownerWithDefinitions({ ...document, label }, definitions),
      ),
    [writeOwner],
  );

  return useMemo(
    () => ({ saveDynamicAttribute, saveLabel }),
    [saveDynamicAttribute, saveLabel],
  );
}
