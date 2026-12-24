import { type ComponentType, type ReactNode, useState } from 'react';

import { Button } from '@codaco/fresco-ui/Button';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import type {
  DynamicValueRole,
  DynamicValueSiteContext,
} from '@codaco/protocol-validation';

import type { ValueEditorProps } from '../fields/dynamicText/codebookDefinitionSlot.ts';
import { DynamicTextEnvironmentContext } from '../fields/dynamicText/editorEnvironment.ts';
import { useEditorEnvironment } from '../fields/dynamicText/useEditorEnvironment.ts';
import { ProtocolLocalizationProvider } from '../localization/ProtocolLocalization.tsx';
import { ProtocolBuilder } from '../ProtocolBuilder.tsx';
import { useProtocolContext } from '../state/protocolContext.ts';
import { createInMemoryHost } from '../testing/host/createInMemoryHost.ts';
import {
  fixtureLocalization,
  fixtureProtocolSections,
  fixtureTypeId,
} from '../testing/protocolFixture.ts';

/**
 * What the stories of a node type's Label and of dynamic attributes share:
 * the all-interfaces protocol, written in English (`en-US`), with its Person
 * node type changed by `person`, in a host that keeps nothing.
 */

export const PERSON = fixtureTypeId('node', 'person');
export const KNOWS = fixtureTypeId('edge', 'knows');

const PERSON_SECTION = sectionId({ kind: 'codebookNode', typeId: PERSON });

export function CodebookDefinitionStoryHost({
  person,
  children,
}: Readonly<{
  /** The Person node type, from the fixture's own. */
  person?: (definition: SectionDoc) => SectionDoc;
  children: ReactNode;
}>) {
  const [host] = useState(() => {
    const sections = fixtureProtocolSections();
    const stored = sections[PERSON_SECTION] ?? {};
    return createInMemoryHost({
      sections: {
        ...sections,
        [PERSON_SECTION]: person === undefined ? stored : person(stored),
      },
    });
  });
  return (
    <DialogProvider>
      <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
        <ProtocolLocalizationProvider localization={fixtureLocalization()}>
          <div className="p-8">{children}</div>
        </ProtocolLocalizationProvider>
      </ProtocolBuilder>
    </DialogProvider>
  );
}

/** The Person node type as the codebook stores it now. */
function StoredPerson() {
  const { codebook } = useProtocolContext();
  const person = codebook.node?.[PERSON];
  return (
    <output data-testid="stored" className="mt-4 block font-mono text-xs">
      {JSON.stringify({
        label: person?.label,
        dynamicAttributes: person?.dynamicAttributes,
        conditions: person?.conditions,
      })}
    </output>
  );
}

/**
 * A pill of the text of a stage about the entities `roles` (of the types
 * that `types` gives), which opens `Editor` for `valueName`, as the text
 * editor does; and whether “Remove from this wording” took it out. In text
 * that is `readOnly`, as the text editor does, the pill opens its editor
 * and offers no “Remove from this wording”.
 */
export function PillHarness({
  roles,
  types,
  valueName,
  Editor,
  readOnly = false,
}: Readonly<{
  roles: readonly DynamicValueRole[];
  types: Readonly<Partial<Record<DynamicValueRole, string>>>;
  valueName: string;
  Editor: ComponentType<ValueEditorProps>;
  readOnly?: boolean;
}>) {
  const { codebook } = useProtocolContext();
  const context: DynamicValueSiteContext = {
    roles: new Set(roles),
    entityTypeOf: (role) => types[role],
    dynamicAttributesFor: (role) => {
      const type = types[role];
      if (type === undefined) return undefined;
      return role === 'edge'
        ? codebook.edge?.[type]?.dynamicAttributes
        : codebook.node?.[type]?.dynamicAttributes;
    },
    variablesFor: (role) => {
      const type = types[role];
      if (type === undefined) return undefined;
      return role === 'edge'
        ? codebook.edge?.[type]?.variables
        : codebook.node?.[type]?.variables;
    },
  };
  const { environment } = useEditorEnvironment({
    site: { context },
    locale: 'en-US',
    readOnly,
  });
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  // As the text editor does, each opening starts afresh.
  const [opening, setOpening] = useState(0);
  const [removed, setRemoved] = useState(false);
  return (
    <DynamicTextEnvironmentContext value={environment}>
      <Button
        ref={setAnchor}
        data-testid="pill"
        onClick={() => {
          setOpen(true);
          setOpening((count) => count + 1);
        }}
      >
        {environment.naming.pillFor(valueName).name}
      </Button>
      {opening > 0 && (
        <Editor
          key={opening}
          anchor={anchor}
          open={open}
          onOpenChange={setOpen}
          valueName={valueName}
          {...(!readOnly && { onRemove: () => setRemoved(true) })}
        />
      )}
      <output data-testid="removed" className="ms-4">
        {removed ? 'removed' : 'kept'}
      </output>
      <StoredPerson />
    </DynamicTextEnvironmentContext>
  );
}
