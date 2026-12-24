import type { ReactNode } from 'react';

import {
  type CodebookDefinitionSlot,
  CodebookDefinitionSlotContext,
} from '../fields/dynamicText/codebookDefinitionSlot.ts';
import DynamicAttributesSection from './DynamicAttributesSection.tsx';
import { LabelDialog } from './LabelDialog.tsx';
import LabelSection from './LabelSection.tsx';
import {
  type CodebookDefinitionSections,
  CodebookDefinitionSectionsContext,
} from './labelSectionSlot.ts';

/** The sections of the codebook's editors that edit an owner's definitions. */
const DEFINITION_SECTIONS: CodebookDefinitionSections = {
  LabelSection,
  DynamicAttributesSection,
};

/** What the pills of the codebook's definitions open in text. */
const DEFINITION_EDITORS: CodebookDefinitionSlot = {
  LabelEditor: LabelDialog,
};

/**
 * The editors of the codebook's definitions, for everything beneath that
 * cannot import them: the Label and the dynamic attributes sections of the
 * editor of a codebook owner (see `CodebookDefinitionSections`), and the
 * dialog that a Label pill in text opens (see `CodebookDefinitionSlot`).
 *
 * The root of the builder (`ProtocolBuilder`) mounts them for everything
 * outside a stage editor. A stage editor mounts them again inside its codebook
 * store (`StagedCodebookProvider`), so that a definition edited from a stage
 * is read with the stage's other changes, kept with the stage, and thrown away
 * with it.
 */
export function CodebookDefinitionEditors({
  children,
}: Readonly<{ children?: ReactNode }>) {
  return (
    <CodebookDefinitionSectionsContext value={DEFINITION_SECTIONS}>
      <CodebookDefinitionSlotContext value={DEFINITION_EDITORS}>
        {children}
      </CodebookDefinitionSlotContext>
    </CodebookDefinitionSectionsContext>
  );
}
