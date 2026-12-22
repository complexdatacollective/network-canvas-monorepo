import { Combobox } from '@base-ui/react/combobox';
import { Check, Info, Plus, SearchIcon, TriangleAlert } from 'lucide-react';
import {
  type ComponentPropsWithRef,
  Fragment,
  type ReactNode,
  useCallback,
  useId,
  useMemo,
  useState,
} from 'react';

import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import { usePortalContainer } from '@codaco/fresco-ui/PortalContainer';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import Spinner from '@codaco/fresco-ui/Spinner';
import {
  dropdownItemVariants,
  popupWidthVariants,
} from '@codaco/fresco-ui/styles/controlVariants';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { fuzzyMatchScore } from '@codaco/fresco-ui/utils/fuzzyMatch';
import {
  normalizeCodebookName,
  normalizeForComparison,
} from '@codaco/shared-consts';

import { variableTypeLabel } from '../codebook/variableTypeLabels.ts';
import { protocolAuthoringLinks } from '../interfaces/documentation.ts';
import { isVariableType, type RuleAttributeType } from '../rules/operators.ts';
import {
  variableNameRefusal,
  type VariableNameScope,
} from './variableNameRules.ts';
import type {
  CreateOptionOutcome,
  VariablePickerOption,
} from './VariablePickerField.tsx';
import {
  VariableKindMark,
  variableKindEnglishName,
  VariablePill,
  type VariablePillProps,
} from './VariablePill.tsx';

/**
 * A titled group of attributes. The headings come from `attributeGroups.ts`,
 * and a list that groups by entity draws the entity's heading with
 * `entityHeading`, so every list names its groups in the same words.
 */
export type VariablePickerGroup = Readonly<{
  id: string;
  label: string;
  options: readonly VariablePickerOption[];
  /**
   * The entity that the group is part of (the Insert attribute menu's
   * "First node", "Participant"…), whose heading is drawn once, above the
   * first of the groups that name it in a row. `color` is the colour of its
   * type, drawn as a dot beside it.
   */
  entity?: Readonly<{ id: string; label: string; color?: string }>;
  /**
   * Whether the options keep the order in which they are given (a Label
   * before the other dynamic attributes, functions in the order of the
   * catalogue) rather than being sorted by name.
   */
  ordered?: boolean;
  /**
   * The one row at the end of the group that does something other than
   * choose an option, such as creating a dynamic attribute. Shown while
   * nothing is searched for. Choosing it calls `onAction` and closes the
   * list.
   */
  action?: Readonly<{
    label: string;
    description?: string;
    onAction: () => void;
  }>;
}>;

/** One of the list's own `actions`. */
export type PickerListAction = Readonly<{
  id: string;
  label: string;
  description?: string;
  /** Drawn before the label; a plus sign by default. */
  icon?: ReactNode;
  onAction: () => void;
}>;

export type VariablePickerListProps = Readonly<{
  /** Attributes listed without a heading, before any group. */
  'options'?: readonly VariablePickerOption[];
  /** Attributes listed under headings, in this order, after `options`. */
  'groups'?: readonly VariablePickerGroup[];
  /**
   * Rows after the attributes that can be chosen that do something other than
   * choose one, such as leaving a setting without an attribute. Shown while
   * nothing is searched for. Choosing one calls its `onAction` and closes the
   * list.
   */
  'actions'?: readonly PickerListAction[];
  /**
   * How a row draws its attribute, where the name and the type are not enough:
   * a dynamic attribute's row shows its values.
   */
  'optionPill'?: (option: VariablePickerOption) => VariablePillProps;
  /**
   * Whether choosing `option` opens a step of its own (the settings of a
   * function) rather than choosing it at once: the list then calls
   * `onSelect` and stays open, for the caller to draw the step.
   */
  'opensStep'?: (option: VariablePickerOption) => boolean;
  /**
   * What the search box says, where the list contains more than attributes;
   * `searchLabel` is its accessible name, in English.
   */
  'searchPlaceholder'?: string;
  'searchLabel'?: string;
  /** The attribute held now, which the list marks with a check. */
  'value'?: string;
  /**
   * What the search box starts with: the characters typed where the list
   * was opened from (a chip in a function's pill).
   */
  'initialQuery'?: string;
  /** An attribute that can be chosen has been chosen. */
  'onSelect': (value: string) => void;
  /** See `VariablePickerField`'s prop of the same name. */
  'onCreateOption'?: (variableName: string) => Promise<CreateOptionOutcome>;
  'nameScope'?: VariableNameScope;
  'newVariableType'?: string;
  /** See `VariablePickerField`'s prop of the same name. */
  'nameRefusal'?: (typedName: string) => string | undefined;
  /**
   * The sentences the list says, where the thing it chooses is not an
   * attribute (a layout). Module-level, so the list is not re-rendered for a
   * new object every time its caller is.
   */
  'wording'?: PickerListWording;
  /** Said when there are no attributes at all and none may be created. */
  'emptyMessage'?: string;
  /**
   * Whether the list, drawn in place, takes the height that its container
   * leaves it rather than a fixed most (a popover that is itself limited to
   * the room on screen, such as the Attribute menu's).
   */
  'fillsHeight'?: boolean;
  /**
   * The trigger that opens the list in its own popup, as a `Combobox.Trigger`.
   * Absent: the list is drawn in place, open, for a caller that puts it inside
   * its own popover (the Attribute menu, the field picker).
   */
  'trigger'?: ReactNode;
  /** Whether the popup is open. Ignored when the list is drawn in place. */
  'open'?: boolean;
  /**
   * The list asks to open or close: after a choice, a create or an action,
   * and on Escape. A list drawn in place asks to close in the same moments.
   */
  'onOpenChange'?: (open: boolean) => void;
  /**
   * Names the list, and its popup or place; `aria-label` "Attributes" when
   * neither is given.
   */
  'aria-labelledby'?: string;
  'aria-label'?: string;
}>;

