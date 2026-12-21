import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type {
  RichTextInsertState,
  RichTextVersionPlace,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import {
  type MissingContextualValue,
  TRUE_CASE,
} from '@codaco/protocol-validation';

import {
  inlineLogicMetaOf,
  OTHERWISE_VERSION,
} from '../../localization/messageDocument.ts';
import VariablePickerList, {
  type VariablePickerGroup,
} from '../VariablePickerList.tsx';
import {
  ATTRIBUTE_MENU_LABEL,
  AttributeMenuButton,
  useAttributeMenuState,
} from './AttributeMenuButton.tsx';
import { useCodebookDefinitionSlot } from './codebookDefinitionSlot.ts';
import {
  type DynamicTextEnvironment,
  type FunctionParameterSource,
  useDynamicTextEnvironment,
} from './editorEnvironment.ts';
import { entityGroups, parseFunctionRow } from './entityGroups.ts';
import { functionParameters } from './functionCatalog.ts';
import { functionValueName, newPill } from './functionPill.ts';

const requiredMessages = defineMessages({
  required: {
    id: 'protocolBuilder.localizedMessage.required',
    defaultMessage: 'Required in this wording',
    description:
      'Note under an entry in the Attribute menu, such as the name of the person, while the researcher edits wording supplied by Network Canvas. Shown when the version of the wording being written must include the entry and does not include it yet.',
  },
  requiredMissing: {
    id: 'protocolBuilder.localizedMessage.requiredMissing',
    defaultMessage: 'This wording is missing something that it requires',
    description:
      'Read by a screen reader as the description of the Attribute button of the toolbar, above wording supplied by Network Canvas, while the version of the wording being written lacks something that it must include, such as the name of the person. The button shows a dot for sighted users.',
  },
});

/**
 * Whether the version of the wording that the caret is in (`place`, the
 * versions of inline logic around it, outermost first) is one that `where`
 * names: for each Boolean or categorical value that `where` lists, logic on
 * that value around the caret is in the version for its case. Logic on a
 * value that does not surround the caret stands for every case. The version
 * for any other answer stands for `false` of a Boolean value, and for any
 * case of a categorical value that the logic does not give a version.
 */
const isPlaceWhere = (
  place: readonly RichTextVersionPlace[],
  where: MissingContextualValue['where'],
): boolean =>
  Object.entries(where).every(([name, key]) =>
    place.every(({ meta, key: version }) => {
      const logic = inlineLogicMetaOf(meta);
      if (logic?.kind !== 'answers' || logic.value !== name) return true;
      return (
        version === key || (version === OTHERWISE_VERSION && key !== TRUE_CASE)
      );
    }),
  );

/**
 * The Attribute button of a text editor's toolbar, and the list it opens:
 * every value that text here can show. The list also opens where `{` is
 * typed, and the value chosen then replaces the `{`. In number wording, the
 * attribute that it counts puts in the number (`counted`).
 *
 * In built-in wording, a contextual attribute that the version at the caret
 * must show and does not (`missing`) is marked "Required in this wording",
 * and the button carries a dot.
 *
 * A function goes into the text at once, with the initial values of its
 * parameters in its pill's data; a function with parameters takes the
 * keyboard in its first slot, where they are written. The editor writes its
 * uses to the owner once they are valid.
 */
export function AttributeMenu({
  insert,
  counted,
  missing = [],
}: Readonly<{
  insert: RichTextInsertState;
  /**
   * For built-in wording: each contextual attribute that some version of the
   * wording must show and does not, with the versions that must show it
   * (`missingContextualValuesOf`).
   */
  missing?: readonly MissingContextualValue[];
  /**
   * For number wording: the attribute whose number it is worded for (its
   * value name), and the value that stands for that number in a version
   * (`#`). Choosing the attribute puts in the number.
   */
  counted?: Readonly<{ name: string; valueId: string }>;
}>) {
  const intl = useAppIntl();
  const { commands } = insert;
  const state = useAttributeMenuState(insert);
  const environment = useDynamicTextEnvironment();
  const nodeTypes = Object.keys(environment.codebook?.node ?? {});
  // Judged where the text goes: the version that the menu was opened in by
  // typing, or the one that the toolbar acts on.
  const required = new Set(
    missing.flatMap(({ name, where }) =>
      isPlaceWhere(insert.versionPlace, where) ? [name] : [],
    ),
  );

  return (
    <AttributeMenuButton
      insert={insert}
      state={state}
      {...(required.size > 0 && {
        missing: intl.formatMessage(requiredMessages.requiredMissing),
      })}
    >
      <AttributeList
        label={ATTRIBUTE_MENU_LABEL}
        required={required}
        onSelect={(name) => {
          state.setMenuOpen(false);
          const row = parseFunctionRow(name);
          if (row === undefined) {
            commands.insertInlineValue(
              counted !== undefined && name === counted.name
                ? counted.valueId
                : name,
            );
            return;
          }
          const { id, data } = newPill(row.kind, row.role, nodeTypes);
          commands.insertInlineValue(functionValueName(id), {
            data,
            enterSlot: functionParameters(row.kind).length > 0,
          });
        }}
        onClose={state.close}
        onCreated={(valueName) => commands.insertInlineValue(valueName)}
      />
    </AttributeMenuButton>
  );
}

/** What the parameters of a function in text can choose from. */
const parameterSourceOf = (
  environment: DynamicTextEnvironment,
): FunctionParameterSource => ({
  naming: environment.naming,
  choices: environment.choices,
  entities: environment.entities,
  codebook: environment.codebook,
  readsDynamicAttributes: true,
});

/** The search box's name, as a screen reader says it: English. */
const SEARCH_LABEL = 'Find an attribute or function';

const searchMessages = defineMessages({
  placeholder: {
    id: 'protocolBuilder.attributeMenu.searchPlaceholder',
    defaultMessage: 'Find an attribute or function…',
    description:
      'Placeholder in the search box at the top of the list of what can be inserted into text: attributes, dynamic attributes, interview attributes and functions.',
  },
});

/** The list of the Attribute menu, drawn in its popover. */
function AttributeList({
  label,
  required,
  onSelect,
  onClose,
  onCreated,
}: Readonly<{
  label: string;
  /** The values that the version at the caret must show and does not. */
  required: ReadonlySet<string>;
  onSelect: (name: string) => void;
  onClose: () => void;
  /** Puts in a dynamic attribute created from the list. */
  onCreated: (valueName: string) => void;
}>) {
  const intl = useAppIntl();
  const environment = useDynamicTextEnvironment();
  const { createDynamicAttribute } = useCodebookDefinitionSlot();
  const marker = intl.formatMessage(requiredMessages.required);
  const offered = entityGroups(intl, parameterSourceOf(environment), {
    values: true,
    // A function is stored with the owner of the text, so one can be
    // inserted only where the owner can be written.
    functions: environment.writeDefinitions !== undefined,
    ...(environment.withheldEntities !== undefined && {
      withheld: environment.withheldEntities,
    }),
    ...(createDynamicAttribute !== undefined &&
      environment.editable && {
        createDynamicAttribute: (owner) =>
          createDynamicAttribute(owner, onCreated),
      }),
  });
  const groups: VariablePickerGroup[] =
    required.size === 0
      ? offered
      : offered.map((group) => ({
          ...group,
          options: group.options.map((option) =>
            required.has(option.value) ? { ...option, marker } : option,
          ),
        }));
  return (
    <VariablePickerList
      aria-label={label}
      groups={groups}
      optionPill={(option) =>
        parseFunctionRow(option.value) === undefined
          ? environment.naming.pillFor(option.value)
          : { name: option.label, kind: 'function' }
      }
      searchPlaceholder={intl.formatMessage(searchMessages.placeholder)}
      searchLabel={SEARCH_LABEL}
      fillsHeight
      onSelect={onSelect}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    />
  );
}
