import { Plus } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import Section from '@codaco/fresco-ui/Section';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import { protocolAuthoringLinks } from '../interfaces/documentation.ts';
import type { DynamicAttributeResult } from '../localization/useCodebookDynamicAttributes.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import { codebookWithOwner, recordOf } from './codebookOwners.ts';
import { dynamicAttributeEntries } from './components/DynamicAttributeList.tsx';
import { DynamicAttributeEditor } from './dynamicAttributes/DynamicAttributeEditor.tsx';
import { DynamicAttributeRow } from './dynamicAttributes/DynamicAttributeRow.tsx';
import { useDynamicAttributeDeletion } from './dynamicAttributes/useDynamicAttributeDeletion.ts';
import type { CodebookEntityDraft } from './editing.ts';
import type { CodebookDefinitionSectionProps } from './labelSectionSlot.ts';
import { useStageUnderEdit } from './useStageUnderEdit.ts';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.dynamicAttributesSection.title',
    defaultMessage: 'Dynamic attributes',
    description:
      'Heading of the section of the editor of a node type, an edge type, the participant or the interview that lists its dynamic attributes: attributes whose values are calculated from other values during the interview.',
  },
  description: {
    id: 'protocolBuilder.dynamicAttributesSection.introduction',
    defaultMessage:
      'The value of a dynamic attribute is calculated from other attributes, and is updated during the interview when they change. It can be calculated by a function, and it can depend on rules. For more information, see the <docs>documentation article about dynamic attributes</docs>.',
    description:
      'Explains the dynamic attributes section of a node type, an edge type, the participant or the interview in the codebook. The docs tag wraps the link text that opens the documentation article about dynamic attributes in a new tab.',
  },
  none: {
    id: 'protocolBuilder.dynamicAttributesSection.none',
    defaultMessage: 'There are no dynamic attributes.',
    description:
      'Shown in place of the list of dynamic attributes when there are none.',
  },
  create: {
    id: 'protocolBuilder.dynamicAttributesSection.create',
    defaultMessage: 'Create dynamic attribute',
    description:
      'Button under the list of dynamic attributes of a node type, an edge type, the participant or the interview. It opens the dialog that creates one.',
  },
  edit: {
    id: 'protocolBuilder.dynamicAttributesSection.edit',
    defaultMessage: 'Edit',
    description:
      'Button beside one dynamic attribute in the list, which opens the dialog that changes it.',
  },
  delete: {
    id: 'protocolBuilder.dynamicAttributesSection.delete',
    defaultMessage: 'Delete',
    description:
      'Button beside one dynamic attribute in the list, which deletes it.',
  },
});

/** The link to the documentation article about dynamic attributes. */
const descriptionTags = {
  docs: (chunks: ReactNode) => (
    <NativeLink
      key="docs"
      href={protocolAuthoringLinks.dynamicAttributes}
      target="_blank"
      rel="noopener noreferrer"
    >
      {chunks}
    </NativeLink>
  ),
};

/** The owner without its dynamic attribute `id`. */
const withoutDynamicAttribute = (
  draft: CodebookEntityDraft,
  id: string,
): CodebookEntityDraft => {
  const { [id]: _removed, ...rest } = recordOf(draft.dynamicAttributes);
  return { ...draft, dynamicAttributes: rest };
};

/** The owner with the dynamic attribute `id`, and what its value reads. */
const withDynamicAttribute = (
  draft: CodebookEntityDraft,
  id: string,
  { attribute, conditions, functions }: DynamicAttributeResult,
): CodebookEntityDraft => ({
  ...draft,
  dynamicAttributes: { ...recordOf(draft.dynamicAttributes), [id]: attribute },
  conditions: { ...recordOf(draft.conditions), ...conditions },
  functions: { ...recordOf(draft.functions), ...functions },
});

/** One opening of the editor of a dynamic attribute; a new one has no id. */
type Editing = Readonly<{
  opening: number;
  open: boolean;
  id: string | undefined;
}>;