const messages = defineMessages({
  emptyState: {
    id: 'protocolBuilder.variablePicker.emptyState',
    defaultMessage: 'No attributes are available to choose from.',
    description:
      'Shown in place of the control when nothing can be picked — the caller offered no attributes at all and does not allow one to be created. An attribute is a variable the protocol’s codebook defines. Callers that can say something more specific pass their own sentence instead.',
  },
  searchPlaceholder: {
    id: 'protocolBuilder.variablePicker.searchPlaceholder',
    defaultMessage: 'Find or create an attribute…',
    description:
      'Placeholder in the search box at the top of the attribute list, where this control allows a new attribute to be created.',
  },
  searchOnlyPlaceholder: {
    id: 'protocolBuilder.variablePicker.searchOnlyPlaceholder',
    defaultMessage: 'Find an attribute…',
    description:
      'Placeholder in the search box at the top of the attribute list, where this control only chooses from attributes that already exist.',
  },
  unavailableHeading: {
    id: 'protocolBuilder.variablePicker.unavailableHeading',
    defaultMessage: 'Not available here',
    description:
      'Heading in the attribute list, above the attributes that exist but cannot be chosen for this setting. Choosing one of them shows a sentence saying why.',
  },
  noneAvailable: {
    id: 'protocolBuilder.variablePicker.noneAvailable',
    defaultMessage:
      'None of the attributes below can be used here. Choose one to see why.',
    description:
      'Shown at the top of the attribute list when the codebook has attributes but none of them can be chosen for this setting, and this control does not allow an attribute to be created. Choosing one of the attributes shows a sentence saying why it cannot be used.',
  },
  noneAvailableCreate: {
    id: 'protocolBuilder.variablePicker.noneAvailableCreate',
    defaultMessage:
      'None of the attributes below can be used here. Type a name above to create a new attribute, or choose one below to see why it cannot be used.',
    description:
      'Shown at the top of the attribute list when the codebook has attributes but none of them can be chosen for this setting, and this control allows a new attribute to be created from the search box above the list.',
  },
  noMatches: {
    id: 'protocolBuilder.variablePicker.noMatches',
    defaultMessage: 'No attributes match “{query}”.',
    description:
      'Shown in the attribute list when no attribute matches what the researcher typed in the search box, and this control does not allow an attribute to be created. query is what they typed and is not translated.',
  },
  firstAttribute: {
    id: 'protocolBuilder.variablePicker.firstAttribute',
    defaultMessage:
      'Nothing has been recorded about this type yet. Type a name above to create the first attribute, and see the <docs>documentation on attribute naming</docs> for what makes a good one.',
    description:
      'Shown in the attribute list when the protocol’s codebook contains nothing this control can offer and the researcher may create an attribute. The text inside the docs tag is the words of a link to the Network Canvas documentation and must read as part of the sentence.',
  },
  createHint: {
    id: 'protocolBuilder.variablePicker.createHint',
    defaultMessage: 'Type a name in the search box to create a new attribute.',
    description:
      'Shown at the bottom of the attribute list while the search box is empty, where this control allows a new attribute to be created. Typing a name adds a row that creates an attribute with that name.',
  },
  createRow: {
    id: 'protocolBuilder.variablePicker.createRow',
    defaultMessage: 'Create “{attributeName}”',
    description:
      'First row of the attribute list, offering to add an attribute under the name the researcher has typed into the search box. attributeName is what they typed and is not translated.',
  },
  createRowBusy: {
    id: 'protocolBuilder.variablePicker.createRowBusy',
    defaultMessage: 'Creating “{attributeName}”…',
    description:
      'The first row of the attribute list while the attribute the researcher asked for is being added to the codebook — the protocol’s definition of what an interview records. attributeName is the name they typed and is not translated.',
  },
  createRowType: {
    id: 'protocolBuilder.variablePicker.createRowType',
    defaultMessage: 'New {typeName} attribute',
    description:
      'Second line of the row that creates an attribute, naming the kind of answer the new attribute will record. typeName is the translated name of that kind, such as Boolean, Text or Date, as the codebook editor names it.',
  },
  createRowUntyped: {
    id: 'protocolBuilder.variablePicker.createRowUntyped',
    defaultMessage: 'New attribute',
    description:
      'Second line of the row that creates an attribute, when the kind of answer that the new attribute will record is chosen later.',
  },
  createRowInvalidName: {
    id: 'protocolBuilder.variablePicker.createRowInvalidName',
    defaultMessage: 'An attribute cannot be named “{attributeName}”',
    description:
      'First row of the attribute list, switched off because the name typed into the search box cannot be used. A second line below it gives the reason. attributeName is what the researcher typed and is not translated.',
  },
});

