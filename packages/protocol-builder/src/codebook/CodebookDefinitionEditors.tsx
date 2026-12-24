import type { ReactNode } from 'react';

import DynamicAttributesSection from './DynamicAttributesSection.tsx';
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

/**
 * The editors of the codebook's definitions, for everything beneath that
 * cannot import them (see `CodebookDefinitionSections`): the Label and the
 * dynamic attributes sections of the editor of a codebook owner.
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
      {children}
    </CodebookDefinitionSectionsContext>
  );
}
