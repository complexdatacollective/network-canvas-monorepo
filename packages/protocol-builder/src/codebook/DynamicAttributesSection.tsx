import { Plus } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import Section from '@codaco/fresco-ui/Section';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  createDynamicAttributeId,
  definitionKeysIn,
  dynamicAttributeValueNames,
  dynamicValueReferencesIn,
  LABEL_DEFINITION_KEY,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import {
  DynamicAttributeDialog,
  dynamicAttributeOf,
} from '../fields/dynamicText/DynamicAttributeDialog.tsx';
import { protocolAuthoringLinks } from '../interfaces/documentation.ts';
import type { CodebookSubject } from '../protocol-context.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import { nodeLabelNameMessages } from './components/DynamicAttributeList.tsx';
import type { CodebookEntityDraft } from './editing.ts';
import type { CodebookDefinitionSectionProps } from './labelSectionSlot.ts';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.dynamicAttributesSection.title',
    defaultMessage: 'Dynamic attributes',
    description:
      'Heading of the section of the node type, edge type or participant editor that lists its dynamic attributes: values, such as a name or a short phrase, that the codebook defines and that can be shown in the text of any stage.',
  },
  description: {
    id: 'protocolBuilder.dynamicAttributesSection.description',
    defaultMessage:
      '{entity, select, node {Values that every node of this type has, which the text of any stage can show. Each value is shown in the same way in every sentence that includes it, so use a dynamic attribute for a value such as a name or a short phrase, not for wording that must fit the grammar of one sentence.} edge {Values that every edge of this type has, which the text of any stage can show. Each value is shown in the same way in every sentence that includes it, so use a dynamic attribute for a value such as a name or a short phrase, not for wording that must fit the grammar of one sentence.} other {Values that the participant has, which the text of any stage can show. Each value is shown in the same way in every sentence that includes it, so use a dynamic attribute for a value such as a name or a short phrase, not for wording that must fit the grammar of one sentence.}} For more information, see the <docs>documentation article about dynamic attributes</docs>.',
    description:
      'Explains the dynamic attributes section. entity is node, edge or ego (the participant, the person being interviewed). A stage is one screen of the interview. The docs tag wraps the link text that opens the documentation article about dynamic attributes in a new tab.',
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
      'Button that opens the dialog that creates a dynamic attribute.',
  },
  edit: {
    id: 'protocolBuilder.dynamicAttributesSection.edit',
    defaultMessage: 'Edit',
    description:
      'Button beside one dynamic attribute in the list, which opens a dialog where its name and value can be changed.',
  },
  delete: {
    id: 'protocolBuilder.dynamicAttributesSection.delete',
    defaultMessage: 'Delete',
    description:
      'Button beside one dynamic attribute in the list, which deletes it.',
  },
  inUse: {
    id: 'protocolBuilder.dynamicAttributesSection.inUse',
    defaultMessage:
      '“{name}” cannot be deleted, because it is shown by {places}. Remove it from there first.',
    description:
      'Shown beside a dynamic attribute when the researcher tries to delete it while text still shows it. name is the dynamic attribute’s name. places is a list of where it is shown, such as: the stage “Who knows whom”, the Label, and the dynamic attribute “Nickname”.',
  },
  inStage: {
    id: 'protocolBuilder.dynamicAttributesSection.inStage',
    defaultMessage: 'the stage “{name}”',
    description:
      'One of the places that show a dynamic attribute, in the sentence that says why it cannot be deleted. name is the name of a stage, one screen of the interview.',
  },
  inLabel: {
    id: 'protocolBuilder.dynamicAttributesSection.inLabel',
    defaultMessage: 'the Label of this node type',
    description:
      'One of the places that show a dynamic attribute, in the sentence that says why it cannot be deleted: the Label of the node type that it belongs to.',
  },
  inDynamicAttribute: {
    id: 'protocolBuilder.dynamicAttributesSection.inDynamicAttribute',
    defaultMessage: 'the dynamic attribute “{name}”',
    description:
      'One of the places that show a dynamic attribute, in the sentence that says why it cannot be deleted: another dynamic attribute of the same type, whose value shows it. name is that dynamic attribute’s name.',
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

type EntityDefinition = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const recordOf = (value: unknown): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : {};

/** The dynamic attributes of the entity type, by name. */
const dynamicAttributesOf = (draft: EntityDefinition) =>
  Object.keys(recordOf(draft.dynamicAttributes))
    .flatMap((id) => {
      const dynamicAttribute = dynamicAttributeOf(draft, id);
      return dynamicAttribute === undefined
        ? []
        : [{ id, ...dynamicAttribute }];
    })
    .toSorted((first, second) => first.name.localeCompare(second.name));

/** Whether `names` include the dynamic attribute `id`, by any role. */
const namesDynamicAttribute = (names: readonly string[], id: string) =>
  names.some((name) => {
    const parsed = parseDynamicValueName(name);
    return parsed?.kind === 'dynamicAttribute' && parsed.id === id;
  });

/**
 * The value names in every string of a stage: the names that its text
 * shows (`dynamicValueReferencesIn`), and a string that is itself a name,
 * such as the value that a stage's use of a function reads. Names are
 * parsed rather than searched for, because a name writes an id with
 * underscores for its hyphens.
 */
const valueNamesIn = (value: unknown): string[] => {
  if (typeof value === 'string') {
    return [
      value,
      ...(value.includes('{')
        ? dynamicValueReferencesIn(value).map(({ name }) => name)
        : []),
    ];
  }
  if (Array.isArray(value)) return value.flatMap(valueNamesIn);
  return isRecord(value) ? Object.values(value).flatMap(valueNamesIn) : [];
};

/**
 * Where text shows the dynamic attribute `id`: the stages whose text names
 * it (by any role: its id is unique in the protocol), the entity type's
 * Label, and its other dynamic attributes, as the type is being edited.
 * The uses of functions that read it, directly or through other functions,
 * are counted with the text that shows them (`definitionKeysIn`).
 */
const placesShowing = (
  draft: EntityDefinition,
  self: CodebookSubject['entity'],
  stages: readonly Readonly<{ id: string; label: string }>[],
  id: string,
): Readonly<{
  stages: readonly Readonly<{ id: string; label: string }>[];
  label: boolean;
  dynamicAttributes: readonly string[];
}> => {
  const owner = { self, functions: draft.functions };
  const shows = (definition: unknown) =>
    definitionKeysIn(dynamicAttributeValueNames(definition), owner).includes(
      id,
    );
  return {
    stages: stages.filter((stage) =>
      namesDynamicAttribute(valueNamesIn(stage), id),
    ),
    label: Object.hasOwn(draft, LABEL_DEFINITION_KEY) && shows(draft.label),
    dynamicAttributes: dynamicAttributesOf(draft).flatMap((other) =>
      other.id !== id && shows(other.text) ? [other.name] : [],
    ),
  };
};

/** The entity type without its dynamic attribute `id`. */
const withoutDynamicAttribute = (
  draft: CodebookEntityDraft,
  id: string,
): CodebookEntityDraft => {
  const { [id]: _removed, ...rest } = recordOf(draft.dynamicAttributes);
  return { ...draft, dynamicAttributes: rest };
};

type DialogSession = Readonly<{
  key: string;
  mode: 'create' | 'edit';
  id: string;
  open: boolean;
}>;

/**
 * The dynamic attributes section of the node type, edge type and
 * participant editors: a node type's Label first, which every node type has
 * and which cannot be deleted, then the entity type's other dynamic
 * attributes by name, each deleted unless text shows it. Each is opened in
 * the dialog that edits its value, and the name of any but the Label
 * (`DynamicAttributeDialog`). A new one is created in the same dialog. Every
 * change is part of the editor's draft, saved with the entity type. Opened
 * to one of them (`focus`), its dialog opens at once.
 */
export default function DynamicAttributesSection({
  subject,
  draft,
  onDraftChange,
  disabled,
  focus,
}: CodebookDefinitionSectionProps) {
  const intl = useAppIntl();
  const { codebook, orderedStages } = useProtocolContext();
  // Opened to one of the dynamic attributes (from the codebook's list), its
  // dialog opens with the editor.
  const hasLabel = subject.entity === 'node';
  const [session, setSession] = useState<DialogSession | null>(() =>
    focus !== undefined &&
    (focus === LABEL_DEFINITION_KEY
      ? hasLabel
      : dynamicAttributeOf(draft, focus) !== undefined)
      ? { key: '0', mode: 'edit', id: focus, open: true }
      : null,
  );
  const [refusals, setRefusals] = useState<Readonly<Record<string, string>>>(
    {},
  );
  const dynamicAttributes = dynamicAttributesOf(draft);
  const typeName = typeof draft.name === 'string' ? draft.name : '';

  const remove = (id: string, name: string) => {
    const places = placesShowing(draft, subject.entity, orderedStages, id);
    const named = [
      ...places.stages.map((stage) =>
        intl.formatMessage(messages.inStage, {
          name: stage.label,
        }),
      ),
      ...(places.label ? [intl.formatMessage(messages.inLabel)] : []),
      ...places.dynamicAttributes.map((other) =>
        intl.formatMessage(messages.inDynamicAttribute, { name: other }),
      ),
    ];
    if (named.length > 0) {
      setRefusals((current) => ({
        ...current,
        [id]: intl.formatMessage(messages.inUse, {
          name,
          places: intl.formatList(named, { type: 'conjunction' }),
        }),
      }));
      return;
    }
    onDraftChange((current) => withoutDynamicAttribute(current, id));
  };

  // Each opening is a dialog of its own, which starts from the draft.
  const openings = useRef(0);
  const open = (mode: 'create' | 'edit', id: string) => {
    openings.current += 1;
    setSession({ key: String(openings.current), mode, id, open: true });
  };

  return (
    <Section
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(messages.description, {
        entity: subject.entity,
        ...descriptionTags,
      })}
    >
      {!hasLabel && dynamicAttributes.length === 0 ? (
        <Paragraph emphasis="muted">
          {intl.formatMessage(messages.none)}
        </Paragraph>
      ) : (
        <ul className="mb-4" aria-label="Dynamic attributes">
          {hasLabel && (
            <li className="mb-2 last:mb-0">
              <div className="border-outline flex min-w-0 flex-wrap items-center justify-between gap-3 rounded border px-4 py-2">
                <span className="text-match-parent min-w-0 wrap-break-word">
                  {intl.formatMessage(nodeLabelNameMessages.labelName)}
                </span>
                <Button
                  type="button"
                  variant="text"
                  size="sm"
                  disabled={disabled}
                  aria-label="Edit the Label"
                  onClick={() => open('edit', LABEL_DEFINITION_KEY)}
                >
                  {intl.formatMessage(messages.edit)}
                </Button>
              </div>
            </li>
          )}
          {dynamicAttributes.map(({ id, name }) => (
            <li key={id} className="mb-2 last:mb-0">
              <div className="border-outline flex min-w-0 flex-wrap items-center justify-between gap-3 rounded border px-4 py-2">
                <span
                  className="text-match-parent min-w-0 wrap-break-word"
                  dir="auto"
                >
                  {name}
                </span>
                <span className="flex gap-2">
                  <Button
                    type="button"
                    variant="text"
                    size="sm"
                    disabled={disabled}
                    aria-label={`Edit dynamic attribute ${name}`}
                    onClick={() => open('edit', id)}
                  >
                    {intl.formatMessage(messages.edit)}
                  </Button>
                  <Button
                    type="button"
                    variant="text"
                    size="sm"
                    color="destructive"
                    disabled={disabled}
                    aria-label={`Delete dynamic attribute ${name}`}
                    onClick={() => remove(id, name)}
                  >
                    {intl.formatMessage(messages.delete)}
                  </Button>
                </span>
              </div>
              {refusals[id] !== undefined && (
                <p className="text-destructive mt-1 text-sm" role="alert">
                  {refusals[id]}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        size="sm"
        icon={<Plus aria-hidden />}
        disabled={disabled}
        onClick={() => open('create', createDynamicAttributeId())}
      >
        {intl.formatMessage(messages.create)}
      </Button>
      {session !== null && (
        <DynamicAttributeDialog
          key={session.key}
          open={session.open}
          onClose={() =>
            setSession((current) =>
              current === null ? null : { ...current, open: false },
            )
          }
          onExitComplete={() => setSession(null)}
          mode={session.mode}
          subject={subject}
          typeName={typeName}
          codebook={codebook}
          entityDefinition={draft}
          dynamicAttributeId={session.id}
          onSubmit={({ entityDefinition }) => {
            onDraftChange(() => entityDefinition);
            setRefusals({});
            return undefined;
          }}
        />
      )}
    </Section>
  );
}
