import { useCallback, useMemo } from 'react';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import type { Label, LocalizedString } from '@codaco/protocol-validation';
import { normalizeCodebookName } from '@codaco/shared-consts';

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
 * A dynamic attribute as it is written: its name, its description, if it has
 * one, and its text.
 */
export type DynamicAttributeDraft = Readonly<{
  name: string;
  description?: string;
  text: LocalizedString;
}>;

/**
 * A dynamic attribute as it is stored: its name normalized, and its
 * description without surrounding space, left out when it is empty.
 */
export const dynamicAttributeAsSaved = ({
  name,
  description,
  text,
}: DynamicAttributeDraft): DynamicAttributeDraft => {
  const described = description?.trim() ?? '';
  return {
    name: normalizeCodebookName(name),
    ...(described !== '' && { description: described }),
    text,
  };
};

export type CodebookDynamicAttributeWrites = Readonly<{
  /**
   * Writes the dynamic attribute `id` of `subject` (creating it, when the
   * entity type has none with that id), with the conditions and functions
   * that its text reads.
   */
  saveDynamicAttribute: (
    subject: CodebookSubject,
    id: string,
    dynamicAttribute: DynamicAttributeDraft,
    definitions: TextDefinitions,
  ) => Promise<CodebookWriteOutcome>;
  /**
   * Writes the Label of the node type `type`: `'default'`, or the
   * researcher's own text with the conditions and functions that it reads.
   */
  saveLabel: (
    type: string,
    label: Label,
    definitions: TextDefinitions,
  ) => Promise<CodebookWriteOutcome>;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const recordOf = (value: unknown): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : {};

/**
 * The codebook writes of the editors of a codebook entity type's
 * definitions that are opened outside the entity type's own editor: the
 * dialog that creates a dynamic attribute from a text's Attribute menu, and
 * the popovers that a Label's or a dynamic attribute's pill opens. Each
 * write is laid over the section as the host holds it when the lock is
 * taken, adds the conditions and functions that the text reads, and leaves
 * out those that nothing reads any more (`entityDocumentAsSaved`).
 *
 * Inside a stage editor each write is kept with the stage (see
 * `StagedCodebookStore`): Save stage writes it with the stage, and Cancel
 * throws it away. Elsewhere it is written at once.
 */
export function useCodebookDynamicAttributes(): CodebookDynamicAttributeWrites {
  const write = useCodebookSectionWrite();
  const localization = useProtocolLocalization();

  const writeDefinition = useCallback(
    (
      subject: CodebookSubject,
      patch: (document: SectionDoc) => SectionDoc,
      definitions: TextDefinitions,
    ) =>
      write(subject, (authoritativeDocument) => {
        const next: SectionDoc = {
          ...patch(authoritativeDocument),
          // A collaborator's conditions and functions stay beside these.
          conditions: {
            ...recordOf(authoritativeDocument.conditions),
            ...definitions.conditions,
          },
          functions: {
            ...recordOf(authoritativeDocument.functions),
            ...definitions.functions,
          },
        };
        const saved = entityDocumentAsSaved(next, localization);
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
    (
      subject: CodebookSubject,
      id: string,
      dynamicAttribute: DynamicAttributeDraft,
      definitions: TextDefinitions,
    ) =>
      writeDefinition(
        subject,
        (document) => ({
          ...document,
          dynamicAttributes: {
            ...recordOf(document.dynamicAttributes),
            [id]: dynamicAttributeAsSaved(dynamicAttribute),
          },
        }),
        definitions,
      ),
    [writeDefinition],
  );

  const saveLabel = useCallback(
    (type: string, label: Label, definitions: TextDefinitions) =>
      writeDefinition(
        { entity: 'node', type },
        (document) => ({ ...document, label }),
        definitions,
      ),
    [writeDefinition],
  );

  return useMemo(
    () => ({ saveDynamicAttribute, saveLabel }),
    [saveDynamicAttribute, saveLabel],
  );
}
