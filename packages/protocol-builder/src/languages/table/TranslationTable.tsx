import { CircleHelp, Columns3, Search } from 'lucide-react';
import {
  type CSSProperties,
  type FocusEvent,
  memo,
  type ReactNode,
  useCallback,
  useDeferredValue,
  useEffect,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  defineMessages,
  joinNameSteps,
  withoutIsolates,
} from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import { useButtonSizeByAction } from '@codaco/fresco-ui/ContainerButtonSize';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@codaco/fresco-ui/DropdownMenu';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import NativeSelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import FormErrorsList from '@codaco/fresco-ui/form/FormErrors';
import { useForm } from '@codaco/fresco-ui/form/hooks/useForm';
import { useFormMeta } from '@codaco/fresco-ui/form/hooks/useFormState';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import {
  FormStoreContext,
  selectIsFormDirty,
  useFormFieldScope,
} from '@codaco/fresco-ui/form/store/formStoreProvider';
import type { FlattenedErrors } from '@codaco/fresco-ui/form/store/types';
import { focusFirstError } from '@codaco/fresco-ui/form/utils/focusFirstError';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import ProgressBar from '@codaco/fresco-ui/ProgressBar';
import { Table } from '@codaco/fresco-ui/Table';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  localizationCoverageOf,
  type TranslationGroup,
  translationGroupsOf,
  type TranslationRow,
} from '@codaco/protocol-builder-core/derived/translationRows';
import {
  type CurrentProtocol,
  type LocaleTag,
  sortByLanguageName,
} from '@codaco/protocol-validation';

import { useLanguageName } from '../../display/useLanguageName.ts';
import type {
  EditorPlace,
  MissingFilter,
  ProtocolEditorHost,
} from '../../host/editorHost.ts';
import {
  useEditorAccess,
  useEditorHost,
  useEditorProtocol,
} from '../../host/EditorHostProvider.tsx';
import PlaceLink from '../../host/PlaceLink.tsx';
import {
  ReadOnlyReason,
  useReadOnlyReason,
} from '../../host/ReadOnlyReason.tsx';
import { useWithdrawableEdit } from '../../host/useWithdrawableEdit.ts';
import {
  localeDirection,
  translationText,
} from '../../localization/localizedText.ts';
import { usePublishedBlockHeight } from '../../stagePage/usePublishedBlockHeight.ts';
import { saveRefusal } from '../describeEditFailure.ts';
import { pathKey, readTranslationFieldName } from './cellNames.ts';
import { missingVersionsIn, needsTranslation } from './rowText.ts';
import { saveTranslations, settleSavedCells } from './saveTranslations.ts';
import { describePlace, type PlaceDetails, textSteps } from './textPlaces.ts';
import TranslationCell, { fallbackFor } from './TranslationCell.tsx';
import { clearSaveFindings } from './translationDrafts.ts';
import { useTranslationsPlace } from './useTranslationsPlace.ts';
import {
  headingItemKey,
  isItemDrawn,
  readWindowKey,
  rowItemKey,
  useWindowedRows,
  type WindowedItem,
  windowItemProps,
} from './useWindowedRows.ts';

/** Screen-reader text, so it stays English in every language. */
const TABLE_CAPTION =
  'Everything participants see, with its translation into each of the protocol’s languages';

