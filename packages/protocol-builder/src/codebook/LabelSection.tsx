import { RotateCcw } from 'lucide-react';
import { type ReactNode, useId, useMemo } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import Section from '@codaco/fresco-ui/Section';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  type Codebook,
  LABEL_DEFINITION_KEY,
} from '@codaco/protocol-validation';

import { CodebookTextField } from '../fields/dynamicText/CodebookTextField.tsx';
import type { TextDefinitions } from '../fields/dynamicText/editorEnvironment.ts';
import { protocolAuthoringLinks } from '../interfaces/documentation.ts';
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
    defaultMessage: 'Custom label',
    description:
      'Title of the section of the node type editor where the researcher writes a label of their own for every node of the type, in place of the default label supplied by Network Canvas. The section is switched on and off: off, the node type uses the default label.',
  },
  description: {
    id: 'protocolBuilder.labelSection.description',
    defaultMessage:
      'Every node of this type shows a label: on the node, in lists of nodes, and wherever the wording of a stage includes the node’s Label. While this section is switched off, nodes of this type show the default label. The default label is the answer to a Text attribute whose name contains “name” or “label”. If no such attribute has an answer, the default label is the word “Node” followed by the node’s number, such as “Node 3”. Switch this section on to write a label of your own. For more information, see the <docs>documentation article about node labels</docs>.',
    description:
      'Explains the “Custom label” section of the node type editor, which is switched on and off. A node is a member of the interview network; a stage is one screen of the interview. “Label” with a capital L is the name of the dynamic attribute that can be inserted into the wording of a stage. “Text” is the name that Architect gives to the type of attribute that stores text, and must match its own translation. “name” and “label” are the words that the default label looks for in the names of the node’s attributes, and are not translated. “Node 3” is an example of what the default label shows for a node with no such answer. Translate “Node” as Network Canvas’s default label shows it in your language; if Network Canvas supplies no interview wording in your language, use your language’s usual word for a node in a network. Do not keep “Node” in English. The docs tag wraps the link text that opens the documentation article about node labels in a new tab.',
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
      'Button that replaces the node type’s own label with the label that Network Canvas provides. It is in the settings of a node type’s label, which open when the researcher selects a Label pill in a text editor. Disabled while the node type already uses it. Also the confirm button of the question asked before the replacement.',
  },
  confirmTitle: {
    id: 'protocolBuilder.labelSection.confirmTitle',
    defaultMessage: 'Use the default label?',
    description:
      'Title of the question asked before a node type’s own label is replaced with the label that Network Canvas provides, when the researcher switches off the “Custom label” section or selects “Use the default label”.',
  },
  confirmDescription: {
    id: 'protocolBuilder.labelSection.confirmDescription',
    defaultMessage:
      'The default label replaces the label that you wrote for {type} nodes, in every language. Each {type} node will then show the answer to a Text attribute whose name contains “name” or “label”. If no such attribute has an answer, the node will show its number.',
    description:
      'Explains the question asked before a node type’s own label is replaced with the default label. type is the name of the node type, such as “Person”. “name” and “label” are the words that the default label looks for in the names of the node’s attributes, and are not translated. “Text” is the name that Architect gives to the type of attribute that stores text, and must match its own translation.',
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
 * Asks whether to replace a node type's own Label with the default Label,
 * saying what that replaces. Resolves to whether the researcher agreed. The
 * one question asked by both "Use the default label" (`LabelPopover`) and
 * switching off the "Custom label" section.
 */
function useConfirmDefaultLabel(): (
  typeName: string,
  onQuestionOpenChange?: (open: boolean) => void,
) => Promise<boolean> {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  return async (typeName, onQuestionOpenChange) => {
    onQuestionOpenChange?.(true);
    const confirmed = await confirm({
      title: intl.formatMessage(messages.confirmTitle),
      description: intl.formatMessage(messages.confirmDescription, {
        type: typeName,
      }),
      confirmLabel: intl.formatMessage(messages.restoreDefaultLabel),
      cancelLabel: intl.formatMessage(commonMessages.cancel),
      intent: 'warning',
      onConfirm: () => undefined,
    });
    onQuestionOpenChange?.(false);
    return confirmed === true;
  };
}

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
  const confirmDefaultLabel = useConfirmDefaultLabel();
  const restoreDefault = async () => {
    if (await confirmDefaultLabel(typeName, onQuestionOpenChange)) {
      onUseDefault();
    }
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
 * The "Custom label" section of the node type editor: the label that every
 * node of the type shows. It works as "Customize built-in wording" does.
 * Switched off, the type uses the default Label, and the description says
 * what the default shows. It starts on when the Label is the type's own, or
 * when the editor was opened to it (`focus`). Switching it on stores
 * nothing: the editor shows the default's wording, and the first change
 * makes that wording the type's own. Switching it off while the type has a
 * Label of its own asks first, then puts the default back; cancelling leaves
 * the section on.
 */
export default function LabelSection({
  subject,
  draft,
  onDraftChange,
  disabled,
  focus,
  id,
}: CodebookDefinitionSectionProps) {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  const defaultWording = useDefaultNodeLabelWording();
  const confirmDefaultLabel = useConfirmDefaultLabel();
  const editing = labelEditing(draft, defaultWording);
  const editorId = useId();
  const editorNameId = useId();

  if (subject.entity !== 'node') return null;

  const switchOff = async () => {
    if (editing.isDefault) return true;
    if (!(await confirmDefaultLabel(typeNameOf(draft)))) return false;
    onDraftChange((current) => withDefaultLabel(current));
    return true;
  };

  return (
    <Section
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(messages.description, descriptionTags)}
      toggleable
      // Opened to the Label (from the codebook's list of dynamic attributes),
      // it starts on, whichever Label the type uses; the editor's dialog
      // starts with focus in it (`CodebookEntityEditor`).
      defaultOpen={!editing.isDefault || focus === LABEL_DEFINITION_KEY}
      onOpenChange={(open) => (open ? true : switchOff())}
      disabled={disabled}
      {...(id === undefined ? {} : { id })}
    >
      {/* Read only by a screen reader, so English (see `@codaco/app-i18n`). */}
      <span id={editorNameId} className="sr-only" lang="en">
        Label
      </span>
      <NodeLabelTextField
        id={editorId}
        ariaLabelledBy={editorNameId}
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
              {intl.formatMessage(defaultLabelMessages.defaultExplanation)}
            </AlertDescription>
          </Alert>
        </>
      )}
    </Section>
  );
}
