import { type ComponentType, createContext, useContext } from 'react';

import type { CodebookSubject } from '../protocol-context.ts';
import type { CodebookEntityDraft } from './editing.ts';

/**
 * What a section of the entity type editor that edits the type's
 * definitions is given: the type, the editor's draft of it, and how to
 * change the draft (given the draft as it is at the moment of the change,
 * so that changes made one after another before the next render all count).
 */
export type CodebookDefinitionSectionProps = Readonly<{
  subject: CodebookSubject;
  draft: CodebookEntityDraft;
  onDraftChange: (
    update: (draft: CodebookEntityDraft) => CodebookEntityDraft,
  ) => void;
  disabled: boolean;
  /**
   * The definition that the editor was opened to: `LABEL_DEFINITION_KEY`
   * for a node type's Label, whose section then starts switched on, or the
   * id of a dynamic attribute, whose dialog opens with the editor.
   */
  focus?: string;
  /**
   * The DOM id of the section, so that the editor's dialog can find it, for
   * example to start with focus in the Label's editor.
   */
  id?: string;
}>;

/**
 * The sections of the entity type editor that edit the type's definitions:
 * a node type's Label, and the dynamic attributes of a node type, an edge
 * type or the participant. Handed down rather than imported by the editor.
 *
 * Their text has inline logic, a rule names an entity type, and the picker
 * that names one can open the entity type editor to create it: imported
 * directly, the editor and these sections would each depend on the other.
 * So the root of the builder (`ProtocolBuilder`), which nothing here
 * imports, supplies them, and the editor shows each only where it is
 * supplied.
 */
export type CodebookDefinitionSections = Readonly<{
  LabelSection?: ComponentType<CodebookDefinitionSectionProps>;
  DynamicAttributesSection?: ComponentType<CodebookDefinitionSectionProps>;
}>;

const NO_SECTIONS: CodebookDefinitionSections = Object.freeze({});

export const CodebookDefinitionSectionsContext =
  createContext<CodebookDefinitionSections>(NO_SECTIONS);

export const useCodebookDefinitionSections = (): CodebookDefinitionSections =>
  useContext(CodebookDefinitionSectionsContext);