const messages = defineMessages({
  about: {
    id: 'protocolBuilder.languages.translationTable.about',
    defaultMessage:
      'This table shows everything participants see in the interview, with its translation into each language. Where a translation is missing, the cell shows what participants see instead.',
    description:
      'Opening paragraph of the help for the translation table, which explains what the table shows.',
  },
  textColumn: {
    id: 'protocolBuilder.languages.translationTable.textColumn',
    defaultMessage: 'Location',
    description:
      'Heading of the first column of the translation table, which names each localized string by where it is in the protocol.',
  },
  defaultLanguage: {
    id: 'protocolBuilder.languages.translationTable.defaultLanguage',
    defaultMessage: 'Default',
    description:
      'Badge beside the name of the protocol’s default language, in the heading of its column in the translation table.',
  },
  progressCount: {
    id: 'protocolBuilder.languages.translationTable.progressCount',
    defaultMessage: '{translated, number} of {total, number}',
    description:
      'Shown beside a language’s name and progress bar in the heading of its column in the translation table: how many of the protocol’s localized strings have a translation into it. Keep it as short as possible, since it shares one line with the language’s name.',
  },
  search: {
    id: 'protocolBuilder.languages.translationTable.search',
    defaultMessage: 'Search translations',
    description:
      'Label and placeholder of the search field above the translation table. It finds localized strings by where they are or by their translations into the languages shown.',
  },
  allTexts: {
    id: 'protocolBuilder.languages.translationTable.allTexts',
    defaultMessage: 'All translations',
    description:
      'Option in the menu above the translation table that shows every localized string the protocol has.',
  },
  missingAny: {
    id: 'protocolBuilder.languages.translationTable.missingAny',
    defaultMessage: 'Missing in any shown language',
    description:
      'Option in the menu above the translation table that shows only the localized strings with no translation into one or more of the languages whose columns are shown, or whose translation has cases of conditional text or of a conditional section still to translate.',
  },
  missingLanguage: {
    id: 'protocolBuilder.languages.translationTable.missingLanguage',
    defaultMessage: 'Missing {language}',
    description:
      'Option in the menu above the translation table, one per language, that shows only the localized strings with no translation into that language, or whose translation into it has cases of conditional text or of a conditional section still to translate. language is the language’s name, such as “French”.',
  },
  needsTranslation: {
    id: 'protocolBuilder.languages.translationTable.needsTranslation',
    defaultMessage: 'Needs translation',
    description:
      'Tag under the name of a row of the translation table whose localized string still needs translating into one of the languages shown: it has no translation in that language, or its translation has cases of conditional text or of a conditional section that are empty or missing.',
  },
  languages: {
    id: 'protocolBuilder.languages.translationTable.languages',
    defaultMessage: 'Languages ({shown, number} of {total, number})',
    description:
      'Button above the translation table that opens a menu for showing and hiding language columns. shown is how many languages are shown, total how many the protocol has.',
  },
  languagesMenu: {
    id: 'protocolBuilder.languages.translationTable.languagesMenu',
    defaultMessage: 'Show languages',
    description:
      'Heading of the menu that shows and hides the language columns of the translation table.',
  },
  lastLanguage: {
    id: 'protocolBuilder.languages.translationTable.lastLanguage',
    defaultMessage: 'One language is always shown.',
    description:
      'Note in the menu of language columns when only one language is shown, which therefore cannot be hidden.',
  },
  startEditing: {
    id: 'protocolBuilder.translationTable.startEditing',
    defaultMessage: 'Start editing',
    description:
      'Button beside the sentence that says that the researcher is not editing the protocol. It lets the researcher edit the protocol, so that the translations in the table can be saved.',
  },
  savedEarlier: {
    id: 'protocolBuilder.languages.translationTable.savedEarlier',
    defaultMessage:
      'The translations that were in the table when you selected Save are now saved. The changes that you have made since then are not saved yet. Select Save again to save them.',
    description:
      'Shown above the translation table after a save, when the researcher changed more translations while the save was still running. The table stays open because it still contains those newer changes. Save is the name of the button above the table.',
  },
  shownCount: {
    id: 'protocolBuilder.languages.translationTable.shownCount',
    defaultMessage:
      'Showing {shown, number} of {total, plural, one {# string} other {# strings}}',
    description:
      'Above the translation table: how many localized strings the search and filter leave in the table, out of every localized string the protocol has.',
  },
  noMatches: {
    id: 'protocolBuilder.languages.translationTable.noMatches',
    defaultMessage: 'Nothing matches your search.',
    description:
      'Shown in the translation table when no localized string matches the search.',
  },
  allTranslated: {
    id: 'protocolBuilder.languages.translationTable.allTranslated',
    defaultMessage: 'Everything is translated into the languages shown.',
    description:
      'Shown in the translation table when only localized strings with missing translations are shown and there are none.',
  },
  allTranslatedInto: {
    id: 'protocolBuilder.languages.translationTable.allTranslatedInto',
    defaultMessage: 'Everything is translated into {language}.',
    description:
      'Shown in the translation table when only localized strings with no translation into one language are shown and there are none. language is the language’s name, such as “French”.',
  },
  noTexts: {
    id: 'protocolBuilder.languages.translationTable.noTexts',
    defaultMessage: 'This protocol has nothing for participants to read yet.',
    description:
      'Shown in the translation table when the protocol has no participant-facing localized strings at all.',
  },
  unlessBrowserLists: {
    id: 'protocolBuilder.languages.translationTable.unlessBrowserLists',
    defaultMessage:
      '* Unless the participant’s browser also lists another language that has a translation.',
    description:
      'Note under the translation table, explaining the asterisk on the tag that says which language participants see where a translation is missing. Begins with the same asterisk.',
  },
  groupHeading: {
    id: 'protocolBuilder.languages.translationTable.groupHeading',
    defaultMessage: '<muted>{place}</muted> · <title>{name}</title>',
    description:
      'Heading of a group of rows in the translation table, naming the place that contains their localized strings, when nothing follows its name. place is where it is, such as “Codebook”; name is its name, such as “Participant”, which links to it. Keep the tags around the same parts.',
  },
  groupHeadingDetail: {
    id: 'protocolBuilder.languages.translationTable.groupHeadingDetail',
    defaultMessage:
      '<muted>{place}</muted> · <title>{name}</title> · <muted>{detail}</muted>',
    description:
      'Heading of a group of rows in the translation table, naming the stage or codebook entry that contains their localized strings. For a stage, place is the stage’s position, such as “Stage 4”; name is the stage’s name, which links to it; detail is the kind of stage, such as “Name Generator”. For a codebook entry, place is “Codebook”; name is the name of the node type or edge type, which links to it; detail is “node type” or “edge type”. Keep the tags around the same parts.',
  },
  keyboardHelp: {
    id: 'protocolBuilder.languages.translationTable.keyboardHelp',
    defaultMessage:
      'Select a cell to edit it. Your changes are kept in the table until you select Save, and each cell is checked when you leave it. A dot in the corner of a cell shows that it has changes that are not saved. To undo a change to a cell, press Ctrl+Z (⌘+Z on a Mac). To redo it, press Ctrl+Shift+Z (⌘+Shift+Z). Press Escape to leave a cell. In the text of a form or of an Information stage, the first press of Escape selects the block that you are in. When the cursor is on the first line of a cell, the up arrow key moves to the previous row. When the cursor is on the last line of a cell, the down arrow key moves to the next row. Ctrl+Enter (⌘+Enter on a Mac) also moves to the next row. In a cell whose string cannot have more than one line, Enter does the same. Tab moves to the next cell, except in a list, where it indents the item. In a cell whose string has one line, Tab moves first to the buttons at the end of the line. In other cells, Shift+Tab moves to the toolbar above the text.',
    description:
      'Help text for the translation table, explaining how editing its cells works. Nothing typed into the table reaches the protocol until the researcher selects Save. Escape leaves a cell and keeps what was typed in it. Information is the name of a stage type. A block is a paragraph, heading, list, field, image or other part of the text, which can be selected as a whole. The dot is a small filled circle in the bottom corner of each cell that has changes that are not saved. The toolbar is the row of buttons above the text of the cell that is being edited; a cell with one line has its buttons at the end of the line instead. Ctrl, Enter, Shift, ⌘, Escape and Tab are the names of keys; use the names printed on keyboards in your language.',
  },
});

type TableStyle = CSSProperties & {
  '--translation-columns': number;
};

type ShownRow = {
  key: string;
  row: TranslationRow;
  name: string;
  /** Whether the name is the text's path, for a string that has no name of its own. */
  rawName: boolean;
};

type ShownGroup = {
  key: string;
  kind: string;
  title: PlaceDetails['name'];
  detail: string | null;
  target: EditorPlace | null;
  rows: readonly ShownRow[];
};

/** A group with the number of the first row in it, counted across groups. */
type NumberedGroup = ShownGroup & { firstRow: number };

const renderMuted = (chunks: ReactNode[]) => (
  <span className="text-current/70">{chunks}</span>
);

