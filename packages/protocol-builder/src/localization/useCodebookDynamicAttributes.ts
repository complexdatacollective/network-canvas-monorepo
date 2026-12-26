import { useCallback, useMemo } from 'react';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import type {
  CodebookDynamicAttribute,
  Label,
} from '@codaco/protocol-validation';

import {
  ownerWithDefinitions,
  ownerWithDynamicAttribute,
  ownerWithoutDynamicAttribute,
} from '../codebook/codebookOwners.ts';
import {
  documentWithEntityProperties,
  entityDocumentAsSaved,
  entityPropertiesAbsentFrom,
} from '../codebook/editing.ts';
import {
  type CodebookWriteOutcome,
  useCodebookSectionWrite,
} from '../codebook/writes.ts';
import type { TextDefinitions } from '../fields/dynamicText/editorEnvironment.ts';
import type { CodebookSubject } from '../protocol-context.ts';
import { useProtocolLocalization } from './ProtocolLocalization.tsx';

/**
 * A dynamic attribute as it is to be stored, with the conditions and functions that its
 * value reads, which its owner declares beside it.
 */
export type DynamicAttributeResult = Readonly<{
  attribute: CodebookDynamicAttribute;
}> &
  TextDefinitions;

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
   * Deletes the dynamic attribute `id` of `owner`. What uses the attribute is
   * not looked for here.
   */
  deleteDynamicAttribute: (
    owner: CodebookSubject,
    id: string,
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
          draft: saved,
          unsetProperties: entityPropertiesAbsentFrom(saved),
        });
      }),
    [localization, write],
  );

  const saveDynamicAttribute = useCallback(
    (owner: CodebookSubject, id: string, result: DynamicAttributeResult) =>
      writeOwner(owner, (document) =>
        ownerWithDynamicAttribute(document, id, result),
      ),
    [writeOwner],
  );

  const deleteDynamicAttribute = useCallback(
    (owner: CodebookSubject, id: string) =>
      writeOwner(owner, (document) =>
        ownerWithoutDynamicAttribute(document, id),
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
    () => ({ saveDynamicAttribute, deleteDynamicAttribute, saveLabel }),
    [saveDynamicAttribute, deleteDynamicAttribute, saveLabel],
  );
}