/**
 * The dynamic attributes of a node type, an edge type, the participant or the
 * interview, by name, in the editor of their owner: each with what its value
 * is, created and changed in a dialog (`DynamicAttributeEditor`), and deleted
 * unless something uses it (`dynamicAttributeUses`). Every change is part of
 * the editor's draft, saved with the owner. Opened to one of them (`focus`),
 * the list is scrolled to it, and its Edit button has the focus.
 */
export default function DynamicAttributesSection({
  subject,
  draft,
  onDraftChange,
  disabled,
  focus,
}: CodebookDefinitionSectionProps) {
  const intl = useAppIntl();
  const { codebook, interfaceText } = useProtocolContext();
  const { searchedStages } = useStageUnderEdit();
  const stages = useMemo(() => searchedStages(), [searchedStages]);
  const edited = useMemo(
    () => codebookWithOwner(codebook, subject, draft),
    [codebook, subject, draft],
  );
  const dynamicAttributes = dynamicAttributeEntries(draft, intl.locale);
  const [editing, setEditing] = useState<Editing>();
  const open = (id?: string) =>
    setEditing((current) => ({
      opening: (current?.opening ?? 0) + 1,
      open: true,
      id,
    }));

  // Taken once, as the editor opens.
  const [openedTo] = useState(focus);
  const openedRow = useRef<HTMLLIElement>(null);
  useEffect(() => {
    openedRow.current?.scrollIntoView({ block: 'center' });
    openedRow.current?.querySelector('button')?.focus();
  }, []);

  const { remove, refusalOf } = useDynamicAttributeDeletion(
    { codebook: edited, stages, interfaceText },
    subject,
    (id) => onDraftChange((current) => withoutDynamicAttribute(current, id)),
  );

  return (
    <Section
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(messages.description, descriptionTags)}
    >
      {dynamicAttributes.length === 0 ? (
        <Paragraph emphasis="muted">
          {intl.formatMessage(messages.none)}
        </Paragraph>
      ) : (
        // The name is for a screen reader, which stays English.
        <ul aria-label="Dynamic attributes">
          {dynamicAttributes.map((attribute) => {
            const { id, name } = attribute;
            const refusal = refusalOf(attribute);
            return (
              <li
                key={id}
                className="mb-2 last:mb-0"
                ref={id === openedTo ? openedRow : undefined}
              >
                <DynamicAttributeRow
                  attribute={attribute}
                  owner={subject}
                  codebook={edited}
                  actions={
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        variant="text"
                        disabled={disabled}
                        aria-label={`Edit dynamic attribute ${name}`}
                        onClick={() => open(id)}
                      >
                        {intl.formatMessage(messages.edit)}
                      </Button>
                      <Button
                        type="button"
                        variant="text"
                        color="destructive"
                        disabled={disabled}
                        aria-label={`Delete dynamic attribute ${name}`}
                        onClick={() => remove(attribute)}
                      >
                        {intl.formatMessage(messages.delete)}
                      </Button>
                    </div>
                  }
                />
                {refusal !== undefined && (
                  <p className="text-destructive mt-1 text-sm" role="alert">
                    {refusal}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Button
        type="button"
        color="primary"
        icon={<Plus aria-hidden />}
        className="mt-4"
        disabled={disabled}
        onClick={() => open()}
      >
        {intl.formatMessage(messages.create)}
      </Button>
      {editing !== undefined && (
        <DynamicAttributeEditor
          key={editing.opening}
          open={editing.open}
          onClose={() =>
            setEditing((current) =>
              current === undefined ? current : { ...current, open: false },
            )
          }
          codebook={edited}
          owner={subject}
          attributeId={editing.id}
          onSave={(id, result) =>
            onDraftChange((current) =>
              withDynamicAttribute(current, id, result),
            )
          }
        />
      )}
    </Section>
  );
}