const GroupHeading = ({ group }: { group: ShownGroup }) => {
  const { kind, title, detail, target } = group;
  if (title === null) return <span className="font-semibold">{kind}</span>;
  const renderTitle = (chunks: ReactNode[]) => {
    const name = (
      <span
        lang={title.lang ?? undefined}
        dir={title.lang === null ? undefined : localeDirection(title.lang)}
      >
        {chunks}
      </span>
    );
    return target === null ? (
      <span className="font-semibold">{name}</span>
    ) : (
      <PlaceLink place={target} className="font-semibold">
        {name}
      </PlaceLink>
    );
  };
  return (
    <AppMessage
      message={
        detail === null ? messages.groupHeading : messages.groupHeadingDetail
      }
      values={{
        place: kind,
        name: title.text,
        detail,
        muted: renderMuted,
        title: renderTitle,
      }}
    />
  );
};

/**
 * Where a row of a codebook entry's group comes: a node type's Label first,
 * then the wording of the entry's attributes (their options and scale ends),
 * then the options of its dynamic attributes, as the Codebook page lists them.
 */
const codebookRowRank = (row: TranslationRow): number => {
  const [first] = row.field;
  if (first === 'label') return 0;
  return first === 'dynamicAttributes' ? 2 : 1;
};

const wholeProtocol = (protocol: CurrentProtocol) => protocol;

/**
 * `missing`, or every string when it names a language that the protocol does
 * not have, as an old address can.
 */
const missingFilterOf = (
  missing: MissingFilter,
  locales: readonly LocaleTag[],
): MissingFilter =>
  missing.kind === 'language' && !locales.includes(missing.locale)
    ? { kind: 'all' }
    : missing;

// Set apart from the menu's other options, which a language tag could match.
const languageOption = (locale: LocaleTag) => `language:${locale}`;

/** The groups as the table names them, before any filter applies. */
const describeGroups = (
  intl: ReturnType<typeof useAppIntl>,
  protocol: CurrentProtocol,
  groups: readonly TranslationGroup[],
  numbering: Pick<ProtocolEditorHost, 'numbersStages'>,
): readonly ShownGroup[] =>
  groups.map((group) => {
    const details = describePlace(intl, protocol, group.place, numbering);
    const { heading } = details;
    const rows =
      group.place.kind === 'codebook' || group.place.kind === 'ego'
        ? group.rows.toSorted((a, b) => codebookRowRank(a) - codebookRowRank(b))
        : group.rows;
    return {
      key: group.key,
      kind: heading.place,
      title: heading.name,
      detail: heading.detail,
      target: details.target,
      rows: rows.map((row) => {
        const { steps, raw } = textSteps(intl, protocol, row, details);
        return {
          key: pathKey(row.path),
          row,
          name: joinNameSteps(intl, steps),
          rawName: raw,
        };
      }),
    };
  });

/**
 * A ref for each group's heading that publishes the heading's height to the
 * group's rows. The toolbar of a formatted text being edited sticks below the
 * column headings and the heading of its own group, which is taller where its
 * text wraps.
 */
const useGroupHeadingHeights = () => {
  const [observer] = useState(
    () =>
      new ResizeObserver((entries) => {
        for (const entry of entries) {
          const height = entry.borderBoxSize[0]?.blockSize;
          const group = entry.target.closest('tbody');
          if (height === undefined || !group) continue;
          group.style.setProperty('--translation-group-head', `${height}px`);
        }
      }),
  );

  useEffect(() => () => observer.disconnect(), [observer]);

  return useCallback(
    (heading: HTMLTableCellElement | null) => {
      if (!heading) return undefined;
      observer.observe(heading);
      return () => observer.unobserve(heading);
    },
    [observer],
  );
};

/**
 * A ref for each language heading's contents that publishes their natural
 * width to the heading cell, which widens its column to fit. A language's
 * name, progress bar and count then share one line whatever the name's length
 * in the interface's language, and every other column keeps its usual width.
 */
const useColumnHeadingWidths = () => {
  const [observer] = useState(
    () =>
      new ResizeObserver((entries) => {
        for (const entry of entries) {
          const width = entry.borderBoxSize[0]?.inlineSize;
          const heading = entry.target.closest('th');
          if (!width || !heading) continue;
          heading.style.setProperty(
            '--translation-heading-width',
            `${width}px`,
          );
        }
      }),
  );

  useEffect(() => () => observer.disconnect(), [observer]);

  return useCallback(
    (contents: HTMLDivElement | null) => {
      if (!contents) return undefined;
      observer.observe(contents);
      return () => observer.unobserve(contents);
    },
    [observer],
  );
};

const columnIdFor = (baseId: string, locale: LocaleTag) =>
  `${baseId}-language-${locale}`;

type TranslationTableRowProps = {
  row: ShownRow;
  groupId: string;
  /** The row's place among all the table's rows, which arrow keys follow. */
  currentRow: number;
  /** Whether some of the table's rows are left undrawn, which keys the row. */
  windowed: boolean;
  /** Where the row is among all the table's rows, when some are left undrawn. */
  ariaRowIndex: number | undefined;
  locales: readonly LocaleTag[];
  localization: CurrentProtocol['localization'];
  baseId: string;
  /** Whether a search or filter is on, which a row worked on outlasts. */
  filtering: boolean;
  onKeep: (key: string) => void;
  onMove: (rowIndex: number, colIndex: number, delta: number) => boolean;
  measure: (element: HTMLElement | null) => (() => void) | undefined;
};

/**
 * One text and its cell in each language shown. Kept as it is while the rows
 * around it come and go, and while a search keystroke changes which rows are
 * shown, so only the rows whose own props change are drawn again.
 */
