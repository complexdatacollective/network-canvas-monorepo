import { useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import {
  type ContextualBinding,
  type DynamicValueSite,
  escapeMessageText,
  interfaceTextValueContext,
  type LocalizedString,
  type LocalizedTextShape,
  type MessageNode,
  messageStructure,
} from '@codaco/protocol-validation';

import {
  type DynamicValueChoice,
  dynamicValueChoices,
} from '../localization/dynamicValueCatalog.ts';
import { LocalizedStringField } from '../localization/LocalizedStringControl.tsx';
import { useEditingLanguage } from '../localization/ProtocolLocalization.tsx';
import { textFieldPropsFor } from '../localization/textShape.ts';
import { useDynamicValueSite } from '../localization/useDynamicValueSite.ts';
import { StageAssetBlocks } from './assetBlocks/StageAssetBlocks.tsx';
import { DynamicMessageEditor } from './dynamicText/DynamicMessageEditor.tsx';
import { EditorOwnerContext } from './dynamicText/editorEnvironment.ts';
import type { DynamicMessageSite } from './dynamicText/messageSite.ts';
import { namingFor } from './dynamicText/valueNaming.ts';

const PLAIN_LINE: LocalizedTextShape = { format: 'plain', lines: 'single' };

/**
 * `message` as a message that shows no values: each value written as the
 * name its pill shows, in brackets. For text a preview hands to a control
 * that takes only words (a scale's end labels), which has no participant to
 * fill a value in with.
 */
export const messageWithValueNames = (
  message: string,
  nameOf: (argument: string) => string,
): string => {
  const structure = messageStructure(message);
  if (!('nodes' in structure)) return message;
  const write = (
    nodes: readonly MessageNode[],
    plural: string | undefined,
  ): string =>
    nodes
      .map((node) => {
        switch (node.kind) {
          case 'text':
            return node.text;
          case 'argument':
            return `[${nameOf(node.name)}]`;
          case 'count':
            return plural === undefined ? '#' : `[${nameOf(plural)}]`;
          case 'switch':
            return `[${nameOf(node.argument)}]`;
          default: {
            const unhandled: never = node;
            throw new Error('Unhandled message node', { cause: unhandled });
          }
        }
      })
      .join('');
  return escapeMessageText(write(structure.nodes, undefined));
};

/**
 * The name each value text at `site` can show is shown as, by its name in the
 * text.
 */
export function useDynamicValueNames(
  site: Pick<DynamicMessageSite, 'context' | 'conditions'>,
): (argument: string) => string {
  const intl = useAppIntl();
  const { context } = site;
  const codebook = site.conditions?.codebook;
  const conditions = site.conditions?.values;
  return useMemo(() => {
    const naming = namingFor(intl, { context, codebook, conditions });
    const choiceByName = new Map<string, DynamicValueChoice>(
      dynamicValueChoices(context).map((choice) => [choice.name, choice]),
    );
    return (argument: string) => {
      const choice = choiceByName.get(argument);
      // Written into the preview's text, so the words alone.
      return presentationalTextValue(
        choice === undefined
          ? naming.recordedLabel(argument)
          : naming.valueLabel(choice),
      );
    };
  }, [intl, context, codebook, conditions]);
}

type DynamicTextFieldProps = CreateFormFieldProps<
  LocalizedString,
  'div',
  {
    'id': string;
    'name': string;
    'aria-describedby': string;
    /** Where the text sits, which decides what it can show. */
    'dynamicValues': DynamicValueSite;
    /**
     * For built-in wording: the contextual values that Network Canvas
     * supplies where it is shown, as its field declares them (see
     * `contextual-values.ts`), which its Attribute menu offers and some of
     * which it must show.
     */
    'contextualValues'?: ContextualBinding;
    /**
     * Where the text sits in the row a dialog edits, for a form field's
     * caption (such as `['prompt']`): which fields come before it decides
     * which answers it can show.
     */
    'fieldPath'?: readonly string[];
    /**
     * What the text may hold, as its field declares it (see
     * `markdownTextShapeAt`); one plain line when absent.
     */
    'shape'?: LocalizedTextShape;
    'placeholder'?: string;
    'autoFocus'?: boolean;
    'hideUntranslatedNote'?: boolean;
  }
>;

/**
 * Text a participant reads, in each of the protocol's languages, that can
 * show values the interview fills in: the participant's answers, the people
 * a question is about, their Labels and dynamic attributes, and today's
 * date. What it can show depends on where it sits (`dynamicValues`), by the
 * same rules the protocol is validated by.
 *
 * Built-in wording can also show the contextual values of its binding
 * (`contextualValues`). Interface text (the `interfaceText` site) belongs to
 * no stage: it shows only those and the attributes of the interview, and its
 * logic chooses by them alone, so it writes no conditions or functions.
 */
export default function DynamicTextField({
  id,
  name,
  value,
  onChange,
  disabled,
  readOnly,
  'dynamicValues': siteKind,
  contextualValues,
  fieldPath,
  shape = PLAIN_LINE,
  placeholder,
  autoFocus,
  hideUntranslatedNote,
  'aria-describedby': ariaDescribedBy,
  'aria-labelledby': ariaLabelledBy,
  'aria-invalid': ariaInvalid,
  'aria-required': ariaRequired,
}: DynamicTextFieldProps) {
  const interfaceText = siteKind === 'interfaceText';
  // Interface text is not the stage's: the stage's site is read only so that
  // every field calls the same hooks.
  const siteState = useDynamicValueSite(
    interfaceText ? 'stageText' : siteKind,
    fieldPath,
  );
  const site: DynamicMessageSite = interfaceText
    ? {
        context: interfaceTextValueContext(
          contextualValues,
          siteState.conditions?.codebook,
        ),
      }
    : {
        context:
          contextualValues === undefined
            ? siteState.context
            : { ...siteState.context, contextual: contextualValues },
        conditions: siteState.conditions,
      };
  const {
    markdown,
    singleLine,
    assetBlocks: holdsAssetBlocks,
    topHeadingLevel,
  } = textFieldPropsFor(shape);
  const { editingLocale } = useEditingLanguage();

  return (
    <StageAssetBlocks enabled={holdsAssetBlocks}>
      {(assetBlocks) => (
        <LocalizedStringField
          value={value}
          onChange={onChange}
          hideUntranslatedNote={hideUntranslatedNote}
        >
          {(translation) => {
            const editor = (
              <DynamicMessageEditor
                id={id}
                name={name}
                ariaDescribedBy={ariaDescribedBy}
                ariaLabelledBy={ariaLabelledBy}
                ariaInvalid={ariaInvalid}
                ariaRequired={ariaRequired === true}
                placeholder={placeholder}
                autoFocus={autoFocus}
                disabled={disabled}
                readOnly={readOnly === true || translation.readOnly}
                markdown={markdown}
                singleLine={singleLine}
                {...(topHeadingLevel !== undefined && { topHeadingLevel })}
                {...(assetBlocks !== undefined && { assetBlocks })}
                message={translation.message}
                onMessageChange={translation.onMessageChange}
                locale={editingLocale}
                site={site}
                showsProblems={siteState.codebookRead}
              />
            );
            // No stage owns interface text, so the stage's conditions and
            // functions are not its own.
            return interfaceText ? (
              <EditorOwnerContext value={null}>{editor}</EditorOwnerContext>
            ) : (
              editor
            );
          }}
        </LocalizedStringField>
      )}
    </StageAssetBlocks>
  );
}
