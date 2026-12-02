import { Collapsible } from '@base-ui/react/collapsible';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { createElement, type ReactNode, useId, useMemo, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import Surface, { useSurfaceDepth } from '@codaco/fresco-ui/layout/Surface';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import {
  EnclosingHeadingLevel,
  headingTagBelow,
  useEnclosingHeadingLevel,
} from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  type Codebook,
  codebookDefinitionValueContext,
  LABEL_DEFINITION_KEY,
} from '@codaco/protocol-validation';

import {
  CodebookTextField,
  codebookWithEntity,
} from '../fields/dynamicText/CodebookTextField.tsx';
import { DynamicMessageSummary } from '../fields/dynamicText/DynamicMessageSummary.tsx';
import type { TextDefinitions } from '../fields/dynamicText/editorEnvironment.ts';
import { protocolAuthoringLinks } from '../interfaces/documentation.ts';
import { useEditingLanguage } from '../localization/ProtocolLocalization.tsx';
import { useProtocolContext } from '../state/protocolContext.ts';
import { defaultLabelMessages } from './components/DynamicAttributeList.tsx';
import {
  labelEditing,
  type LabelEditing,
  useDefaultNodeLabelWording,
  withDefaultLabel,
  withLabelDefinitions,
  withLabelText,
} from './labelDraft.ts';
import type { CodebookDefinitionSectionProps } from './labelSectionSlot.ts';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.labelSection.title',
    defaultMessage: 'Label',
    description:
      'Heading of the section of the node type editor where the researcher sets the label that every node of the type shows, such as the person’s name.',
  },
  defaultBadge: {
    id: 'protocolBuilder.labelSection.defaultBadge',
    defaultMessage: 'Default label',
    description:
      'Badge beside the heading of a node type’s label while the node type uses the label that Network Canvas provides.',
  },
  description: {
    id: 'protocolBuilder.labelSection.description',
    defaultMessage:
      'Every node of this type shows this label: on the node, in lists of nodes, and in the text of any stage that shows the node’s Label. Every node type has a label. It cannot be deleted or renamed. For more information, see the <docs>documentation article about node labels</docs>.',
    description:
      'Explains the label section of the node type editor. A node is a member of the interview network; a stage is one screen of the interview. “Label” with a capital L is the name of the value that text can show. The docs tag wraps the link text that opens the documentation article about node labels in a new tab.',
  },
  defaultSummary: {
    id: 'protocolBuilder.labelSection.defaultSummary',
    defaultMessage:
      'Shows the answer to a text attribute whose name contains “name” or “label”, or else the node’s number, such as “Node 3”.',
    description:
      'Summary of the default label, shown while the label section is collapsed. “name” and “label” are the words that the default label looks for in the names of the node’s attributes, and are not translated. “Node 3” is an example of what the default label shows for a node with no such answer; translate “Node” as Network Canvas’s default label does in your language.',
  },
  logicHint: {
    id: 'protocolBuilder.labelSection.logicHint',
    defaultMessage: 'Select the logic to see or change its versions.',
    description:
      'Guidance under the editor of the default label, whose wording is inline logic: wording that changes with the node’s answers. Selecting it opens its settings.',
  },
  placeholder: {
    id: 'protocolBuilder.labelSection.placeholder',
    defaultMessage:
      'Write the label, or insert attributes and logic from the toolbar…',
    description:
      'Placeholder in the empty editor of a node type’s label. The toolbar above the editor has an Attribute button and a Logic button.',
  },
  restoreDefaultLabel: {
    id: 'protocolBuilder.labelSection.useDefault',
    defaultMessage: 'Use the default label',
    description:
      'Button that replaces a node type’s own label with the label that Network Canvas provides. Disabled while the node type already uses it.',
  },
  confirmTitle: {
    id: 'protocolBuilder.labelSection.confirmTitle',
    defaultMessage: 'Use the default label?',
    description:
      'Title of the question asked before a node type’s own label is replaced with the label that Network Canvas provides.',
  },
  confirmDescription: {
    id: 'protocolBuilder.labelSection.confirmDescription',
    defaultMessage:
      'The default label replaces the label that you wrote for {type} nodes, in every language. Each {type} node will then show the answer to a text attribute whose name contains “name” or “label”, or else its number.',
    description:
      'Explains the question asked before a node type’s own label is replaced with the default label. type is the name of the node type, such as “Person”. “name” and “label” are the words that the default label looks for in the names of the node’s attributes, and are not translated.',
  },
});