const TranslationTableRow = memo(function TranslationTableRow({
  row,
  groupId,
  currentRow,
  windowed,
  ariaRowIndex,
  locales,
  localization,
  baseId,
  filtering,
  onKeep,
  onMove,
  measure,
}: TranslationTableRowProps) {
  const intl = useAppIntl();
  const missing = useEditorProtocol(missingVersionsIn);
  const rowId = `${groupId}-row-${currentRow}`;
  // The cells say so to a screen reader themselves.
  const untranslated = locales.some((locale) =>
    needsTranslation(row.row, locale, localization.defaultLocale, missing),
  );
  return (
    <tr
      ref={measure}
      aria-rowindex={ariaRowIndex}
      {...(windowed ? windowItemProps(rowItemKey(row.key)) : undefined)}
      onFocus={() => {
        if (filtering) onKeep(row.key);
      }}
    >
      <th
        id={rowId}
        scope="row"
        className="bg-surface border-outline sticky inset-s-0 z-10 border-e border-b px-3 py-2 text-start align-top text-sm font-normal text-current/80"
      >
        {row.rawName ? (
          <span dir="ltr" className="font-monospace break-words">
            {row.name}
          </span>
        ) : (
          <span className="break-words">{row.name}</span>
        )}
        {untranslated && (
          <Badge
            render={<span />}
            aria-hidden
            data-needs-translation=""
            size="sm"
            tone="neutral"
            appearance="outline"
            className="mt-1 flex w-fit"
          >
            {intl.formatMessage(messages.needsTranslation)}
          </Badge>
        )}
      </th>
      {locales.map((locale, colIndex) => (
        <TranslationCell
          key={locale}
          row={row.row}
          locale={locale}
          localization={localization}
          labelledBy={`${groupId} ${rowId} ${columnIdFor(baseId, locale)}`}
          rowIndex={currentRow}
          colIndex={colIndex}
          onMove={(delta) => onMove(currentRow, colIndex, delta)}
        />
      ))}
    </tr>
  );
});

/** The room a stretch of rows not drawn would take, so the table keeps its length. */
const GapRow = ({ height, columns }: { height: number; columns: number }) => (
  <tr aria-hidden>
    {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- blank and hidden from assistive technology; it is room, not a cell */}
    <td colSpan={columns} className="border-0 p-0" style={{ height }} />
  </tr>
);

type TranslationTableProps = {
  /** Leads the toolbar. */
  heading?: ReactNode;
  /** Ends the toolbar, after the table's own controls. */
  actions?: ReactNode;
  /** After every change the table holds has been saved into the protocol. */
  onSaved: () => void;
  /** Asks to close the table, saving nothing. */
  onCancel: () => void;
};

/**
 * Every participant-facing text in one table: a row per text, grouped by the
 * stage or codebook entry that holds it, and a column per language, each cell
 * edited where it is shown. A toolbar above it holds everything else, and the
 * table scrolls within what is left of its container.
 *
 * The table is a form: what is typed into its cells is kept in the form, each
 * cell checked as focus leaves it, until Save writes every change into the
 * protocol together. Save refuses while any cell holds text the protocol
 * cannot take, or while the protocol it would write fails the checks every
 * protocol edit is held to, and takes the researcher to the first cell at
 * fault, shown whatever the search, filter or hidden columns would hide.
 *
 * A large table draws only the rows near the screen (`useWindowedRows`); the
 * rest stand in as blank room. What the cells hold lives in the form, so a row
 * drawn again shows what it showed, and the row holding focus is drawn
 * wherever it is scrolled to.
 *
 * While the protocol can only be read, the table says why, its cells do not
 * open and Save is unavailable. What was typed before that stays in the table,
 * and Save then says why it was not saved and what can be done.
 *
 * Must be drawn inside the `FormStoreProvider` the cells keep their changes in.
 */
const TranslationTable = (props: TranslationTableProps) => (
  <ReadOnlyReason>
    <TranslationTableForm {...props} />
  </ReadOnlyReason>
);

