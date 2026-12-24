import { useCallback, useLayoutEffect, useMemo, useState } from 'react';

import { formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  type Codebook,
  codebookDefinitionsOf,
  codebookDefinitionValueContext,
  type DynamicValueSiteContext,
  dynamicAttributeMayShow,
  dynamicValueNamesIn,
  LABEL_DEFINITION_KEY,
  type LocalizedString,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import { codebookDefinitionProblems } from '../../localization/dynamicAttributeProblems.ts';
import { LocalizedStringField } from '../../localization/LocalizedStringControl.tsx';
import { useEditingLanguage } from '../../localization/ProtocolLocalization.tsx';
import type { AttributeSubject } from '../../protocol-context.ts';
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
 * The text of a codebook definition offers no dynamic attribute to create
 * from its Attribute menu, and its pills of Labels and dynamic attributes
 * open nothing: it is itself one of the definitions that those would edit.
 */
const NO_DEFINITION_EDITORS: CodebookDefinitionSlot = Object.freeze({});

const NOTHING: Readonly<Record<string, unknown>> = Object.freeze({});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const recordOf = (value: unknown): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : NOTHING;

/** `codebook` with the entity type `subject` as it is being edited. */
const codebookWithEntity = (
  codebook: Readonly<Codebook> | undefined,
  subject: AttributeSubject,
  entityDefinition: Readonly<Record<string, unknown>>,
): Codebook => {
  const base: Record<string, unknown> = { ...codebook };
  if (subject.entity === 'ego') {
    base.ego = entityDefinition;
  } else {
    base[subject.entity] = {
      ...recordOf(base[subject.entity]),
      [subject.type]: entityDefinition,
    };
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the codebook with one entity type replaced by its draft, which every reader here reads leniently
  return base as Codebook;
};

export type CodebookTextFieldProps = Readonly<{
  id: string;
  name: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  /** The entity type that the definition belongs to. */
  subject: AttributeSubject;
  /**
   * The definition whose text this is: `LABEL_DEFINITION_KEY` for a node
   * type's label, or a dynamic attribute's id.
   */
  definitionKey: string;
  /**
   * The entity type as it is being edited, with this definition's text in
   * it: its attributes, its other definitions, and the conditions and
   * functions that their text reads.
   */
  entityDefinition: Readonly<Record<string, unknown>>;
  /** The protocol's codebook. */
  codebook: Readonly<Codebook> | undefined;
  /** The text in each language. */
  text: LocalizedString | undefined;
  onTextChange: (text: LocalizedString) => void;
  /**
   * Writes the entity type's conditions and functions, given what they are
   * now: the rules of the text's inline logic and its uses of functions.
   */
  onDefinitionsChange: (
    update: (current: TextDefinitions) => TextDefinitions,
  ) => void;
}>;

/**
 * The text of a codebook definition: a node type's Label, or a dynamic
 * attribute of a node type, an edge type or the participant. One line of
 * rich text (bold, italics and emoji) in the language being edited, with
 * attributes, the entity type's other dynamic attributes, functions and
 * inline logic, as a stage's text has them. It reads only its own entity
 * (the `codebookDefinition` site), and its inline logic and functions are
 * kept with the entity type (its `conditions` and `functions`).
 *
 * Its Attribute menu leaves out the Label and every dynamic attribute that
 * shows this one, directly or through others, so that the text cannot show itself;
 * where the text shows itself all the same, it says so.
 */
export function CodebookTextField({
  id,
  name,
  ariaLabelledBy,
  ariaDescribedBy,
  placeholder,
  autoFocus,
  disabled = false,
  readOnly = false,
  subject,
  definitionKey,
  entityDefinition,
  codebook,
  text,
  onTextChange,
  onDefinitionsChange,
}: CodebookTextFieldProps) {
  const intl = useAppIntl();
  const { editingLocale } = useEditingLanguage();
  const entity = subject.entity;
  const type = subject.entity === 'ego' ? undefined : subject.type;

  const fullCodebook = useMemo(
    () => codebookWithEntity(codebook, subject, entityDefinition),
    [codebook, subject, entityDefinition],
  );
  const definitions: TextDefinitions = useMemo(
    () => ({
      conditions: recordOf(entityDefinition.conditions),
      functions: recordOf(entityDefinition.functions),
    }),
    [entityDefinition.conditions, entityDefinition.functions],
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
    (): DynamicValueSiteContext =>
      codebookDefinitionValueContext({
        codebook: fullCodebook,
        entity,
        ...(type !== undefined && { type }),
      }),
    [fullCodebook, entity, type],
  );

  // The Label and the dynamic attributes that would show this definition,
  // directly or through others, are not offered. One that the text already
  // shows stays, so that what is wrong with it is said rather than that it
  // is missing.
  const mayShow = useMemo(() => {
    const owned = codebookDefinitionsOf(entityDefinition);
    const owner = { self: entity, functions: entityDefinition.functions };
    const shown = new Set(
      Object.values(text ?? {}).flatMap(dynamicValueNamesIn),
    );
    return (valueName: string): boolean => {
      if (shown.has(valueName)) return true;
      const parsed = parseDynamicValueName(valueName);
      const key =
        parsed?.kind === 'dynamicAttribute'
          ? parsed.id
          : parsed?.kind === 'label'
            ? LABEL_DEFINITION_KEY
            : undefined;
      return (
        key === undefined ||
        dynamicAttributeMayShow(definitionKey, key, owned, owner)
      );
    };
  }, [entity, entityDefinition, definitionKey, text]);

  const owner: EditorOwner = useMemo(
    () => ({
      owner: {
        kind: 'codebook',
        entity,
        ...(type !== undefined && { type }),
        definition: definitionKey,
      },
      definitions,
      ...(!readOnly &&
        !disabled && {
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
    [
      entity,
      type,
      definitionKey,
      definitions,
      readOnly,
      disabled,
      readDefinitions,
      writeDefinitions,
    ],
  );

  const problem = codebookDefinitionProblems(subject, entityDefinition).find(
    (candidate) =>
      candidate.key === definitionKey && candidate.locale === editingLocale,
  );

  return (
    <CodebookDefinitionSlotContext value={NO_DEFINITION_EDITORS}>
      <EditorOwnerContext value={owner}>
        <LocalizedStringField
          value={text}
          onChange={(next) => onTextChange(next ?? {})}
        >
          {(translation) => (
            <DynamicMessageEditor
              id={id}
              name={name}
              ariaDescribedBy={ariaDescribedBy ?? ''}
              ariaLabelledBy={ariaLabelledBy}
              ariaInvalid={problem !== undefined}
              placeholder={placeholder}
              autoFocus={autoFocus}
              disabled={disabled}
              readOnly={readOnly || translation.readOnly}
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
                  codebook: fullCodebook,
                  subject:
                    type === undefined || entity === 'ego'
                      ? undefined
                      : { entity, type },
                  // The participant's own definitions are about the
                  // participant; a node's or an edge's are about the node or
                  // the edge, shown on many at once.
                  allowEgoRules: entity === 'ego',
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
