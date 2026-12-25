import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import Section from '@codaco/fresco-ui/Section';
import { heldTranslations } from '@codaco/protocol-validation';

import { CodebookTextField } from '../fields/dynamicText/CodebookTextField.tsx';
import type { CodebookSubject } from '../protocol-context.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import type { CodebookDefinitionSectionProps } from './codebookDefinitionSections.ts';
import { recordOf } from './codebookOwners.ts';

const messages = defineMessages({
  label: {
    id: 'protocolBuilder.labelSection.label',
    defaultMessage: 'Label',
    description:
      'Heading and name of the field of the node type editor in which the researcher writes the label of the node type: the text shown on each of its nodes during the interview.',
  },
  hint: {
    id: 'protocolBuilder.labelSection.hint',
    defaultMessage:
      'Shown on each node of this type during the interview. The label can be different in each language.',
    description:
      'Guidance for the field of the node type editor in which the researcher writes the label of the node type.',
  },
});

type NodeSubject = Extract<CodebookSubject, { entity: 'node' }>;

/**
 * The Label of a node type, in a section of its own of the node type editor.
 * It is part of the editor's draft, with the conditions and functions that it
 * reads, and is saved with the node type. Opened to the Label (`focus`), the
 * field has the focus.
 */
export default function LabelSection({
  subject,
  draft,
  onDraftChange,
  disabled,
  focus,
}: CodebookDefinitionSectionProps<NodeSubject>) {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  return (
    <Section title={intl.formatMessage(messages.label)}>
      <UnconnectedField
        name="label"
        label={intl.formatMessage(messages.label)}
        labelHidden
        hint={intl.formatMessage(messages.hint)}
        component={CodebookTextField}
        autoFocus={focus === 'label'}
        disabled={disabled}
        nodeType={subject.type}
        ownerDefinition={draft}
        codebook={codebook}
        value={heldTranslations(draft.label)}
        onChange={(label) =>
          onDraftChange((current) => ({ ...current, label: label ?? {} }))
        }
        onDefinitionsChange={(update) =>
          onDraftChange((current) => ({
            ...current,
            ...update({
              conditions: recordOf(current.conditions),
              functions: recordOf(current.functions),
            }),
          }))
        }
      />
    </Section>
  );
}
