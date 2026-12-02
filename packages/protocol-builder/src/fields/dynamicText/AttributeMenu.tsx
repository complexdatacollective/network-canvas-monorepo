import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { RichTextInsertState } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import {
  type DynamicValueRole,
  dynamicValueNameFor,
  type FunctionKind,
  type FunctionUse,
} from '@codaco/protocol-validation';

import { useBackToSearch } from '../useBackToSearch.ts';
import VariablePickerList from '../VariablePickerList.tsx';
import {
  ATTRIBUTE_MENU_LABEL,
  AttributeMenuButton,
  useAttributeMenuState,
} from './AttributeMenuButton.tsx';
import { useCodebookDefinitionSlot } from './codebookDefinitionSlot.ts';
import {
  type DynamicTextEnvironment,
  type FunctionSettingsSource,
  useDynamicTextEnvironment,
} from './editorEnvironment.ts';
import {
  entityGroups,
  opensFunctionSettings,
  parseFunctionRow,
} from './entityGroups.ts';
import { FUNCTION_CATALOG, functionUseAddition } from './functionCatalog.ts';
import { FunctionInsertStep, functionUseOfDraft } from './FunctionPopover.tsx';

/**
 * The Attribute button of a text editor's toolbar, and the list it opens:
 * every value that text here can show. The list also opens where `{` is
 * typed, and the value chosen then replaces the `{`. In number wording, the
 * attribute that it counts puts in the number (`counted`).
 */
export function AttributeMenu({
  insert,
  counted,
}: Readonly<{
  insert: RichTextInsertState;
  /**
   * For number wording: the attribute whose number it is worded for (its
   * value name), and the value that stands for that number in a version
   * (`#`). Choosing the attribute puts in the number.
   */
  counted?: Readonly<{ name: string; valueId: string }>;
}>) {
  const { commands } = insert;
  const state = useAttributeMenuState(insert);
  const environment = useDynamicTextEnvironment();
  const [step, setStep] = useState<FunctionStep | undefined>(undefined);
  // The keyboard goes back to the search box as a function's settings go
  // back to the list (the settings take it as they open).
  const { container: searchContainer, back: backToSearch } = useBackToSearch(
    step !== undefined,
  );
  const { writeDefinitions } = environment;
  // A menu that closes forgets the function whose settings it showed.
  // Adjusted while rendering, as React documents for state that follows
  // another.
  const open = state.menuOpen || insert.trigger !== null;
  if (!open && step !== undefined) setStep(undefined);

  // The text is changed first and the owner after it, as the field hands
  // the editor its own document back only while it writes the message.
  const insertFunction = (use: FunctionUse) => {
    if (writeDefinitions === undefined) return;
    const { id, add } = functionUseAddition(use);
    commands.insertInlineValue(dynamicValueNameFor({ kind: 'function', id }));
    writeDefinitions(add);
  };
  const close = () => {
    setStep(undefined);
    state.close();
  };

  return (
    <AttributeMenuButton insert={insert} state={state}>
      <div ref={searchContainer} className="contents">
        {step === undefined ? (
          <AttributeList
            label={ATTRIBUTE_MENU_LABEL}
            onSelect={(name) => {
              const row = parseFunctionRow(name);
              if (row === undefined) {
                state.setMenuOpen(false);
                commands.insertInlineValue(
                  counted !== undefined && name === counted.name
                    ? counted.valueId
                    : name,
                );
                return;
              }
              if (FUNCTION_CATALOG[row.kind].parameters.length > 0) {
                setStep(row);
                return;
              }
              // A function with no settings goes in at once.
              const use = functionUseOfDraft(row.kind, row.role, {});
              state.setMenuOpen(false);
              if (use !== undefined) insertFunction(use);
            }}
            onClose={close}
            onCreated={(valueName) => commands.insertInlineValue(valueName)}
          />
        ) : (
          <FunctionInsertStep
            kind={step.kind}
            role={step.role}
            source={settingsSourceOf(environment)}
            onBack={() => {
              backToSearch();
              setStep(undefined);
            }}
            onInsert={(use) => {
              insertFunction(use);
              close();
            }}
          />
        )}
      </div>
    </AttributeMenuButton>
  );
}

/** A function chosen from the list, whose settings are being chosen. */
type FunctionStep = Readonly<{
  kind: FunctionKind;
  role: DynamicValueRole | undefined;
}>;

/** What the settings of a function in text can choose from. */
const settingsSourceOf = (
  environment: DynamicTextEnvironment,
): FunctionSettingsSource => ({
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
  onSelect,
  onClose,
  onCreated,
}: Readonly<{
  label: string;
  onSelect: (name: string) => void;
  onClose: () => void;
  /** Puts in a dynamic attribute created from the list. */
  onCreated: (valueName: string) => void;
}>) {
  const intl = useAppIntl();
  const environment = useDynamicTextEnvironment();
  const { createDynamicAttribute } = useCodebookDefinitionSlot();
  const groups = entityGroups(intl, settingsSourceOf(environment), {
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
  return (
    <VariablePickerList
      aria-label={label}
      groups={groups}
      optionPill={(option) =>
        parseFunctionRow(option.value) === undefined
          ? environment.naming.pillFor(option.value)
          : { name: option.label, kind: 'function' }
      }
      opensStep={opensFunctionSettings}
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
