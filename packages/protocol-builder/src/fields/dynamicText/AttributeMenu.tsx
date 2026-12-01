import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { RichTextInsertState } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import type { DynamicValueRole } from '@codaco/protocol-validation';

import {
  type DynamicValueChoice,
  isFlagChoice,
} from '../../localization/dynamicValueCatalog.ts';
import { attributeGroupMessages } from '../attributeGroups.ts';
import type { VariablePickerOption } from '../VariablePickerField.tsx';
import VariablePickerList, {
  type VariablePickerGroup,
} from '../VariablePickerList.tsx';
import { variablePillKindOf } from '../VariablePill.tsx';
import {
  ATTRIBUTE_MENU_LABEL,
  AttributeMenuButton,
  useAttributeMenuState,
} from './AttributeMenuButton.tsx';
import {
  type DynamicTextEnvironment,
  useDynamicTextEnvironment,
} from './editorEnvironment.ts';

const messages = defineMessages({
  needsAnswerLabels: {
    id: 'protocolBuilder.dynamicText.needsAnswerLabels',
    defaultMessage: 'Add labels for its yes and no answers first',
    description:
      'Second line of an entry in the insert-a-value menu that cannot be chosen yet. The entry is a yes-or-no attribute without its own words for its two answers, so the text has nothing in the protocol’s languages to show for it. The researcher can add those words where the attribute is set up.',
  },
  switchHasNoLabels: {
    id: 'protocolBuilder.attributeMenu.switchHasNoLabels',
    defaultMessage:
      'A Toggle has no labels for its answers. Use logic that shows different wording for each answer instead.',
    description:
      'Shown under an entry in the attribute list of a text editor that cannot be chosen. The entry is a yes-or-no attribute answered with a Toggle (Architect’s name for a single on/off switch, kept as the one word “Toggle” as elsewhere in Architect), which has no labels for its two answers, so the text cannot show the answer itself. Logic in the text can show different wording for each answer.',
  },
});

/** The group of the attribute list that a value is listed in. */
type GroupId =
  | 'node'
  | 'edge'
  | 'firstNode'
  | 'secondNode'
  | 'ego'
  | 'interview';

const GROUP_ORDER: readonly GroupId[] = [
  'node',
  'edge',
  'firstNode',
  'secondNode',
  'ego',
  'interview',
];

const groupOfRole = (role: DynamicValueRole | undefined): GroupId => {
  switch (role) {
    case undefined:
      return 'interview';
    case 'ego':
      return 'ego';
    case 'edge':
      return 'edge';
    case 'dyadSource':
    case 'edgeFrom':
      return 'firstNode';
    case 'dyadTarget':
    case 'edgeTo':
      return 'secondNode';
    case 'node':
    case 'focal':
    default:
      return 'node';
  }
};

const unavailableReasonOf = (
  intl: IntlShape,
  choice: DynamicValueChoice,
): string | undefined => {
  switch (choice.unshowable) {
    case 'needsLabels':
      return intl.formatMessage(messages.needsAnswerLabels);
    case 'switch':
      return intl.formatMessage(messages.switchHasNoLabels);
    case undefined:
    default:
      return undefined;
  }
};

/**
 * The groups of the attribute list: each value that text here can show,
 * under the heading of whose it is, then the interview's own values. A value
 * that cannot be shown stays in its place, with the reason.
 */
const attributeMenuGroups = (
  intl: IntlShape,
  environment: DynamicTextEnvironment,
): VariablePickerGroup[] => {
  const options = new Map<GroupId, VariablePickerOption[]>(
    GROUP_ORDER.map((id) => [id, []]),
  );
  for (const choice of environment.choices) {
    // A condition only chooses wording; it is never shown.
    if (isFlagChoice(choice)) continue;
    const type = variablePillKindOf(choice.variableType);
    const reason = unavailableReasonOf(intl, choice);
    options.get(groupOfRole(choice.role))?.push({
      value: choice.name,
      label: presentationalTextValue(environment.naming.valueLabel(choice)),
      ...(type !== undefined && { type }),
      ...(reason !== undefined && { unavailableReason: reason }),
    });
  }
  return GROUP_ORDER.flatMap((id): VariablePickerGroup[] => {
    const listed = options.get(id) ?? [];
    if (listed.length === 0) return [];
    return [
      {
        id,
        label: intl.formatMessage(attributeGroupMessages[id]),
        options: listed,
      },
    ];
  });
};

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
  return (
    <AttributeMenuButton insert={insert} state={state}>
      <AttributeList
        label={ATTRIBUTE_MENU_LABEL}
        onSelect={(name) => {
          state.setMenuOpen(false);
          commands.insertInlineValue(
            counted !== undefined && name === counted.name
              ? counted.valueId
              : name,
          );
        }}
        onClose={state.close}
      />
    </AttributeMenuButton>
  );
}

/** The list of the Attribute menu, drawn in its popover. */
function AttributeList({
  label,
  onSelect,
  onClose,
}: Readonly<{
  label: string;
  onSelect: (name: string) => void;
  onClose: () => void;
}>) {
  const intl = useAppIntl();
  const environment = useDynamicTextEnvironment();
  return (
    <VariablePickerList
      aria-label={label}
      groups={attributeMenuGroups(intl, environment)}
      optionPill={(option) => environment.naming.pillFor(option.value)}
      onSelect={onSelect}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    />
  );
}
