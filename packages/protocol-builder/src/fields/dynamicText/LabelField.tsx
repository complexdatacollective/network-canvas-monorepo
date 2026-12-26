import { useCallback, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import { heldTranslations } from '@codaco/protocol-validation';

import { recordOf } from '../../codebook/codebookOwners.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { CodebookTextField } from './CodebookTextField.tsx';
import type { TextDefinitions } from './editorEnvironment.ts';
import { useDefinitionsDraft } from './useDefinitionsDraft.ts';

/** The name of the field, wherever the Label of a node type is edited. */
export const labelFieldMessages = defineMessages({
  label: {
    id: 'protocolBuilder.labelSection.label',
    defaultMessage: 'Label',
    description:
      'Name of the field in which the researcher writes the label of a node type: the text shown on each of its nodes during the interview. It is the heading and the name of the field in the node type editor, and the name of the field in the dialog that opens when the researcher selects a label pill in a text editor.',
  },
});

/** The value of `LabelField`. */
type LabelDraft = TextDefinitions &
  Readonly<{ label: Readonly<Record<string, unknown>> }>;

/**
 * The value of `LabelField`, taken from a node type's definition: its Label,
 * with the conditions and functions of the node type, which the Label reads.
 */
export const labelDraftOf = (
  definition: Readonly<Record<string, unknown>>,
): LabelDraft => ({
  label: recordOf(definition.label),
  conditions: recordOf(definition.conditions),
  functions: recordOf(definition.functions),
});

export type LabelFieldProps = CreateFormFieldProps<
  Record<string, unknown>,
  'div',
  {
    nodeType: string;
    /** The node type as the codebook has it now. */
    stored: Readonly<Record<string, unknown>>;
    placeholder?: string;
    autoFocus?: boolean;
  }
>;

/**
 * The Label of a node type (`CodebookTextField`) as one value of a form: the
 * text together with the conditions and functions that were changed with it
 * (`labelDraftOf`), so that a rule changed on its own is a change of the form
 * too.
 */
export function LabelField({
  value,
  onChange,
  nodeType,
  stored,
  ...props
}: LabelFieldProps) {
  const { codebook } = useProtocolContext();
  const draft = useMemo(() => labelDraftOf(value ?? stored), [value, stored]);
  const ownerDefinition = useMemo(
    () => ({ ...stored, ...draft }),
    [stored, draft],
  );
  const changeDraft = useCallback(
    (next: LabelDraft) => onChange?.(next),
    [onChange],
  );
  const { write, writeDefinitions } = useDefinitionsDraft(draft, changeDraft);
  return (
    <CodebookTextField
      {...props}
      nodeType={nodeType}
      ownerDefinition={ownerDefinition}
      codebook={codebook}
      value={heldTranslations(draft.label)}
      onChange={(label) =>
        write((current) => ({ ...current, label: label ?? {} }))
      }
      onDefinitionsChange={writeDefinitions}
    />
  );
}
