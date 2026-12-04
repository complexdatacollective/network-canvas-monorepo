import { useCallback, useMemo, useState, type ReactNode } from 'react';

import { createDynamicAttributeId } from '@codaco/protocol-validation';

import {
  type CodebookDefinitionSlot,
  CodebookDefinitionSlotContext,
  type DynamicAttributeOwner,
} from '../fields/dynamicText/codebookDefinitionSlot.ts';
import { CreateDynamicAttributeDialog } from '../fields/dynamicText/DynamicAttributeDialog.tsx';
import { DynamicAttributePopover } from '../fields/dynamicText/DynamicAttributePopover.tsx';
import { LabelPopover } from '../fields/dynamicText/LabelPopover.tsx';
import DynamicAttributesSection from './DynamicAttributesSection.tsx';
import LabelSection from './LabelSection.tsx';
import {
  type CodebookDefinitionSections,
  CodebookDefinitionSectionsContext,
} from './labelSectionSlot.ts';

/** The sections of the entity type editor that edit its definitions. */
const DEFINITION_SECTIONS: CodebookDefinitionSections = {
  LabelSection,
  DynamicAttributesSection,
};

/** A dynamic attribute being created from a text's Attribute menu. */
type Creation = Readonly<{
  owner: DynamicAttributeOwner;
  id: string;
  onCreated: (valueName: string) => void;
  open: boolean;
}>;

/**
 * The editors of the codebook's definitions, for everything beneath that
 * cannot import them (see `CodebookDefinitionSlot` and
 * `CodebookDefinitionSections`): the entity type editor's Label and dynamic
 * attributes sections, the popovers that a Label's and a dynamic
 * attribute's pills open, and the dialog that a text's Attribute menu opens
 * to create a dynamic attribute.
 *
 * The dialog is drawn here, so it reads and writes the codebook as it is
 * seen here. The root of the builder (`ProtocolBuilder`) mounts these
 * editors for everything outside a stage editor, where a new dynamic
 * attribute is written at once. A stage editor mounts them again inside its
 * codebook store (`StagedCodebookProvider`), so that a dynamic attribute
 * created from a stage's text is kept with the stage, thrown away with it,
 * and named against the codebook with the stage's other changes.
 */
export function CodebookDefinitionEditors({
  children,
}: Readonly<{ children?: ReactNode }>) {
  const [creation, setCreation] = useState<Creation | null>(null);
  const createDynamicAttribute = useCallback(
    (owner: DynamicAttributeOwner, onCreated: (valueName: string) => void) =>
      setCreation({
        owner,
        id: createDynamicAttributeId(),
        onCreated,
        open: true,
      }),
    [],
  );
  const slot: CodebookDefinitionSlot = useMemo(
    () => ({ createDynamicAttribute, LabelPopover, DynamicAttributePopover }),
    [createDynamicAttribute],
  );
  return (
    <CodebookDefinitionSectionsContext value={DEFINITION_SECTIONS}>
      <CodebookDefinitionSlotContext value={slot}>
        {children}
        {creation !== null && (
          <CreateDynamicAttributeDialog
            key={creation.id}
            open={creation.open}
            owner={creation.owner}
            dynamicAttributeId={creation.id}
            onCreated={creation.onCreated}
            onClose={() =>
              setCreation((current) =>
                current === null ? null : { ...current, open: false },
              )
            }
            onExitComplete={() => setCreation(null)}
          />
        )}
      </CodebookDefinitionSlotContext>
    </CodebookDefinitionSectionsContext>
  );
}