const TranslationTableForm = ({
  heading,
  actions,
  onSaved,
  onCancel,
}: TranslationTableProps) => {
  const intl = useAppIntl();
  const byAction = useButtonSizeByAction();
  const languageName = useLanguageName();
  const {
    edit: send,
    links,
    numbersStages,
    protocol: liveProtocol,
  } = useEditorHost();
  const { edit, abandon } = useWithdrawableEdit(send);
  // Nothing typed is left on the screen once the table is closed.
  useEffect(() => abandon, [abandon]);
  const readOnly = useReadOnlyReason();
  const access = useEditorAccess();
  const startEditing =
    access.state === 'readOnly' ? access.startEditing : undefined;
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const protocol = useEditorProtocol(wholeProtocol);
  const groups = useEditorProtocol(translationGroupsOf);
  const coverage = useEditorProtocol(localizationCoverageOf);
  const missingVersions = useEditorProtocol(missingVersionsIn);
  const baseId = useId();
  const searchId = useId();
  const filterId = useId();
  const helpId = useId();
  const tableRef = useRef<HTMLTableElement>(null);
  // Sticky group headings sit below the sticky column headings, whose height
  // depends on the languages' names and the width of the window.
  const headRef = usePublishedBlockHeight<HTMLTableSectionElement>(
    '--translation-table-head',
  );
  const groupHeadingRef = useGroupHeadingHeights();
  const columnHeadingRef = useColumnHeadingWidths();
  const { place } = useTranslationsPlace();
  // Opened on one language, the table shows only its column and the default
  // language's, the text it is translated from, and the column of a language
  // whose gaps it lists, so they can be filled where they are listed.
  const [hidden, setHidden] = useState<ReadonlySet<LocaleTag>>(() => {
    const { locales, defaultLocale } = protocol.localization;
    const focused = place.focusedLocale;
    if (focused === undefined || !locales.includes(focused)) return new Set();
    const missing = missingFilterOf(place.missing, locales);
    const shown = new Set([focused, defaultLocale]);
    if (missing.kind === 'language') shown.add(missing.locale);
    return new Set(locales.filter((locale) => !shown.has(locale)));
  });
  const [query, setQuery] = useState('');
  // A row stays while it is being worked on, even once its last missing
  // translation is written or its text stops matching the search, so the
  // table does not shift under the cell in use.
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const formStore = useContext(FormStoreContext);
  const formScope = useFormFieldScope();
  const { isSubmitting } = useFormMeta();
  // Whether the last save left changes behind that were made while it ran.
  const [savedEarlier, setSavedEarlier] = useState(false);
  const hasChanges = useFormStore(selectIsFormDirty);
  const saveUnavailable = hasChanges ? undefined : readOnly;
  // The refused save waiting for its first invalid cell to be on screen.
  // Each refusal is its own object, so a repeated refusal with the same errors
  // still asks for focus; the layout effect below handles each request once.
  const [unfocusedErrors, setUnfocusedErrors] = useState<{
    errors: FlattenedErrors;
  } | null>(null);
  const focusedErrors = useRef<typeof unfocusedErrors>(null);

  // A cell Save refused is brought into view, whatever hid it, before it is
  // given focus: its row is kept past the search and filter, and its
  // language's column shown.
  const revealInvalidCells = (errors: FlattenedErrors) => {
    const cells = Object.keys(errors.fieldErrors).flatMap((name) => {
      const cell = readTranslationFieldName(name);
      return cell === undefined ? [] : [cell];
    });
    if (cells.length > 0) {
      setKept((current) => {
        const next = new Set(current);
        for (const { path } of cells) next.add(pathKey(path));
        return next;
      });
      setHidden((current) => {
        const next = new Set(current);
        for (const { locale } of cells) next.delete(locale);
        return next;
      });
    }
    setUnfocusedErrors({ errors });
  };

  const { formProps, formErrors } = useForm({
    onSubmit: async (values) => {
      const refusal = saveRefusal(liveProtocol.getSnapshot().access);
      if (refusal !== null) return { success: false, formErrors: [refusal] };
      if (!formStore) return { success: false };
      abandon();
      const result = await saveTranslations({
        values,
        formStore,
        getProtocol: () => liveProtocol.getSnapshot().protocol,
        edit: async (operation) => (await edit(operation)).outcome,
        getWords: () => ({ intl, languageName, numbersStages }),
      });
      if (result.success) {
        const allSaved = settleSavedCells(
          formStore,
          values,
          liveProtocol.getSnapshot().protocol,
        );
        if (allSaved) onSaved();
        else setSavedEarlier(true);
      }
      return result;
    },
    onSubmitInvalid: revealInvalidCells,
  });

  const { localization } = protocol;
  const locales = useMemo(
    () => sortByLanguageName(localization.locales, languageName, intl.locale),
    [localization.locales, languageName, intl.locale],
  );
  const visible = useMemo(
    () => locales.filter((locale) => !hidden.has(locale)),
    [locales, hidden],
  );
  // Kept in the host's place, so a link can open the table on a language's gaps.
  const filter = useMemo(
    () => missingFilterOf(place.missing, locales),
    [place.missing, locales],
  );
  const described = useMemo(
    () => describeGroups(intl, protocol, groups, { numbersStages }),
    [intl, protocol, groups, numbersStages],
  );
  const total = described.reduce((sum, group) => sum + group.rows.length, 0);

  // The rows follow what is typed a moment behind it, when the browser has
  // time, so a keystroke is answered by the search box before the table is
  // filtered again.
  const deferredQuery = useDeferredValue(query);
  const needle = deferredQuery.trim().toLocaleLowerCase(intl.locale);

  const shownGroups = useMemo(() => {
    const needsTranslationIn = (row: ShownRow, locale: LocaleTag) =>
      needsTranslation(
        row.row,
        locale,
        localization.defaultLocale,
        missingVersions,
      );
    const matches = (group: ShownGroup, row: ShownRow) =>
      needle === '' ||
      [
        group.kind,
        group.title?.text ?? '',
        group.detail ?? '',
        row.name,
        ...visible.map((locale) => translationText(row.row.value, locale)),
      ].some((text) =>
        // The isolates around a name are not typed, so they are not searched.
        withoutIsolates(text).toLocaleLowerCase(intl.locale).includes(needle),
      );
    const passesFilter = (row: ShownRow) => {
      switch (filter.kind) {
        case 'all':
          return true;
        case 'any':
          return visible.some((locale) => needsTranslationIn(row, locale));
        case 'language':
          return needsTranslationIn(row, filter.locale);
        default: {
          const unhandled: never = filter;
          throw new Error('Unhandled missing filter', { cause: unhandled });
        }
      }
    };
    return described.flatMap((group) => {
      const rows = group.rows.filter(
        (row) =>
          kept.has(row.key) || (passesFilter(row) && matches(group, row)),
      );
      return rows.length > 0 ? [{ ...group, rows }] : [];
    });
  }, [
    described,
    visible,
    filter,
    needle,
    kept,
    intl.locale,
    localization.defaultLocale,
    missingVersions,
  ]);
  const shown = shownGroups.reduce((sum, group) => sum + group.rows.length, 0);
  const filtering = filter.kind !== 'all' || needle !== '';

  const footnote = useMemo(
    () =>
      shownGroups.some((group) =>
        group.rows.some((row) =>
          visible.some(
            (locale) =>
              !Object.hasOwn(row.row.value, locale) &&
              fallbackFor(row.row.value, locale, localization)
                ?.unlessBrowserLists,
          ),
        ),
      ),
    [shownGroups, visible, localization],
  );

  // Rows are numbered across groups, so arrow keys move between them; each
  // group's numbering starts where the previous group's ended. Every heading
  // and row is also an item of the windowed table, in the order it is drawn.
  const arranged = useMemo(() => {
    const numbered: NumberedGroup[] = [];
    const items: WindowedItem[] = [];
    const headingItems: number[] = [];
    const itemIndexes = new Map<string, number>();
    let nextRow = 0;
    for (const group of shownGroups) {
      numbered.push({ ...group, firstRow: nextRow });
      nextRow += group.rows.length;
      headingItems.push(items.length);
      itemIndexes.set(headingItemKey(group.key), items.length);
      items.push({ key: headingItemKey(group.key), heading: true });
      for (const row of group.rows) {
        itemIndexes.set(rowItemKey(row.key), items.length);
        items.push({ key: rowItemKey(row.key), heading: false });
      }
    }
    return { numbered, items, headingItems, itemIndexes };
  }, [shownGroups]);

  // The row holding focus and the row a refused save is taking focus to are
  // drawn wherever they are scrolled to, with the rows beside them that Tab
  // and the arrow keys move on to.
  const [focusedItem, setFocusedItem] = useState<string | null>(null);
  const [revealedItem, setRevealedItem] = useState<string | null>(null);
  const pinned = useMemo(() => {
    const nearby: number[] = [];
    for (const key of [focusedItem, revealedItem]) {
      const index = key === null ? undefined : arranged.itemIndexes.get(key);
      if (index === undefined) continue;
      for (let near = index - 2; near <= index + 2; near++) nearby.push(near);
    }
    return nearby;
  }, [focusedItem, revealedItem, arranged.itemIndexes]);
  const windowing = useWindowedRows({
    tableRef,
    items: arranged.items,
    pinned,
  });
  const { windowed, scrollToItem } = windowing;

  // A cell Save refused is given focus once it is on screen. When it is in a
  // row that is not drawn, the table is scrolled to the row and the row held
  // until it has taken focus, and only then is focus sent.
  useLayoutEffect(() => {
    if (unfocusedErrors === null) return;
    if (focusedErrors.current === unfocusedErrors) return;
    // The first cell at fault, in the order the table lists its rows.
    let first: { key: string; index: number } | undefined;
    for (const name of Object.keys(unfocusedErrors.errors.fieldErrors)) {
      const cell = readTranslationFieldName(name);
      if (cell === undefined) continue;
      const key = rowItemKey(pathKey(cell.path));
      const index = arranged.itemIndexes.get(key);
      if (index !== undefined && (first === undefined || index < first.index)) {
        first = { key, index };
      }
    }
    if (
      windowed &&
      first !== undefined &&
      revealedItem !== first.key &&
      !isItemDrawn(tableRef.current, first.key)
    ) {
      // oxlint-disable-next-line react-hooks/set-state-in-effect -- the row has to be drawn before focus can be sent to it, which only a render after this one does
      setRevealedItem(first.key);
      scrollToItem(first.index);
      return;
    }
    focusedErrors.current = unfocusedErrors;
    focusFirstError(unfocusedErrors.errors, tableRef.current, formScope);
    setRevealedItem(null);
  }, [
    unfocusedErrors,
    revealedItem,
    arranged.itemIndexes,
    windowed,
    scrollToItem,
    formScope,
  ]);

  // Counted from the column headings, which are row 1.
  const ariaRowIndex = (item: number) => (windowed ? item + 2 : undefined);

  // Whether focus has reached the table and not left. React's focus events
  // reach the table from a popup or menu an editor draws elsewhere in the
  // page, which the table's own elements do not contain.
  const focusInTable = useRef(false);

  const handleTableFocus = (event: FocusEvent<HTMLTableElement>) => {
    focusInTable.current = true;
    if (!windowed) return;
    // Focus in a popup of a cell's editor is in no row of the table's own,
    // and leaves the row that had it held.
    const key = readWindowKey(event.target);
    if (key) setFocusedItem(key);
  };

  const handleTableBlur = () => {
    focusInTable.current = false;
    if (!windowed) return;
    // Focus moving from one element to another blurs the first before it
    // focuses the second, and focus that lands nowhere for a moment, as an
    // editor replaces the cell that had it, comes back. A window that lost
    // focus keeps its place.
    queueMicrotask(() => {
      if (
        !focusInTable.current &&
        document.hasFocus() &&
        !tableRef.current?.contains(document.activeElement)
      ) {
        setFocusedItem(null);
      }
    });
  };

  const resetKept = () =>
    setKept((current) => (current.size === 0 ? current : new Set()));

  const keepRow = useCallback(
    (key: string) =>
      setKept((current) =>
        current.has(key) ? current : new Set(current).add(key),
      ),
    [],
  );

  const chooseFilter = (next: MissingFilter) => {
    links.navigate({ ...place, missing: next }, { replace: true });
    resetKept();
  };

  const toggleLanguage = (locale: LocaleTag, show: boolean) => {
    const next = new Set(hidden);
    if (show) next.delete(locale);
    else next.add(locale);
    if (next.size === locales.length) return;
    setHidden(next);
    resetKept();
    // A language's gaps are not listed once its column is hidden.
    if (filter.kind === 'language' && filter.locale === locale && !show) {
      chooseFilter({ kind: 'any' });
    }
  };

  const filterOptions = [
    { value: 'all', label: intl.formatMessage(messages.allTexts) },
    { value: 'any', label: intl.formatMessage(messages.missingAny) },
    ...locales.map((locale) => ({
      value: languageOption(locale),
      label: intl.formatMessage(messages.missingLanguage, {
        language: languageName(locale),
      }),
    })),
  ];

  const handleFilterChange = (value: string | number | undefined) => {
    if (value === 'all' || value === 'any') {
      chooseFilter({ kind: value });
      return;
    }
    const locale = locales.find((tag) => languageOption(tag) === value);
    if (locale === undefined) return;
    // Its column is shown, so its gaps can be filled where they are listed.
    if (hidden.has(locale)) {
      const next = new Set(hidden);
      next.delete(locale);
      setHidden(next);
    }
    chooseFilter({ kind: 'language', locale });
  };

  const move = useCallback(
    (rowIndex: number, colIndex: number, delta: number): boolean => {
      // A cell of a string that is not used in its language cannot be
      // edited, and is passed over to the next cell that can.
      const find = (selector: string) =>
        tableRef.current?.querySelector<HTMLElement>(selector) ?? null;
      for (let row = rowIndex + delta; ; row += delta) {
        const target = find(`[data-row="${row}"][data-col="${colIndex}"]`);
        if (target) {
          target.focus();
          return true;
        }
        if (!find(`[data-row="${row}"]`)) return false;
      }
    },
    [],
  );

  const columnId = (locale: LocaleTag) => columnIdFor(baseId, locale);
  const emptyMessage = () => {
    if (total === 0) return intl.formatMessage(messages.noTexts);
    if (needle !== '') return intl.formatMessage(messages.noMatches);
    return filter.kind === 'language'
      ? intl.formatMessage(messages.allTranslatedInto, {
          language: languageName(filter.locale),
        })
      : intl.formatMessage(messages.allTranslated);
  };

  const tableStyle: TableStyle = { '--translation-columns': visible.length };
  // The groups drawn, and between them, as one blank group, any run of groups
  // that lie wholly beyond the screen.
  const columns = visible.length + 1;
  const groupBodies: ReactNode[] = [];
  let skippedFrom: number | null = null;
  const closeSkipped = (to: number) => {
    const from = skippedFrom;
    const first = from === null ? undefined : arranged.numbered[from];
    if (from === null || first === undefined) return;
    skippedFrom = null;
    groupBodies.push(
      <tbody key={`gap-${first.key}`}>
        <GapRow
          height={windowing.heightBetween(
            arranged.headingItems[from] ?? 0,
            arranged.headingItems[to] ?? arranged.items.length,
          )}
          columns={columns}
        />
      </tbody>,
    );
  };
  arranged.numbered.forEach((group, groupIndex) => {
    const groupId = `${baseId}-group-${groupIndex}`;
    const headingItem = arranged.headingItems[groupIndex] ?? 0;
    const rowItem = (position: number) => headingItem + 1 + position;
    const drawnRows = group.rows.map((_, position) =>
      windowing.isDrawn(rowItem(position)),
    );
    // A group's heading is drawn whenever any of its rows is, so every row
    // drawn has its group's name.
    if (!windowing.isDrawn(headingItem) && !drawnRows.includes(true)) {
      skippedFrom ??= groupIndex;
      return;
    }
    closeSkipped(groupIndex);
    // The rows not drawn between those that are stand in as one blank row.
    const children: ReactNode[] = [];
    let gapFrom: number | null = null;
    const closeGap = (to: number) => {
      if (gapFrom === null) return;
      children.push(
        <GapRow
          key={`gap-${gapFrom}`}
          height={windowing.heightBetween(rowItem(gapFrom), rowItem(to))}
          columns={columns}
        />,
      );
      gapFrom = null;
    };
    group.rows.forEach((row, position) => {
      if (!drawnRows[position]) {
        gapFrom ??= position;
        return;
      }
      closeGap(position);
      children.push(
        <TranslationTableRow
          key={row.key}
          row={row}
          groupId={groupId}
          currentRow={group.firstRow + position}
          windowed={windowed}
          ariaRowIndex={ariaRowIndex(rowItem(position))}
          locales={visible}
          localization={localization}
          baseId={baseId}
          filtering={filtering}
          onKeep={keepRow}
          onMove={move}
          measure={windowing.measure}
        />,
      );
    });
    closeGap(group.rows.length);
    groupBodies.push(
      // A group's heading sticks against the whole table, so every heading
      // scrolled past stays stuck under the next one; clipping the group to
      // its own box hides a taller (wrapped) heading of an earlier group,
      // which would otherwise show beneath a shorter one.
      <tbody
        key={group.key}
        className="[--translation-table-sticky-top:calc(var(--translation-table-head,0px)+var(--translation-group-head,0px))] [clip-path:inset(0)]"
      >
        <tr
          ref={windowing.measure}
          aria-rowindex={ariaRowIndex(headingItem)}
          {...(windowed
            ? windowItemProps(headingItemKey(group.key))
            : undefined)}
        >
          <th
            ref={groupHeadingRef}
            id={groupId}
            scope="rowgroup"
            colSpan={columns}
            className="bg-surface-1 text-surface-1-contrast border-outline sticky top-(--translation-table-head,0px) z-20 border-b p-0 text-start text-sm font-normal"
          >
            {/* Stays at the start of the visible width as the table scrolls
                sideways, so the heading is never cut off. */}
            <div className="sticky inset-s-0 w-max max-w-[min(calc(100vw-4rem),60rem)] px-3 py-2 wrap-anywhere">
              <GroupHeading group={group} />
            </div>
          </th>
        </tr>
        {children}
      </tbody>,
    );
  });
  closeSkipped(arranged.numbered.length);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-start justify-end gap-2 px-6 py-4">
        <div className="flex min-w-0 flex-1 basis-72 flex-wrap items-center gap-x-3 gap-y-2">
          {heading}
          <InputField
            id={searchId}
            type="search"
            value={query}
            onChange={(value) => {
              setQuery(value ?? '');
              resetKept();
            }}
            placeholder={intl.formatMessage(messages.search)}
            aria-label={intl.formatMessage(messages.search)}
            prefixComponent={<Search aria-hidden className="size-4" />}
            size="sm"
            className="max-w-80 min-w-56 flex-1 basis-64"
          />
          <NativeSelectField
            id={filterId}
            name="translation-table-filter"
            aria-label="Translations to show"
            value={
              filter.kind === 'language'
                ? languageOption(filter.locale)
                : filter.kind
            }
            onChange={handleFilterChange}
            options={filterOptions}
            size="sm"
            className="w-auto max-w-72 min-w-44"
          />
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  size="sm"
                  icon={<Columns3 aria-hidden />}
                  className="px-3"
                />
              }
            >
              {intl.formatMessage(messages.languages, {
                shown: visible.length,
                total: locales.length,
              })}
            </DropdownMenuTrigger>
            <DropdownMenuContent side="bottom" align="start">
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  {intl.formatMessage(messages.languagesMenu)}
                </DropdownMenuLabel>
                {locales.map((locale) => {
                  const isShown = !hidden.has(locale);
                  return (
                    <DropdownMenuCheckboxItem
                      key={locale}
                      checked={isShown}
                      disabled={isShown && visible.length === 1}
                      onCheckedChange={(checked) =>
                        toggleLanguage(locale, checked)
                      }
                    >
                      {languageName(locale)}
                    </DropdownMenuCheckboxItem>
                  );
                })}
              </DropdownMenuGroup>
              {visible.length === 1 && (
                <p className="max-w-60 px-2 pt-2 text-sm text-current/70">
                  {intl.formatMessage(messages.lastLanguage)}
                </p>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="ms-auto flex items-center gap-1">
            <Popover>
              <PopoverTrigger asChild>
                <IconButton
                  size="sm"
                  variant="text"
                  icon={<CircleHelp aria-hidden />}
                  aria-label="Help"
                  lang="en"
                />
              </PopoverTrigger>
              <PopoverContent
                side="bottom"
                align="end"
                className="flex max-w-md flex-col gap-2 text-sm"
              >
                <p>{intl.formatMessage(messages.about)}</p>
                <p>{intl.formatMessage(messages.keyboardHelp)}</p>
              </PopoverContent>
            </Popover>
            {actions}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            size="sm"
            color="default"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            {intl.formatMessage(commonMessages.cancel)}
          </Button>
          <Tooltip disabled={saveUnavailable === undefined}>
            <TooltipTrigger
              render={
                <Button
                  ref={saveButtonRef}
                  size={byAction ? 'md' : 'sm'}
                  color="primary"
                  aria-disabled={saveUnavailable !== undefined || undefined}
                  aria-describedby={saveUnavailable?.id}
                  onClick={(event) => {
                    if (saveUnavailable !== undefined) return;
                    // Each save is checked afresh: what the last refused one
                    // found stops holding its cells back.
                    if (formStore) clearSaveFindings(formStore);
                    setSavedEarlier(false);
                    void formProps.onSubmit(event);
                  }}
                  disabled={isSubmitting}
                >
                  {intl.formatMessage(commonMessages.save)}
                </Button>
              }
            />
            <TooltipContent className="max-w-64">
              {saveUnavailable?.text}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
      {readOnly !== undefined && (
        <div className="px-6 pb-4">
          <Alert variant="info">
            <AlertDescription>
              <span className="flex flex-wrap items-center justify-between gap-3">
                {readOnly.text}
                {startEditing && (
                  <Button
                    size="sm"
                    color={byAction ? 'default' : 'primary'}
                    onClick={() => {
                      // This button goes away once editing has started.
                      saveButtonRef.current?.focus();
                      startEditing();
                    }}
                  >
                    {intl.formatMessage(messages.startEditing)}
                  </Button>
                )}
              </span>
            </AlertDescription>
          </Alert>
        </div>
      )}
      {formErrors && formErrors.length > 0 && (
        <div className="px-6 pb-4">
          <FormErrorsList errors={formErrors} />
        </div>
      )}
      {savedEarlier && readOnly === undefined && (
        <div className="px-6 pb-4">
          <Alert variant="info">
            <AlertDescription>
              {intl.formatMessage(messages.savedEarlier)}
            </AlertDescription>
          </Alert>
        </div>
      )}
      <Table
        ref={tableRef}
        bodyScroll
        // Scrollbars that take room of their own and show whenever the table
        // overflows, rather than floating over its sticky cells and fading
        // away between scrolls.
        scrollerClassName={cx(
          // A windowed table keeps what is on the screen where it is itself, as
          // it learns the height of rows scrolled past; the browser doing the
          // same would move it twice. A table drawn whole leaves it to the
          // browser, as nothing else does.
          windowed && '[overflow-anchor:none]',
          '[&::-webkit-scrollbar-corner]:bg-surface-1 [&::-webkit-scrollbar-track]:bg-surface-1 [&::-webkit-scrollbar]:size-3.5',
          '[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border-3 [&::-webkit-scrollbar-thumb]:border-solid [&::-webkit-scrollbar-thumb]:border-transparent [&::-webkit-scrollbar-thumb]:bg-current/40 [&::-webkit-scrollbar-thumb]:bg-clip-padding [&::-webkit-scrollbar-thumb:hover]:bg-current/60',
        )}
        aria-describedby={helpId}
        aria-rowcount={windowed ? arranged.items.length + 1 : undefined}
        onFocus={handleTableFocus}
        onBlur={handleTableBlur}
        style={tableStyle}
        surfaceProps={{
          className:
            'bg-surface text-surface-contrast border-outline mx-6 w-auto',
        }}
        className="w-[calc(var(--translation-table-names)+var(--translation-columns)*var(--translation-table-column))] min-w-full table-fixed border-separate border-spacing-0 [--translation-table-column:14.5rem] [--translation-table-names:clamp(10rem,13vw,14rem)]"
      >
        <caption className="sr-only" lang="en">
          {TABLE_CAPTION}
        </caption>
        <colgroup>
          <col className="w-(--translation-table-names)" />
          {visible.map((locale) => (
            <col key={locale} />
          ))}
        </colgroup>
        <thead ref={headRef}>
          <tr aria-rowindex={windowed ? 1 : undefined}>
            <th
              scope="col"
              className="bg-surface-2 text-surface-2-contrast border-outline sticky inset-s-0 top-0 z-40 border-e border-b px-3 py-2.5 text-start text-sm font-semibold"
            >
              {intl.formatMessage(messages.textColumn)}
            </th>
            {visible.map((locale) => {
              const entry = coverage.locales.find(
                (candidate) => candidate.locale === locale,
              );
              const translated = entry?.translated ?? 0;
              const used = entry?.total ?? 0;
              const name = languageName(locale);
              return (
                <th
                  key={locale}
                  scope="col"
                  // Named by the language alone: a screen reader repeats the
                  // name on every move between columns.
                  aria-labelledby={columnId(locale)}
                  // In a fixed table the first row's widths size the columns:
                  // the usual width, or the heading's own where that is wider.
                  className="bg-surface-2 text-surface-2-contrast border-outline sticky top-0 z-30 w-[max(var(--translation-table-column),calc(var(--translation-heading-width,0px)+1.5rem+1px))] border-e border-b px-3 py-2.5 text-start font-normal"
                >
                  <div
                    ref={columnHeadingRef}
                    className="flex w-max items-center gap-3 whitespace-nowrap"
                  >
                    <div className="flex items-center gap-2">
                      <span id={columnId(locale)} className="font-semibold">
                        {name}
                      </span>
                      {locale === localization.defaultLocale && (
                        <Badge render={<span />} size="sm" tone="primary">
                          {intl.formatMessage(messages.defaultLanguage)}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <div aria-hidden className="w-10">
                        <ProgressBar
                          orientation="horizontal"
                          percentProgress={
                            used === 0 ? 0 : (translated / used) * 100
                          }
                          nudge={false}
                          // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text
                          label={`${name} translation progress`}
                          className="h-1.5"
                        />
                      </div>
                      <span
                        aria-hidden
                        className="text-xs whitespace-nowrap text-current/70"
                      >
                        {intl.formatMessage(messages.progressCount, {
                          translated,
                          total: used,
                        })}
                      </span>
                      <span className="sr-only" lang="en">
                        {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text */}
                        {`${translated} of ${used} translated`}
                      </span>
                    </div>
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>
        {shownGroups.length === 0 && (
          <tbody>
            <tr>
              <td
                colSpan={columns}
                className="px-3 py-10 text-center text-current/70"
              >
                {emptyMessage()}
              </td>
            </tr>
          </tbody>
        )}
        {groupBodies}
      </Table>
      <p id={helpId} className="sr-only">
        {intl.formatMessage(messages.keyboardHelp)}
      </p>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 px-6 py-3 text-sm text-current/70">
        {footnote && <p>{intl.formatMessage(messages.unlessBrowserLists)}</p>}
        <output aria-live="polite" className="ms-auto whitespace-nowrap">
          {intl.formatMessage(messages.shownCount, { shown, total })}
        </output>
      </div>
    </div>
  );
};

export default TranslationTable;