/**
 * Said when there is nothing to choose and nothing may be created: by the list
 * above its rows, and by the field in place of its control.
 */
export const emptyAttributeListMessage = messages.emptyState;

/**
 * Replacement sentences for a list of something other than attributes, each
 * taking the same values as the sentence it replaces.
 */
export type PickerListWording = Partial<
  Record<keyof typeof messages, MessageDescriptor>
>;

/**
 * The value of the create row. No attribute id can be it: a protocol mints ids
 * from printable characters, and this one starts with a NUL.
 */
const CREATE_VALUE = '\u0000create';

/**
 * Marks the popup, so that the field's blur handling and tests can tell the
 * picker's own popup from any dialog that it is opened inside.
 */
export const VARIABLE_PICKER_POPUP_MARKER = 'data-attribute-picker-popup';

/**
 * Base UI's `Combobox.Root` hands `autoHighlight: 'always'` (highlight the
 * first row as soon as the list opens) on to the combobox under it, which
 * documents it, but types the prop as a boolean.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Base UI 1.9 forwards 'always' to AriaCombobox; ComboboxRoot narrows its type
const HIGHLIGHT_FIRST_ON_OPEN = { autoHighlight: 'always' } as unknown as {
  autoHighlight: boolean;
};

const ITEM_CLASSES = cx(
  dropdownItemVariants(),
  'items-start gap-2 py-1.5',
  // An unavailable row is reachable with the arrow keys, so it keeps the
  // highlight, but it does not invite a click with a pointer cursor.
  'aria-disabled:cursor-default',
);

/**
 * The heading of a top-level section of the list: an entity (Focal node,
 * Participant), the interview, or a group that belongs to neither.
 */
const SECTION_HEADING_CLASSES =
  'font-heading flex items-center gap-2 px-4 pt-2 pb-1 text-lg font-extrabold';

/**
 * The heading of a part of a section (Attributes, Dynamic attributes,
 * Functions), and of the attributes that are not available here.
 */
const SUBSECTION_HEADING_CLASSES =
  'px-4 py-1.5 text-xs font-semibold tracking-wide text-current/70 uppercase';

/**
 * The link inside the invitation to make a first attribute.
 *
 * A tag inside the sentence rather than markup around a fragment of it, so a
 * translator moves the whole clause with its link. Defined once at module
 * level: a tag function written inline is a component defined during render.
 */
const firstAttributeTags = {
  docs: (chunks: ReactNode) => (
    <NativeLink
      key="docs"
      href={protocolAuthoringLinks.attributeNaming}
      target="_blank"
      rel="noopener noreferrer"
    >
      {chunks}
    </NativeLink>
  ),
};

/**
 * What a screen reader is told about the kind of answer an attribute records,
 * or that a row is a layout.
 */
export const typeDescriptionFor = (type: RuleAttributeType | undefined) => {
  if (type === undefined) return undefined;
  if (type === 'layout') return 'Layout';
  return `Attribute type: ${variableKindEnglishName(type)}`;
};

/** The pill of an option, wherever the picker draws one. */
export const optionPillProps = (
  option: VariablePickerOption,
  optionPill: VariablePickerListProps['optionPill'],
): VariablePillProps => ({
  name: option.label,
  ...(option.type === undefined ? {} : { kind: option.type }),
  ...optionPill?.(option),
  size: 'md',
});

/** Every option of the list, grouped or not. */
export const allPickerOptions = ({
  options = [],
  groups = [],
}: Pick<VariablePickerListProps, 'options' | 'groups'>) => [
  ...options,
  ...groups.flatMap((group) => group.options),
];

/**
 * Brings a reason into view as it appears: under the last row of a list that
 * scrolls, it would otherwise open below the visible part. (jsdom has no
 * `scrollIntoView`.)
 */
const scrollToReason = (element: HTMLElement | null) => {
  if (element !== null && 'scrollIntoView' in element) {
    element.scrollIntoView({ block: 'nearest' });
  }
};

/** The create that is waiting for the codebook, or that it refused. */
type CreateState =
  | Readonly<{ kind: 'busy'; name: string }>
  | Readonly<{ kind: 'refused'; name: string; message: string }>
  | undefined;

/** One part of the list as drawn: the ungrouped rows, or a group. */
type Section = Readonly<{
  id: string;
  label?: string;
  rows: readonly VariablePickerOption[];
  entity?: VariablePickerGroup['entity'];
  action?: VariablePickerGroup['action'];
}>;

/**
 * The value of a group's action row. No attribute id can be it, as with
 * `CREATE_VALUE`.
 */
const actionValue = (groupId: string) => `\u0000action:${groupId}`;

/** The value of the row of one of the list's own `actions`. */
const listActionValue = (id: string) => `\u0000list-action:${id}`;

/**
 * The searchable list of attributes that every attribute picker shows.
 *
 * Inside `VariablePickerField`'s own popup, and drawn in place inside the
 * popovers of the rich text editor (the Attribute menu and the field picker
 * of a form). The codebooks it searches are long, so the search box narrows
 * the list by a fuzzy match ("mrd" finds "married"), and each row shows what
 * kind of answer its attribute records.
 *
 * Attributes that cannot be chosen are still listed, after the ones that can,
 * under "Not available here", and choosing one shows the reason. So a
 * researcher looking for one finds it and learns why it cannot be used instead
 * of wondering where it went. Every list shows them in this way. A caller that knows what a new attribute would be for passes
 * `onCreateOption`, and the list's first row then offers to create the name
 * typed into the search box.
 */