/** The link to the documentation article about node labels. */
const descriptionTags = {
  docs: (chunks: ReactNode) => (
    <NativeLink
      key="docs"
      href={protocolAuthoringLinks.nodeLabelling}
      target="_blank"
      rel="noopener noreferrer"
    >
      {chunks}
    </NativeLink>
  ),
};

/** The node type's name, for a sentence that names it. */
const typeNameOf = (draft: Readonly<Record<string, unknown>>): string =>
  typeof draft.name === 'string' ? draft.name : '';

/**
 * The button that makes a node type use the default Label again, after a
 * question that says what it replaces. Disabled while the default is used.
 */
export function UseDefaultLabelButton({
  typeName,
  isDefault,
  disabled = false,
  onUseDefault,
  onQuestionOpenChange,
}: Readonly<{
  typeName: string;
  isDefault: boolean;
  disabled?: boolean;
  onUseDefault: () => void;
  /** Told when the question opens and when it is answered. */
  onQuestionOpenChange?: (open: boolean) => void;
}>) {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  const restoreDefault = async () => {
    onQuestionOpenChange?.(true);
    const confirmed = await confirm({
      title: intl.formatMessage(messages.confirmTitle),
      description: intl.formatMessage(messages.confirmDescription, {
        type: typeName,
      }),
      confirmLabel: intl.formatMessage(messages.restoreDefaultLabel),
      cancelLabel: intl.formatMessage(commonMessages.cancel),
      onConfirm: () => undefined,
    });
    onQuestionOpenChange?.(false);
    if (confirmed === true) onUseDefault();
  };
  return (
    <Button
      type="button"
      size="sm"
      variant="text"
      icon={<RotateCcw aria-hidden />}
      disabled={disabled || isDefault}
      onClick={() => void restoreDefault()}
    >
      {intl.formatMessage(messages.restoreDefaultLabel)}
    </Button>
  );
}

/**
 * The editor of a node type's Label (`CodebookTextField`), with the default
 * Label's handling: while the type uses the default, it shows the default's
 * wording, and the first change makes that wording the type's own
 * (`labelEditing`).
 */
export function NodeLabelTextField({
  id,
  ariaLabelledBy,
  ariaDescribedBy,
  type,
  codebook,
  editing,
  onChange,
  disabled = false,
  autoFocus,
}: Readonly<{
  id: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  /** The node type's id. */
  type: string;
  codebook: Readonly<Codebook> | undefined;
  editing: LabelEditing;
  /** Given the node type with its Label changed. */
  onChange: (
    update: (editing: LabelEditing) => Readonly<Record<string, unknown>>,
  ) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}>) {
  const intl = useAppIntl();
  const subject = useMemo(() => ({ entity: 'node', type }) as const, [type]);
  return (
    <CodebookTextField
      id={id}
      name="label"
      {...(ariaLabelledBy !== undefined && { ariaLabelledBy })}
      {...(ariaDescribedBy !== undefined && { ariaDescribedBy })}
      {...(autoFocus !== undefined && { autoFocus })}
      placeholder={intl.formatMessage(messages.placeholder)}
      disabled={disabled}
      subject={subject}
      definitionKey={LABEL_DEFINITION_KEY}
      entityDefinition={editing.entityDefinition}
      codebook={codebook}
      text={editing.text}
      onTextChange={(text) =>
        onChange((current) => withLabelText(current, text))
      }
      onDefinitionsChange={(
        update: (current: TextDefinitions) => TextDefinitions,
      ) => onChange((current) => withLabelDefinitions(current, update))}
    />
  );
}

/**
 * The Label section of the node type editor: the label that every node of
 * the type shows. It starts collapsed while the type uses the default Label
 * (with a summary of what the default shows), and expanded when the Label is
 * the type's own, or when the editor was opened to it (`focus`); collapsing
 * it never changes the Label. "Use the default label" puts the default back,
 * after a question.
 */
