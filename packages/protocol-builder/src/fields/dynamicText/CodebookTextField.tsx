import { useCallback, useLayoutEffect, useMemo, useState } from 'react';

import { formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import {
  type Codebook,
  definitionMayRead,
  type DefinitionRef,
  dynamicValueNamesIn,
  labelRef,
  labelValueContext,
  type LocalizedString,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import { codebookWithOwner, recordOf } from '../../codebook/codebookOwners.ts';
import { codebookDefinitionProblems } from '../../localization/dynamicAttributeProblems.ts';
import { LocalizedStringField } from '../../localization/LocalizedStringControl.tsx';
import { useEditingLanguage } from '../../localization/ProtocolLocalization.tsx';
import {
  type CodebookDefinitionSlot,
  CodebookDefinitionSlotContext,
} from './codebookDefinitionSlot.ts';
import { textDefinitionsHistory } from './definitionsHistory.ts';
import { DynamicMessageEditor } from './DynamicMessageEditor.tsx';
import {
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from './editorEnvironment.ts';

/**
 * The text of a Label offers no dynamic attribute to create from its Attribute
 * menu, and its pills of dynamic attributes open nothing: it is edited in the
 * editor of the codebook that those would open.
 */
const NO_DEFINITION_EDITORS: CodebookDefinitionSlot = Object.freeze({});

export type CodebookTextFieldProps = CreateFormFieldProps<
  LocalizedString,
  'div',
  {
    /** The node type whose Label this is. */
    nodeType: string;
    /**
     * The node type as it is being edited, with this text as its Label: its
     * attributes, its dynamic attributes, and the conditions and functions
     * that they and the Label read.
     */
    ownerDefinition: Readonly<Record<string, unknown>>;
    /** The protocol's codebook. */
    codebook: Readonly<Codebook> | undefined;
    /**
     * Writes the node type's conditions and functions, given what they are
     * now: the rules of the text's conditional text and its uses of functions.
     */
    onDefinitionsChange: (
      update: (current: TextDefinitions) => TextDefinitions,
    ) => void;
    placeholder?: string;
    autoFocus?: boolean;
  }
>;

/**
 * The Label of a node type: one line of rich text (bold, italics and emoji) in
 * the language being edited, with the node's attributes and dynamic
 * attributes, those of the interview, functions and conditional text, as a
 * stage's text has them (`labelValueContext`). Its conditions and functions
 * are kept with the node type (its `conditions` and `functions`).
 *
 * Its Attribute menu leaves out the Label itself and every dynamic attribute
 * that reads it; where the text shows itself all the same, it says so.
 */
export function CodebookTextField({
  id = '',
  name = '',
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'aria-required': ariaRequired,
  placeholder,
  autoFocus,
  disabled = false,
  readOnly = false,
  nodeType,
  ownerDefinition,
  codebook,
  value,
  onChange,
  onDefinitionsChange,
}: CodebookTextFieldProps) {
  const intl = useAppIntl();
  const { editingLocale } = useEditingLanguage();

  const edited = useMemo(
    () =>
      codebookWithOwner(
        codebook,
        { entity: 'node', type: nodeType },
        ownerDefinition,
      ),
    [codebook, nodeType, ownerDefinition],
  );
  const definitions: TextDefinitions = useMemo(
    () => ({
      conditions: recordOf(ownerDefinition.conditions),
      functions: recordOf(ownerDefinition.functions),
    }),
    [ownerDefinition.conditions, ownerDefinition.functions],
  );
  // The definitions as this field last wrote them, or as they are drawn
  // since: the editor's undo history reads a write at once, before the host
  // draws it (`textDefinitionsHistory`).
  const [written] = useState(() => {
    let held = definitions;
    return {
      read: () => held,
      hold: (next: TextDefinitions) => {
        held = next;
      },
    };
  });
  useLayoutEffect(() => {
    written.hold(definitions);
  }, [written, definitions]);
  const readDefinitions = written.read;
  const writeDefinitions = useCallback(
    (next: TextDefinitions) => {
      written.hold(next);
      onDefinitionsChange(() => next);
    },
    [written, onDefinitionsChange],
  );

  const context = useMemo(
    () => labelValueContext({ codebook: edited, type: nodeType }),
    [edited, nodeType],
  );

  // A value that would show the Label is not offered. One that the text
  // already shows stays, so that what is wrong with it is said rather than
  // that it is missing.
  const mayShow = useMemo(() => {
    const shown = new Set(
      Object.values(value ?? {}).flatMap(dynamicValueNamesIn),
    );
    return (valueName: string): boolean => {
      if (shown.has(valueName)) return true;
      const parsed = parseDynamicValueName(valueName);
      if (parsed?.kind === 'label') return false;
      const read: DefinitionRef | undefined =
        parsed?.kind === 'dynamicAttribute'
          ? {
              owner: { entity: 'node', type: nodeType },
              kind: 'dynamicAttribute',
              id: parsed.id,
            }
          : parsed?.kind === 'interviewDynamicAttribute'
            ? {
                owner: { entity: 'interview' },
                kind: 'dynamicAttribute',
                id: parsed.id,
              }
            : undefined;
      return (
        read === undefined ||
        definitionMayRead(edited, labelRef(nodeType), read)
      );
    };
  }, [edited, nodeType, value]);

  const writable = !readOnly && !disabled;
  const owner: EditorOwner = useMemo(
    () => ({
      owner: { kind: 'codebook', entity: 'node', type: nodeType },
      definitions,
      ...(writable && {
        writeDefinitions: (update) =>
          writeDefinitions(update(readDefinitions())),
        // A rule changed from the text's editor is a step of its undo
        // history.
        history: textDefinitionsHistory({
          read: readDefinitions,
          write: writeDefinitions,
        }),
      }),
    }),
    [nodeType, definitions, writable, readDefinitions, writeDefinitions],
  );

  const problem = codebookDefinitionProblems(
    { entity: 'node', type: nodeType },
    ownerDefinition,
    codebook,
  ).find(({ definition }) => definition === 'label');

  return (
    <CodebookDefinitionSlotContext value={NO_DEFINITION_EDITORS}>
      <EditorOwnerContext value={owner}>
        <LocalizedStringField
          value={value}
          onChange={(next) => onChange?.(next ?? {})}
        >
          {(translation) => (
            <DynamicMessageEditor
              id={id}
              name={name}
              ariaDescribedBy={ariaDescribedBy ?? ''}
              ariaLabelledBy={ariaLabelledBy}
              ariaInvalid={ariaInvalid === true || problem !== undefined}
              ariaRequired={ariaRequired === true}
              placeholder={placeholder}
              autoFocus={autoFocus}
              disabled={disabled}
              readOnly={!writable || translation.readOnly}
              markdown
              singleLine
              message={translation.message}
              onMessageChange={translation.onMessageChange}
              locale={editingLocale}
              site={{
                context,
                mayShow,
                conditions: {
                  values: definitions.conditions,
                  set: (next) =>
                    onDefinitionsChange((current) => ({
                      ...current,
                      conditions: next,
                    })),
                  codebook: edited,
                  subject: { entity: 'node', type: nodeType },
                  // A label is about its node, shown on many at once.
                  allowEgoRules: false,
                },
              }}
            />
          )}
        </LocalizedStringField>
        {problem !== undefined && (
          <output aria-live="polite" className="text-destructive block text-sm">
            {formatMessageError(problem.message, intl) ?? problem.message}
          </output>
        )}
      </EditorOwnerContext>
    </CodebookDefinitionSlotContext>
  );
}