export default function VariablePickerList(props: VariablePickerListProps) {
  const {
    options = [],
    groups = [],
    actions = [],
    optionPill,
    opensStep,
    searchPlaceholder,
    searchLabel,
    value,
    initialQuery = '',
    onSelect,
    onCreateOption,
    nameScope,
    newVariableType,
    nameRefusal,
    wording,
    emptyMessage,
    fillsHeight = false,
    trigger,
    onOpenChange,
    'aria-labelledby': ariaLabelledBy,
    'aria-label': ariaLabel,
  } = props;
  const inline = trigger === undefined;
  const open = inline || props.open === true;

  const intl = useAppIntl();
  const words = useMemo(
    () => (wording === undefined ? messages : { ...messages, ...wording }),
    [wording],
  );
  const portalContainer = usePortalContainer();
  const scopeId = useId();
  const listId = `${scopeId}-list`;
  const createTitleId = `${scopeId}-create-title`;
  const createDetailId = `${scopeId}-create-detail`;

  const [query, setQuery] = useState(initialQuery);
  /** The unavailable attribute whose reason is shown, if any. */
  const [revealed, setRevealed] = useState<string | undefined>(undefined);
  const [create, setCreate] = useState<CreateState>(undefined);
  const busy = create?.kind === 'busy';
  /** What the polite region says: a reason, or the state of a create. */
  const [announcement, setAnnouncement] = useState('');

  // A popup that closes forgets its search, its revealed reason and any
  // refusal: the next opening starts afresh. Adjusted while rendering, as
  // React documents for state that follows a changed prop.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) {
      setQuery('');
      setRevealed(undefined);
      setCreate(undefined);
    }
  }

  const everyOption = useMemo(
    () => allPickerOptions({ options, groups }),
    [groups, options],
  );

  const sections = useMemo<readonly Section[]>(() => {
    // An option matches by its own name, or by its entity's (or group's)
    // heading and its name together, so "node label" and "participant name"
    // find what they name (design §21.2). Best match first; equal matches keep their order.
    const filtered = (
      list: readonly VariablePickerOption[],
      ordered: boolean,
      entity: string | undefined,
    ) => {
      const given = ordered
        ? list
        : list.toSorted((first, second) =>
            first.label.localeCompare(second.label, intl.locale),
          );
      if (query.trim() === '') return given;
      return given
        .flatMap((option, index) => {
          const scores = [
            fuzzyMatchScore(query, option.label, intl.locale),
            entity === undefined
              ? undefined
              : fuzzyMatchScore(
                  query,
                  `${entity} ${option.label}`,
                  intl.locale,
                ),
          ].filter((score) => score !== undefined);
          return scores.length === 0
            ? []
            : [{ option, index, score: Math.min(...scores) }];
        })
        .toSorted((first, second) =>
          first.score === second.score
            ? first.index - second.index
            : first.score - second.score,
        )
        .map(({ option }) => option);
    };
    const searching = query.trim() !== '';
    // A group with nothing that matches the search is left out; a group with
    // an action is shown for it while nothing is searched for.
    return [
      { id: '', rows: filtered(options, false, undefined) },
      ...groups.map((group): Section => ({
        id: group.id,
        label: group.label,
        // A group that belongs to no entity (Contextual attributes) is
        // searched by its own heading in the same way.
        rows: filtered(
          group.options,
          group.ordered === true,
          group.entity?.label ?? group.label,
        ),
        ...(group.entity !== undefined && { entity: group.entity }),
        ...(group.action !== undefined &&
          !searching && {
            action: group.action,
          }),
      })),
    ].filter(
      (section) => section.rows.length > 0 || section.action !== undefined,
    );
  }, [groups, intl.locale, options, query]);

  const matching = sections.flatMap((section) => section.rows);
  // An attribute that cannot be chosen has left its entity's heading, so its row
  // names the entity itself where the list has more than one and the option's
  // own name does not (“First node: nickname” does).
  const severalEntities =
    new Set(groups.flatMap(({ entity }) => entity?.id ?? [])).size > 1;
  // The attributes that cannot be chosen are gathered at the end: those ruled
  // out for a reason about this setting first, then those ruled out only for
  // their type.
  const gathered = sections
    .flatMap((section) =>
      section.rows.map((option) => ({
        option,
        origin:
          option.group?.label ??
          (severalEntities &&
          section.entity !== undefined &&
          !option.label.includes(section.entity.label)
            ? section.entity.label
            : undefined),
      })),
    )
    .filter(({ option }) => option.unavailableReason !== undefined)
    .toSorted(
      (first, second) =>
        Number(first.option.unavailableForType === true) -
        Number(second.option.unavailableForType === true),
    );
  const anyAvailable = everyOption.some(
    (option) => option.unavailableReason === undefined,
  );

  // What the codebook would be asked to store: the name as typed, trimmed and
  // canonical. A leading space is not a different attribute, and a search of
  // spaces alone has nothing to create.
  const typedName = normalizeCodebookName(query);
  /**
   * Whether a listed attribute already goes by the typed name — asked the
   * codebook's way, so `Name` finds `name` and a decomposed `café` finds the
   * precomposed one. There is nothing to create under a name that is already
   * in the list.
   */
  const exactMatch = useMemo(() => {
    const typed = normalizeForComparison(typedName);
    return everyOption.some(
      (option) => normalizeForComparison(option.label) === typed,
    );
  }, [everyOption, typedName]);
  const offersCreate =
    onCreateOption !== undefined && typedName !== '' && !exactMatch;
  /**
   * Why the typed name cannot be created, or `undefined` while it can.
   *
   * Asked of the whole type rather than of the listed attributes, and against
   * the codebook's own rule: the codebook is what refuses the write, and a row
   * that offered a create the codebook would refuse would spend a round trip
   * to say so.
   */
  const invalidName = useMemo(
    () =>
      offersCreate
        ? nameRefusal === undefined
          ? variableNameRefusal(typedName, {
              intl,
              ...(nameScope === undefined ? {} : { scope: nameScope }),
              ...(newVariableType === undefined
                ? {}
                : { type: newVariableType }),
            })
          : nameRefusal(typedName)
        : undefined,
    [intl, nameRefusal, nameScope, newVariableType, offersCreate, typedName],
  );

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      // The answer decides what this list does next, so it is not dismissed
      // while a create is with the codebook. The write completes regardless,
      // and leaving would look like calling it off.
      if (!nextOpen && busy) return;
      onOpenChange?.(nextOpen);
    },
    [busy, onOpenChange],
  );

  const requestCreate = useCallback(async () => {
    if (onCreateOption === undefined || invalidName !== undefined || busy) {
      return;
    }
    const variableName = typedName;
    setCreate({ kind: 'busy', name: variableName });
    setAnnouncement(
      intl.formatMessage(words.createRowBusy, {
        attributeName: variableName,
      }),
    );
    let outcome: CreateOptionOutcome | undefined;
    try {
      outcome = await onCreateOption(variableName);
    } catch {
      // The caller broke the promise `onCreateOption` makes; what it means
      // for the researcher is the caller's to say, on its own surface.
      outcome = undefined;
    }
    // A refusal is ABOUT this name, so the list stays open with it still in
    // the search box, and the reason is shown on the row it was asked from.
    if (outcome?.status === 'refused') {
      setAnnouncement(outcome.message ?? '');
      setCreate(
        outcome.message === undefined
          ? undefined
          : { kind: 'refused', name: variableName, message: outcome.message },
      );
      return;
    }
    // Every other answer means the codebook now has it (or nothing is known
    // at all), and asking for it a second time would be refused for a
    // duplicate name the researcher never chose to ask for.
    setAnnouncement('');
    setCreate(undefined);
    onOpenChange?.(false);
  }, [
    busy,
    intl,
    invalidName,
    onCreateOption,
    onOpenChange,
    typedName,
    words.createRowBusy,
  ]);

  const handleValueChange = (
    next: string | null,
    details: Combobox.Root.ChangeEventDetails,
  ) => {
    // The list keeps its own choice out of the field: every outcome below is
    // decided here, and Base UI is told what happened only by the value.
    details.cancel();
    if (busy || next === null) return;
    if (next === CREATE_VALUE) {
      void requestCreate();
      return;
    }
    const acted = sections.find(
      (section) =>
        section.action !== undefined && actionValue(section.id) === next,
    );
    if (acted?.action !== undefined) {
      onOpenChange?.(false);
      acted.action.onAction();
      return;
    }
    const action = actions.find(({ id }) => listActionValue(id) === next);
    if (action !== undefined) {
      onOpenChange?.(false);
      action.onAction();
      return;
    }
    const option = everyOption.find((candidate) => candidate.value === next);
    if (option?.unavailableReason !== undefined) {
      // Base UI does nothing at all for a `disabled` item, so an unavailable
      // row is only `aria-disabled`, and choosing it is answered here: nothing
      // is selected, and the reason is shown under its pill.
      setRevealed(option.value);
      setAnnouncement(option.unavailableReason);
      return;
    }
    onSelect(next);
    // A step of its own follows, which the caller draws in the list's place.
    if (option !== undefined && opensStep?.(option) === true) return;
    onOpenChange?.(false);
  };

  const attributeRow = (option: VariablePickerOption, origin?: string) => {
    const isUnavailable = option.unavailableReason !== undefined;
    const showsReason = isUnavailable && revealed === option.value;
    const rowTypeId = `${scopeId}-${option.value}-type`;
    const rowReasonId = `${scopeId}-${option.value}-reason`;
    const rowDescriptionId = `${scopeId}-${option.value}-description`;
    const typeDescription = typeDescriptionFor(option.type);
    const describedBy =
      [
        option.description === undefined ? undefined : rowDescriptionId,
        typeDescription === undefined ? undefined : rowTypeId,
        showsReason ? rowReasonId : undefined,
      ]
        .filter((part) => part !== undefined)
        .join(' ') || undefined;
    return (
      <Combobox.Item
        key={option.value}
        value={option.value}
        aria-disabled={isUnavailable || busy || undefined}
        aria-describedby={describedBy}
        // What choosing this row would store, and the kind of answer it
        // records. The researcher's name for an attribute and the id the
        // protocol files it under are different things, and the list shows
        // only the first — so a test asserting on what a stage ends up holding
        // has nowhere else to read it.
        data-attribute-id={option.value}
        data-attribute-type={option.type}
        data-unavailable={isUnavailable || undefined}
        data-revealed={showsReason || undefined}
        data-marked={option.marker === undefined ? undefined : ''}
        className={cx(ITEM_CLASSES, 'flex-col items-stretch')}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className={cx('min-w-0 flex-1', isUnavailable && 'opacity-50')}>
            <VariablePill {...optionPillProps(option, optionPill)} />
          </span>
          {origin !== undefined && (
            // Under "Not available here" the row has left its heading, so it
            // names its group or entity itself: attributes of different node
            // types can share a name.
            <span
              dir="auto"
              data-option-group=""
              className="text-match-parent shrink-0 text-sm text-current/70"
            >
              {origin}
            </span>
          )}
          <Combobox.ItemIndicator className="flex size-5 shrink-0 items-center justify-center">
            <Check aria-hidden className="size-5" />
          </Combobox.ItemIndicator>
        </span>
        {option.description !== undefined && (
          // What the attribute is, beside it: read as the row's description.
          <span
            id={rowDescriptionId}
            aria-hidden
            className={cx(
              'ps-1 pb-1 text-xs text-current/70',
              isUnavailable && 'opacity-50',
            )}
          >
            {option.description}
          </span>
        )}
        {typeDescription !== undefined && (
          <span id={rowTypeId} hidden lang="en">
            {typeDescription}
          </span>
        )}
        {option.marker !== undefined && (
          // Part of the row's name, after the attribute's own, so that a
          // screen reader says it too.
          <span
            data-marker=""
            className="flex items-center gap-1.5 ps-1 pb-1 text-xs font-semibold"
          >
            <span
              aria-hidden
              className="bg-warning size-2 shrink-0 rounded-full"
            />
            {/* A pause between the name and the note. Screen-reader text,
                which stays English. */}
            <span className="sr-only">, </span>
            {option.marker}
          </span>
        )}
        {showsReason && (
          <span
            ref={scrollToReason}
            id={rowReasonId}
            aria-hidden
            className="flex scroll-mb-3 items-start gap-2 ps-1 pb-1 text-sm text-current/80"
          >
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0">{option.unavailableReason}</span>
          </span>
        )}
      </Combobox.Item>
    );
  };

  const createRow = () => {
    if (!offersCreate) return null;

    if (invalidName !== undefined) {
      return (
        <Combobox.Item
          value={CREATE_VALUE}
          aria-disabled
          aria-labelledby={createTitleId}
          aria-describedby={createDetailId}
          data-create-name={typedName}
          data-create-state="invalid"
          className={ITEM_CLASSES}
        >
          <TriangleAlert
            aria-hidden
            className="text-warning mt-0.5 size-5 shrink-0"
          />
          <span className="flex min-w-0 flex-col gap-1">
            <span id={createTitleId} className="font-semibold break-words">
              {intl.formatMessage(words.createRowInvalidName, {
                attributeName: typedName,
              })}
            </span>
            <span id={createDetailId} className="text-sm text-current/70">
              {invalidName}
            </span>
          </span>
        </Combobox.Item>
      );
    }

    const typeName =
      newVariableType === undefined
        ? undefined
        : variableTypeLabel(newVariableType);
    const refusal =
      create?.kind === 'refused' && create.name === typedName
        ? create.message
        : undefined;
    return (
      <Combobox.Item
        value={CREATE_VALUE}
        aria-labelledby={createTitleId}
        aria-describedby={createDetailId}
        aria-disabled={busy || undefined}
        data-create-name={typedName}
        data-create-state={
          busy ? 'busy' : refusal === undefined ? 'offered' : 'refused'
        }
        className={ITEM_CLASSES}
      >
        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center">
          {busy ? (
            <Spinner size="xs" className="m-0" />
          ) : (
            <Plus aria-hidden className="size-5" />
          )}
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <span id={createTitleId} className="font-semibold break-words">
            {intl.formatMessage(busy ? words.createRowBusy : words.createRow, {
              attributeName: typedName,
            })}
          </span>
          {refusal === undefined ? (
            <span
              id={createDetailId}
              className="flex items-center gap-2 text-sm text-current/70"
            >
              {newVariableType !== undefined &&
                isVariableType(newVariableType) && (
                  <VariableKindMark kind={newVariableType} />
                )}
              {typeName === undefined
                ? intl.formatMessage(words.createRowUntyped)
                : intl.formatMessage(words.createRowType, {
                    typeName: intl.formatMessage(typeName),
                  })}
            </span>
          ) : (
            <span
              id={createDetailId}
              className="text-destructive-ink flex items-start gap-2 text-sm"
            >
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0">{refusal}</span>
            </span>
          )}
        </span>
      </Combobox.Item>
    );
  };

  /**
   * What the list says above its rows, when it has something to say: an
   * invitation to create the first attribute, the caller's sentence when none
   * of the attributes can be chosen, or that nothing matches the search.
   */
  const listNote = (() => {
    if (query.trim() === '') {
      if (anyAvailable) return undefined;
      if (everyOption.length > 0) {
        return intl.formatMessage(
          onCreateOption === undefined
            ? words.noneAvailable
            : words.noneAvailableCreate,
        );
      }
      if (onCreateOption !== undefined) {
        return intl.formatMessage(words.firstAttribute, firstAttributeTags);
      }
      return emptyMessage ?? intl.formatMessage(words.emptyState);
    }
    if (matching.length === 0 && !offersCreate) {
      return intl.formatMessage(words.noMatches, { query: query.trim() });
    }
    return undefined;
  })();

  /** The rows of a section that can be chosen; the rest are `gathered`. */
  const shownRows = (section: Section) =>
    section.rows.filter((option) => option.unavailableReason === undefined);

  const shownActions = query.trim() === '' ? actions : [];
  const hasRows =
    offersCreate || sections.length > 0 || shownActions.length > 0;
  // The create hint stands for the create row while there is no name to
  // create: shown once there are attributes to search, which the invitation to
  // create the first one does for an empty list, and the note that none can
  // be used does when it says how to create one.
  const showsCreateHint =
    onCreateOption !== undefined &&
    query.trim() === '' &&
    everyOption.length > 0 &&
    anyAvailable;

  const actionRow = (
    rowValue: string,
    { label, description, icon }: Omit<PickerListAction, 'id' | 'onAction'>,
    groupId?: string,
  ) => {
    // Without the NUL that starts the value.
    const titleId = `${scopeId}-${rowValue.slice(1)}-title`;
    const detailId = `${scopeId}-${rowValue.slice(1)}-detail`;
    return (
      <Combobox.Item
        key={rowValue}
        value={rowValue}
        aria-labelledby={titleId}
        aria-describedby={description === undefined ? undefined : detailId}
        aria-disabled={busy || undefined}
        data-group-action={groupId}
        className={ITEM_CLASSES}
      >
        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center">
          {icon ?? <Plus aria-hidden className="size-5" />}
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <span id={titleId} className="font-semibold break-words">
            {label}
          </span>
          {description !== undefined && (
            <span id={detailId} className="text-sm text-current/70">
              {description}
            </span>
          )}
        </span>
      </Combobox.Item>
    );
  };

  let drawnBefore = offersCreate;
  let entityBefore: string | undefined;
  const sectionElements = sections.map((section) => {
    const rows = shownRows(section);
    if (rows.length === 0 && section.action === undefined) return null;
    const { entity } = section;
    // The entity's heading goes above the first of its groups, and a rule
    // goes between entities rather than between the groups of one.
    const opensEntity = entity !== undefined && entity.id !== entityBefore;
    const separated = drawnBefore && (entity === undefined || opensEntity);
    drawnBefore = true;
    entityBefore = entity?.id;
    if (section.label === undefined) {
      return (
        <Fragment key="ungrouped">
          {rows.map((option) => attributeRow(option))}
        </Fragment>
      );
    }
    return (
      <Combobox.Group
        key={section.id}
        data-attribute-group={section.id}
        data-entity={entity?.id}
        className={cx(
          'flex flex-col',
          separated && 'border-outline mt-2 border-t pt-2',
        )}
      >
        {entity === undefined ? (
          <Combobox.GroupLabel className={SECTION_HEADING_CLASSES}>
            {section.label}
          </Combobox.GroupLabel>
        ) : (
          <>
            {/* Each group of an entity is named with it, as one string: the
                drawn heading and group name are separate boxes, which a
                browser would join with a stray space. The label is
                aria-hidden (Base UI), so a browser names the group with all
                of its text, hidden or not; the drawn boxes stay outside it.
                Screen-reader text, which stays English. */}
            <Combobox.GroupLabel className="sr-only">
              {`${entity.label}, ${section.label}`}
            </Combobox.GroupLabel>
            <div aria-hidden className="flex flex-col">
              {opensEntity && (
                <span
                  data-entity-heading={entity.id}
                  className={SECTION_HEADING_CLASSES}
                >
                  {entity.color !== undefined && (
                    <span
                      className="size-3 shrink-0 rounded-full"
                      style={{ backgroundColor: entity.color }}
                    />
                  )}
                  {entity.label}
                </span>
              )}
              <span className={SUBSECTION_HEADING_CLASSES}>
                {section.label}
              </span>
            </div>
          </>
        )}
        {rows.map((option) => attributeRow(option))}
        {section.action !== undefined &&
          actionRow(actionValue(section.id), section.action, section.id)}
      </Combobox.Group>
    );
  });
  const actionElements =
    shownActions.length === 0 ? null : (
      <div
        role="presentation"
        className={cx(
          'flex flex-col',
          drawnBefore && 'border-outline mt-2 border-t pt-2',
        )}
      >
        {shownActions.map((action) =>
          actionRow(listActionValue(action.id), action),
        )}
      </div>
    );
  if (actionElements !== null) drawnBefore = true;

  const content = (
    <>
      <div className="shrink-0 p-3">
        <Combobox.Input
          // Base UI points the box at the list only while the list has rows;
          // a combobox must always name what it controls, and the list is
          // there, empty, under a sentence that says why.
          aria-controls={listId}
          // Both the name and the placeholder say whether this list can
          // create an attribute.
          aria-label={
            searchLabel ??
            (onCreateOption === undefined
              ? 'Find an attribute'
              : 'Find or create an attribute')
          }
          placeholder={
            searchPlaceholder ??
            intl.formatMessage(
              onCreateOption === undefined
                ? words.searchOnlyPlaceholder
                : words.searchPlaceholder,
            )
          }
          readOnly={busy}
          render={({ onChange: nativeOnChange, ...renderProps }) => (
            <InputField
              // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the same bridge fresco-ui's Combobox uses: Base UI types its input props as generic HTML attributes
              {...(renderProps as unknown as ComponentPropsWithRef<
                typeof InputField
              >)}
              size="sm"
              prefixComponent={<SearchIcon aria-hidden />}
              className="w-full"
              nativeOnChange={nativeOnChange}
            />
          )}
        />
      </div>
      {listNote !== undefined && (
        <p className="flex items-start gap-2 px-4 pb-3 text-sm text-current/70">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0">{listNote}</span>
        </p>
      )}
      {hasRows && (
        <Combobox.List
          id={listId}
          // The listbox's own name, the list's: screen-reader text, which
          // stays English.
          aria-labelledby={ariaLabelledBy}
          aria-label={
            ariaLabelledBy === undefined
              ? (ariaLabel ?? 'Attributes')
              : undefined
          }
          className="flex min-h-0 flex-col outline-none"
        >
          {/*
            `role="group"`: ScrollArea's viewport is focusable, and a listbox
            may only contain options and groups. Unnamed, so the listbox's
            name is not said twice.
          */}
          <ScrollArea
            role="group"
            className={fillsHeight && inline ? 'min-h-0' : 'max-h-80 min-h-0'}
            viewportClassName="flex flex-col px-2 pt-0 pb-2"
          >
            {createRow()}
            {sectionElements}
            {actionElements}
            {gathered.length > 0 && (
              <Combobox.Group
                className={cx(
                  'flex flex-col',
                  drawnBefore && 'border-outline mt-2 border-t pt-2',
                )}
              >
                <Combobox.GroupLabel className={SUBSECTION_HEADING_CLASSES}>
                  {intl.formatMessage(words.unavailableHeading)}
                </Combobox.GroupLabel>
                {gathered.map(({ option, origin }) =>
                  attributeRow(option, origin),
                )}
              </Combobox.Group>
            )}
          </ScrollArea>
        </Combobox.List>
      )}
      {showsCreateHint && (
        <p className="border-outline flex items-center gap-2 border-t px-4 py-2.5 text-sm text-current/70">
          <Plus aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0">
            {intl.formatMessage(words.createHint)}
          </span>
        </p>
      )}
    </>
  );

  return (
    <>
      <Combobox.Root<string>
        value={value === undefined || value === '' ? null : value}
        onValueChange={handleValueChange}
        inputValue={query}
        onInputValueChange={(next, details) => {
          // Only typing changes the search. Base UI also writes the chosen
          // item's text into the box when an item is pressed.
          if (details.reason !== 'input-change') return;
          setQuery(next);
          setRevealed(undefined);
          if (create?.kind === 'refused') setCreate(undefined);
        }}
        open={open}
        onOpenChange={handleOpenChange}
        onItemHighlighted={(highlighted) => {
          // A chosen row's reason goes when the highlight moves to another row.
          if (highlighted !== revealed) setRevealed(undefined);
        }}
        inline={inline}
        // Drawn in place (a menu), the first row is highlighted as the list
        // opens, so Enter chooses it at once (design §21.2).
        {...(inline ? HIGHLIGHT_FIRST_ON_OPEN : { autoHighlight: true })}
        filter={null}
      >
        {inline ? (
          <div
            {...{ [VARIABLE_PICKER_POPUP_MARKER]: '' }}
            role="group"
            aria-labelledby={ariaLabelledBy}
            aria-label={
              ariaLabelledBy === undefined
                ? (ariaLabel ?? 'Attributes')
                : undefined
            }
            className={cx(
              'flex min-h-0 flex-col',
              popupWidthVariants({ width: 'fill' }),
            )}
          >
            {content}
          </div>
        ) : (
          <>
            {trigger}
            <Combobox.Portal container={portalContainer ?? undefined}>
              {/*
                The popup layer, as `Popover`'s: this opens inside dialogs. The
                codebook's own editor, which a create can open, opens after
                this list and so is drawn over it (see
                `PortalContainerProvider`).
              */}
              <Combobox.Positioner
                align="start"
                sideOffset={8}
                className="z-3000"
              >
                <Combobox.Popup
                  {...{ [VARIABLE_PICKER_POPUP_MARKER]: '' }}
                  aria-labelledby={ariaLabelledBy}
                  aria-label={
                    ariaLabelledBy === undefined
                      ? (ariaLabel ?? 'Attributes')
                      : undefined
                  }
                  render={
                    <Surface
                      floating
                      spacing="none"
                      shadow="lg"
                      noContainer
                      className={cx(
                        'flex max-h-(--available-height) flex-col',
                        popupWidthVariants({ width: 'trigger' }),
                      )}
                    />
                  }
                >
                  {content}
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </>
        )}
      </Combobox.Root>
      {/* Says what the list shows as it changes: the reason for an attribute
          that cannot be chosen, and a create on its way or refused. Always
          mounted, so a screen reader is watching it before there is anything
          to say. */}
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </>
  );
}
