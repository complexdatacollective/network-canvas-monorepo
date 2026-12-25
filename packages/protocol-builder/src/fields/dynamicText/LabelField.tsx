import { useCallback, useLayoutEffect, useRef } from 'react';

import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import { heldTranslations } from '@codaco/protocol-validation';

import { recordOf } from '../../codebook/codebookOwners.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { CodebookTextField } from './CodebookTextField.tsx';
import type { TextDefinitions } from './editorEnvironment.ts';

/**
 * The value of `LabelField`, taken from a node type's definition: its Label,
 * with the conditions and functions of the node type, which the Label reads.
 */
export const labelDraftOf = (
  definition: Readonly<Record<string, unknown>>,
): Record<string, unknown> => ({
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
  const draft = value ?? labelDraftOf(stored);
  // The draft as this field last wrote it: a change of the text and of its
  // conditions can be made before the first of them is drawn.
  const written = useRef(draft);
  useLayoutEffect(() => {
    written.current = draft;
  }, [draft]);
  const change = useCallback(
    (part: Readonly<Record<string, unknown>>) => {
      const next = { ...written.current, ...part };
      written.current = next;
      onChange?.(next);
    },
    [onChange],
  );
  const changeDefinitions = useCallback(
    (update: (current: TextDefinitions) => TextDefinitions) =>
      change(
        update({
          conditions: recordOf(written.current.conditions),
          functions: recordOf(written.current.functions),
        }),
      ),
    [change],
  );
  return (
    <CodebookTextField
      {...props}
      nodeType={nodeType}
      ownerDefinition={{ ...stored, ...draft }}
      codebook={codebook}
      value={heldTranslations(draft.label)}
      onChange={(label) => change({ label: label ?? {} })}
      onDefinitionsChange={changeDefinitions}
    />
  );
}
