import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import Section from '@codaco/fresco-ui/Section';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import { protocolAuthoringLinks } from '../interfaces/documentation.ts';
import type { CodebookSubject } from '../protocol-context.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import {
  codebookWithOwner,
  entryOf,
  isSameOwner,
  recordOf,
} from './codebookOwners.ts';
import { dynamicAttributeEntries } from './components/DynamicAttributeList.tsx';
import { DynamicAttributeRow } from './dynamicAttributes/DynamicAttributeRow.tsx';
import {
  type DynamicAttributeUse,
  dynamicAttributeUses,
} from './dynamicAttributeUses.ts';
import type { CodebookEntityDraft } from './editing.ts';
import type { CodebookDefinitionSectionProps } from './labelSectionSlot.ts';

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
  delete: {
    id: 'protocolBuilder.dynamicAttributesSection.delete',
    defaultMessage: 'Delete',
    description:
      'Button beside one dynamic attribute in the list, which deletes it.',
  },
  inUse: {
    id: 'protocolBuilder.dynamicAttributesSection.cannotDelete',
    defaultMessage:
      '“{name}” cannot be deleted, because it is used by {places}. Remove it from there first.',
    description:
      'Shown beside a dynamic attribute when the researcher tries to delete it while something still uses it. name is the dynamic attribute’s name. places is a list of what uses it, such as: the stage “Who knows whom”, the label of this node type, and the dynamic attribute “Nickname”.',
  },
  inStage: {
    id: 'protocolBuilder.dynamicAttributesSection.inStage',
    defaultMessage: 'the stage “{name}”',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why it cannot be deleted. name is the name of a stage, one screen of the interview.',
  },
  inInterfaceText: {
    id: 'protocolBuilder.dynamicAttributesSection.inInterfaceText',
    defaultMessage: 'the built-in wording of the protocol',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why it cannot be deleted: the wording of buttons and messages that Network Canvas supplies and that the researcher can change for the whole protocol.',
  },
  inLabel: {
    id: 'protocolBuilder.dynamicAttributesSection.inLabel',
    defaultMessage: 'the label of this node type',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why it cannot be deleted: the label of the node type that it belongs to.',
  },
  inOtherLabel: {
    id: 'protocolBuilder.dynamicAttributesSection.inOtherLabel',
    defaultMessage: 'the label of the node type “{type}”',
    description:
      'One of the places that use a dynamic attribute of the interview, in the sentence that says why it cannot be deleted: the label of a node type. type is the name of the node type.',
  },
  inDynamicAttribute: {
    id: 'protocolBuilder.dynamicAttributesSection.inDynamicAttribute',
    defaultMessage: 'the dynamic attribute “{name}”',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why it cannot be deleted: another dynamic attribute of the same node type, edge type, participant or interview. name is that dynamic attribute’s name.',
  },
  inOtherDynamicAttribute: {
    id: 'protocolBuilder.dynamicAttributesSection.inOtherDynamicAttribute',
    defaultMessage:
      '{entity, select, node {the dynamic attribute “{name}” of the node type “{type}”} edge {the dynamic attribute “{name}” of the edge type “{type}”} ego {the dynamic attribute “{name}” of the participant} other {the dynamic attribute “{name}” of the interview}}',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why it cannot be deleted: a dynamic attribute of something else in the codebook. entity is node, edge, ego (the participant) or interview. name is that dynamic attribute’s name; type is the name of the node or edge type.',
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

/** One place that uses a dynamic attribute of `owner`, in words. */
const placeText = (
  intl: IntlShape,
  use: DynamicAttributeUse,
  owner: CodebookSubject,
  typeName: (subject: CodebookSubject) => string,
): string => {
  switch (use.kind) {
    case 'stage':
      return intl.formatMessage(messages.inStage, { name: use.label });
    case 'interfaceText':
      return intl.formatMessage(messages.inInterfaceText);
    case 'label':
      return isSameOwner(owner, { entity: 'node', type: use.type })
        ? intl.formatMessage(messages.inLabel)
        : intl.formatMessage(messages.inOtherLabel, { type: use.name });
    case 'dynamicAttribute':
      return isSameOwner(owner, use.owner)
        ? intl.formatMessage(messages.inDynamicAttribute, { name: use.name })
        : intl.formatMessage(messages.inOtherDynamicAttribute, {
            entity: use.owner.entity,
            name: use.name,
            type: typeName(use.owner),
          });
  }
  return use satisfies never;
};

/**
 * The dynamic attributes of a node type, an edge type, the participant or the
 * interview, by name, in the editor of their owner: each with what its value
 * is, and deleted unless something uses it (`dynamicAttributeUses`). A
 * deletion is part of the editor's draft, saved with the owner. Opened to one
 * of them (`focus`), the list is scrolled to it, and its button has the focus.
 */
export default function DynamicAttributesSection({
  subject,
  draft,
  onDraftChange,
  disabled,
  focus,
}: CodebookDefinitionSectionProps) {
  const intl = useAppIntl();
  const { codebook, orderedStages, interfaceText } = useProtocolContext();
  const [refusals, setRefusals] = useState<Readonly<Record<string, string>>>(
    {},
  );
  const edited = useMemo(
    () => codebookWithOwner(codebook, subject, draft),
    [codebook, subject, draft],
  );
  const dynamicAttributes = dynamicAttributeEntries(draft, intl.locale);

  // Taken once, as the editor opens.
  const [openedTo] = useState(focus);
  const openedRow = useRef<HTMLLIElement>(null);
  useEffect(() => {
    openedRow.current?.scrollIntoView({ block: 'center' });
    openedRow.current?.querySelector('button')?.focus();
  }, []);

  const remove = (id: string, name: string) => {
    const places =
      dynamicAttributeUses({
        codebook: edited,
        stages: orderedStages,
        interfaceText,
      }).get(id) ?? [];
    if (places.length > 0) {
      const typeName = (owner: CodebookSubject) =>
        'type' in owner
          ? (entryOf<{ name: string }>(edited[owner.entity], owner.type)
              ?.name ?? '')
          : '';
      const named = places.map((use) =>
        placeText(intl, use, subject, typeName),
      );
      setRefusals((current) => ({
        ...current,
        [id]: intl.formatMessage(messages.inUse, {
          name,
          places: intl.formatList(named, { type: 'conjunction' }),
        }),
      }));
      return;
    }
    // What was said of another may no longer be true.
    setRefusals({});
    onDraftChange((current) => withoutDynamicAttribute(current, id));
  };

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
                    <Button
                      type="button"
                      variant="text"
                      color="destructive"
                      disabled={disabled}
                      aria-label={`Delete dynamic attribute ${name}`}
                      onClick={() => remove(id, name)}
                    >
                      {intl.formatMessage(messages.delete)}
                    </Button>
                  }
                />
                {refusals[id] !== undefined && (
                  <p className="text-destructive mt-1 text-sm" role="alert">
                    {refusals[id]}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
