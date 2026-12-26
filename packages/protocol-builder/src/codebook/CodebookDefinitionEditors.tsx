import { type ReactNode, useMemo, useState } from 'react';

import {
  type CodebookDefinitionSlot,
  CodebookDefinitionSlotContext,
} from '../fields/dynamicText/codebookDefinitionSlot.ts';
import type { CodebookSubject } from '../protocol-context.ts';
import {
  type CodebookDefinitionSections,
  CodebookDefinitionSectionsContext,
} from './codebookDefinitionSections.ts';
import { AttributePillDialog } from './dynamicAttributes/AttributePillDialog.tsx';
import { StoredAttributeEditor } from './dynamicAttributes/StoredAttributeEditor.tsx';
import DynamicAttributesSection from './DynamicAttributesSection.tsx';
import { LabelDialog } from './LabelDialog.tsx';
import LabelSection from './LabelSection.tsx';

/** The sections of the codebook's editors that edit an owner's definitions. */
const DEFINITION_SECTIONS: CodebookDefinitionSections = {
  LabelSection,
  DynamicAttributesSection,
};

/** One opening of the editor that creates a dynamic attribute. */
type Creation = Readonly<{
  opening: number;
  open: boolean;
  owner: CodebookSubject;
  onCreated: (id: string) => void;
}>;

/**
 * The editors of the codebook's definitions, for everything beneath that
 * cannot import them: the Label and the dynamic attributes sections of the
 * editor of a codebook owner (see `CodebookDefinitionSections`), the dialogs
 * that the pills of a Label and of a dynamic attribute in text open, and the
 * one that creates a dynamic attribute from text (see `CodebookDefinitionSlot`).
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
  const [creation, setCreation] = useState<Creation>();
  const slot = useMemo(
    (): CodebookDefinitionSlot => ({
      LabelEditor: LabelDialog,
      DynamicAttributeEditor: AttributePillDialog,
      createDynamicAttribute: (owner, onCreated) =>
        setCreation((current) => ({
          opening: (current?.opening ?? 0) + 1,
          open: true,
          owner,
          onCreated,
        })),
    }),
    [],
  );
  return (
    <CodebookDefinitionSectionsContext value={DEFINITION_SECTIONS}>
      <CodebookDefinitionSlotContext value={slot}>
        {children}
        {creation !== undefined && (
          <StoredAttributeEditor
            key={creation.opening}
            open={creation.open}
            onClose={() =>
              setCreation((current) =>
                current === undefined ? current : { ...current, open: false },
              )
            }
            owner={creation.owner}
            onSaved={creation.onCreated}
          />
        )}
      </CodebookDefinitionSlotContext>
    </CodebookDefinitionSectionsContext>
  );
}
