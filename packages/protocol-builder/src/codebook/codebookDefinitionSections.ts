import { type ComponentType, createContext, useContext } from 'react';

import type { CodebookSubject } from '../protocol-context.ts';
import type { CodebookEntityDraft } from './editing.ts';

/**
 * What a section of the editor of a codebook owner that edits its definitions
 * is given: the owner, the editor's draft of it, and how to change the draft
 * (given the draft as it is at the moment of the change, so that changes made
 * one after another before the next render all count).
 */
export type CodebookDefinitionSectionProps<
  S extends CodebookSubject = CodebookSubject,
> = Readonly<{
  subject: S;
  draft: CodebookEntityDraft;
  onDraftChange: (
    update: (draft: CodebookEntityDraft) => CodebookEntityDraft,
  ) => void;
  disabled: boolean;
  /**
   * The definition that the editor was opened to: `'label'` for a node type's
   * Label, or the id of a dynamic attribute.
   */
  focus?: string;
}>;

/**
 * The sections of the editor of a codebook owner that edit its definitions:
 * the Label of a node type, and the dynamic attributes of a node type, an edge
 * type, the participant or the interview. Handed down rather than imported by
 * the editor.
 *
 * They contain rules, a rule names an entity type, and the picker
 * that names one can open the entity type editor to create it: imported
 * directly, the editor and these sections would each depend on the other.
 * So the root of the builder (`ProtocolBuilder`), which nothing here
 * imports, supplies them, and the editor shows each only where it is
 * supplied.
 */
export type CodebookDefinitionSections = Readonly<{
  LabelSection?: ComponentType<
    CodebookDefinitionSectionProps<Extract<CodebookSubject, { entity: 'node' }>>
  >;
  DynamicAttributesSection?: ComponentType<CodebookDefinitionSectionProps>;
}>;

const NO_SECTIONS: CodebookDefinitionSections = Object.freeze({});

export const CodebookDefinitionSectionsContext =
  createContext<CodebookDefinitionSections>(NO_SECTIONS);

export const useCodebookDefinitionSections = (): CodebookDefinitionSections =>
  useContext(CodebookDefinitionSectionsContext);