export default function LabelSection({
  subject,
  draft,
  onDraftChange,
  disabled,
  focus,
}: CodebookDefinitionSectionProps) {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  const { editingLocale } = useEditingLanguage();
  const defaultWording = useDefaultNodeLabelWording();
  const editing = labelEditing(draft, defaultWording);
  // Opened to the Label (from the codebook's list of dynamic attributes), it
  // starts expanded, whichever Label the type uses; the editor's dialog
  // starts with focus in it (`CodebookEntityEditor`).
  const [open, setOpen] = useState(
    () => !editing.isDefault || focus === LABEL_DEFINITION_KEY,
  );
  const titleId = useId();
  const descriptionId = useId();
  const editorId = useId();
  const panelId = useId();
  const surfaceDepth = useSurfaceDepth();
  const enclosingLevel = useEnclosingHeadingLevel();
  const headingLevel = surfaceDepth === 0 ? 'h3' : 'h4';
  const headingTag =
    enclosingLevel === null ? headingLevel : headingTagBelow(enclosingLevel);

  if (subject.entity !== 'node') return null;
  const typeName = typeNameOf(draft);

  const customText = editing.isDefault
    ? undefined
    : editing.text[editingLocale];

  return (
    <Collapsible.Root
      open={open}
      onOpenChange={setOpen}
      className="mb-10 w-full last:mb-0"
    >
      <Surface
        as="section"
        noContainer
        spacing="none"
        shadow="sm"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="w-full overflow-visible!"
        data-label-section=""
      >
        <header className="flex items-start justify-between gap-6 px-8 py-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Heading
                id={titleId}
                level={headingLevel}
                margin="none"
                {...(headingTag === headingLevel
                  ? {}
                  : { render: createElement(headingTag) })}
              >
                {intl.formatMessage(messages.title)}
              </Heading>
              {editing.isDefault && (
                <Badge tone="success" appearance="outline" size="sm">
                  {intl.formatMessage(messages.defaultBadge)}
                </Badge>
              )}
            </div>
            <Paragraph
              id={descriptionId}
              emphasis="muted"
              className="mt-2 mb-0!"
            >
              {intl.formatMessage(messages.description, descriptionTags)}
            </Paragraph>
            {!open && editing.isDefault && (
              <Paragraph className="mt-2 mb-0!">
                {intl.formatMessage(messages.defaultSummary)}
              </Paragraph>
            )}
            {!open && customText !== undefined && (
              <div className="mt-2">
                <DynamicMessageSummary
                  message={customText}
                  markdown
                  multiline={false}
                  locale={editingLocale}
                  site={{
                    context: codebookDefinitionValueContext({
                      codebook: codebookWithEntity(codebook, subject, draft),
                      entity: 'node',
                      type: subject.type,
                    }),
                  }}
                />
              </div>
            )}
          </div>
          <Collapsible.Trigger
            aria-controls={panelId}
            // Read only by a screen reader, so English (see
            // `@codaco/app-i18n`); its state is the button's own.
            aria-label="Label"
            className="focusable border-outline hover:bg-surface-2 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border"
          >
            <ChevronDown
              aria-hidden
              className="size-5 [[data-panel-open]>&]:rotate-180"
            />
          </Collapsible.Trigger>
        </header>
        <Collapsible.Panel id={panelId} className="border-t border-current/10">
          <div className="px-8 py-6">
            <EnclosingHeadingLevel level={headingTag}>
              <NodeLabelTextField
                id={editorId}
                ariaLabelledBy={titleId}
                type={subject.type}
                codebook={codebook}
                editing={editing}
                disabled={disabled}
                onChange={(update) =>
                  onDraftChange((current) =>
                    update(labelEditing(current, defaultWording)),
                  )
                }
              />
              {editing.isDefault && (
                <>
                  <Paragraph intent="smallText" emphasis="muted">
                    {intl.formatMessage(messages.logicHint)}
                  </Paragraph>
                  <Alert variant="info" appearance="soft" density="compact">
                    <AlertDescription>
                      {intl.formatMessage(
                        defaultLabelMessages.defaultExplanation,
                      )}
                    </AlertDescription>
                  </Alert>
                </>
              )}
              <div className="mt-4 flex justify-end">
                <UseDefaultLabelButton
                  typeName={typeName}
                  isDefault={editing.isDefault}
                  disabled={disabled}
                  onUseDefault={() =>
                    onDraftChange((current) => withDefaultLabel(current))
                  }
                />
              </div>
            </EnclosingHeadingLevel>
          </div>
        </Collapsible.Panel>
      </Surface>
    </Collapsible.Root>
  );
}
