import { Search } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert } from '@codaco/fresco-ui/Alert';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import NativeSelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import ProgressBar from '@codaco/fresco-ui/ProgressBar';
import { Table } from '@codaco/fresco-ui/Table';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { localizedMessageProblemText } from '@codaco/protocol-builder/fields/LocalizedMessageField';
import {
  findDynamicValueProblems,
  findFieldTextProblems,
  findNodeLabelProblems,
  type CurrentProtocol,
  type FieldTextRule,
  type LocaleTag,
  type LocalizedString,
} from '@codaco/protocol-validation';

import { languageName } from './languageNaming.ts';
import {
  setLocalizedStrings,
  type LocalizedStringUpdate,
} from './localeOperations.ts';
import TranslationCell, {
  AssetManifestContext,
  isBlankTranslation,
  rowValueWithCell,
} from './TranslationCell.tsx';
import {
  placeHeading,
  rowName,
  translationGroups,
  type LocalizationCoverage,
  type TranslationGroup,
  type TranslationRow,
} from './translationRows.ts';
import { useLanguageChange } from './useProtocolLanguages.ts';
import {
  headingItemKey,
  isItemDrawn,
  readWindowKey,
  rowItemKey,
  useWindowedRows,
  windowItemProps,
  type WindowedItem,
} from './useWindowedRows.ts';

export type ShownLanguages = LocaleTag | undefined;

type Filter = 'all' | 'missing';

type Path = TranslationRow['path'];

type Draft = Readonly<{ path: Path; locale: LocaleTag; text: string }>;

type Drafts = ReadonlyMap<string, Draft>;

const rowKey = (path: Path) => JSON.stringify(path);
const cellKey = (path: Path, locale: LocaleTag) =>
  JSON.stringify([path, locale]);

const NO_DRAFTS: Drafts = new Map();
const NO_ERRORS: ReadonlyMap<string, string> = new Map();

const ruleMessage = (rule: FieldTextRule, language: string) => {
  switch (rule) {
    case 'duplicateDiseaseLabel':
      return `Another disease has the same name in ${language}. Give each disease a name participants can tell apart.`;
    case 'duplicateOptionLabel':
      return `Another option of this attribute has the same label in ${language}. Give each option a label participants can tell apart.`;
    case 'interfaceTextWithoutDefaultLanguage':
      return `This string needs a translation into ${language}, the protocol’s default language.`;
    default: {
      const unhandled: never = rule;
      throw new Error('Unhandled rule', { cause: unhandled });
    }
  }
};

const isMissingIn = (row: TranslationRow, locale: LocaleTag) =>
  !Object.hasOwn(row.value, locale);

const rowWithDrafts = (
  row: TranslationRow,
  locales: readonly LocaleTag[],
  drafts: Drafts,
  except?: LocaleTag,
): TranslationRow => ({
  ...row,
  value: locales.reduce<LocalizedString>((value, locale) => {
    const draft = drafts.get(cellKey(row.path, locale));
    return locale === except || draft === undefined
      ? value
      : rowValueWithCell({ ...row, value }, locale, draft.text);
  }, row.value),
});

const GapRow = ({ height, columns }: { height: number; columns: number }) => (
  <tr aria-hidden>
    <td colSpan={columns} className="border-0 p-0" style={{ height }} />
  </tr>
);

export default function TranslationTable({
  protocol,
  groups,
  coverage,
  readOnly,
  shownLanguages,
  onShownLanguagesChange,
  onDirtyChange,
}: Readonly<{
  protocol: CurrentProtocol;
  groups: readonly TranslationGroup[];
  coverage: LocalizationCoverage;
  readOnly: boolean;
  shownLanguages: ShownLanguages;
  onShownLanguagesChange: (shown: ShownLanguages) => void;
  onDirtyChange: (dirty: boolean) => void;
}>) {
  const intl = useAppIntl();
  const change = useLanguageChange();
  const { announce } = useAccessibilityAnnouncements();
  const baseId = useId();
  const tableRef = useRef<HTMLTableElement>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [drafts, setDrafts] = useState<Drafts>(NO_DRAFTS);
  const [errors, setErrors] = useState(NO_ERRORS);
  const [saveProblem, setSaveProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const [discarded, setDiscarded] = useState(0);
  const { locales, defaultLocale } = protocol.localization;
  const visible = useMemo(
    () =>
      shownLanguages === undefined || !locales.includes(shownLanguages)
        ? locales
        : locales.filter(
            (locale) => locale === defaultLocale || locale === shownLanguages,
          ),
    [defaultLocale, locales, shownLanguages],
  );

  const dirty = drafts.size > 0;
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const rowsByKey = useMemo(
    () =>
      new Map(
        groups.flatMap((group) =>
          group.rows.map((row) => [rowKey(row.path), row] as const),
        ),
      ),
    [groups],
  );

  const shownGroups = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return groups
      .map((group) => ({
        group,
        heading: placeHeading(intl, protocol, group.place),
        rows: group.rows
          .map((row) => ({ row, name: rowName(intl, protocol, row) }))
          .filter(({ row, name }) => {
            if (
              filter === 'missing' &&
              !visible.some((locale) => isMissingIn(row, locale))
            )
              return false;
            if (search === '') return true;
            return [name, ...Object.values(row.value)].some((text) =>
              text.toLocaleLowerCase().includes(search),
            );
          }),
      }))
      .filter(({ rows }) => rows.length > 0);
  }, [filter, groups, intl, protocol, query, visible]);
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0);
  const shown = shownGroups.reduce((sum, group) => sum + group.rows.length, 0);

  const arranged = useMemo(() => {
    const items: WindowedItem[] = [];
    const itemIndexes = new Map<string, number>();
    const numbered = shownGroups.map((group) => {
      const headingItem = items.length;
      itemIndexes.set(headingItemKey(group.group.key), headingItem);
      items.push({ key: headingItemKey(group.group.key), heading: true });
      for (const { row } of group.rows) {
        itemIndexes.set(rowItemKey(rowKey(row.path)), items.length);
        items.push({ key: rowItemKey(rowKey(row.path)), heading: false });
      }
      return { ...group, headingItem };
    });
    return { items, itemIndexes, numbered };
  }, [shownGroups]);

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
  }, [arranged.itemIndexes, focusedItem, revealedItem]);
  const windowing = useWindowedRows({
    tableRef,
    items: arranged.items,
    pinned,
  });
  const { windowed, scrollToItem } = windowing;
  const ariaRowIndex = (item: number) => (windowed ? item + 2 : undefined);

  const [focusCell, setFocusCell] = useState<Draft | null>(null);
  useEffect(() => {
    if (focusCell === null) return;
    const item = rowItemKey(rowKey(focusCell.path));
    const index = arranged.itemIndexes.get(item);
    if (
      windowed &&
      index !== undefined &&
      !isItemDrawn(tableRef.current, item)
    ) {
      if (revealedItem !== item) {
        setRevealedItem(item);
        scrollToItem(index);
      }
      return;
    }
    const cell = Array.from(
      tableRef.current?.querySelectorAll<HTMLElement>('[data-cell]') ?? [],
    ).find(
      (element) =>
        element.dataset.cell === cellKey(focusCell.path, focusCell.locale),
    );
    cell?.querySelector<HTMLElement>('textarea, button')?.focus();
    cell?.scrollIntoView({ block: 'center' });
    setFocusCell(null);
    setRevealedItem(null);
  }, [arranged.itemIndexes, focusCell, revealedItem, scrollToItem, windowed]);

  const focusInTable = useRef(false);
  const onTableFocus = (target: EventTarget) => {
    focusInTable.current = true;
    if (!windowed) return;
    const key = readWindowKey(target);
    if (key) setFocusedItem(key);
  };
  const onTableBlur = () => {
    focusInTable.current = false;
    if (!windowed) return;
    queueMicrotask(() => {
      if (
        !focusInTable.current &&
        document.hasFocus() &&
        !tableRef.current?.contains(document.activeElement)
      )
        setFocusedItem(null);
    });
  };

  const problemFor = (
    row: TranslationRow,
    locale: LocaleTag,
    text: string,
    held: Drafts,
  ): string | undefined => {
    const others = rowWithDrafts(row, locales, held, locale);
    const value = rowValueWithCell(others, locale, text);
    if (Object.keys(value).length === 0)
      return `This is the only translation, and it is in ${languageName(locale)}. Add a translation in another language before clearing it.`;
    if (row.arguments !== undefined) {
      const problem = localizedMessageProblemText(value, row.arguments, intl);
      if (problem !== undefined) return problem;
    }
    if (row.dynamicValues !== undefined && !isBlankTranslation(row, text)) {
      const hits = [
        { path: [...row.path], value, dynamicValues: row.dynamicValues },
      ];
      const at = JSON.stringify([...row.path, locale]);
      const problem = (
        row.dynamicValues === 'nodeLabel'
          ? findNodeLabelProblems({ codebook: protocol.codebook }, hits)
          : findDynamicValueProblems(
              { codebook: protocol.codebook, stages: protocol.stages },
              hits,
            )
      ).find((candidate) => JSON.stringify(candidate.path) === at);
      if (problem !== undefined) return problem.message;
    }
    const parsed = row.schema.safeParse(value);
    if (!parsed.success)
      return `This translation cannot be saved as it is written. Details: ${parsed.error.issues[0]?.message ?? 'unknown problem'}`;
    return undefined;
  };

  const updatesFrom = (
    rows: ReadonlyMap<string, TranslationRow>,
    held: Drafts,
  ): LocalizedStringUpdate[] | undefined => {
    const touched = new Map<string, TranslationRow>();
    for (const { path, locale } of held.values()) {
      const row = rows.get(rowKey(path));
      if (row === undefined || !locales.includes(locale)) return undefined;
      touched.set(rowKey(path), row);
    }
    return [...touched.values()].map((row) => ({
      path: row.path,
      value: rowWithDrafts(row, locales, held).value,
    }));
  };

  const setCellError = (key: string, error: string | undefined) =>
    setErrors((current) => {
      if (current.get(key) === error) return current;
      const next = new Map(current);
      if (error === undefined) next.delete(key);
      else next.set(key, error);
      return next;
    });

  const changeCell = useCallback(
    (path: Path, locale: LocaleTag, text: string | undefined) => {
      const key = cellKey(path, locale);
      setDrafts((current) => {
        const next = new Map(current);
        if (text === undefined) next.delete(key);
        else next.set(key, { path, locale, text });
        return next;
      });
    },
    [],
  );

  const leaveCell = (row: TranslationRow, locale: LocaleTag) => {
    const key = cellKey(row.path, locale);
    const draft = drafts.get(key);
    setCellError(
      key,
      draft === undefined
        ? undefined
        : problemFor(row, locale, draft.text, drafts),
    );
  };

  const discard = () => {
    setDrafts(NO_DRAFTS);
    setErrors(NO_ERRORS);
    setSaveProblem('');
    setDiscarded((count) => count + 1);
    announce('Discarded the unsaved translations.');
  };

  const save = async () => {
    if (readOnly || saving || drafts.size === 0) return;
    setSaveProblem('');
    const updates = updatesFrom(rowsByKey, drafts);
    if (updates === undefined) {
      const problem =
        'These translations cannot be saved, because the wording they belong to, or their language, has been removed from the protocol. Discard them and try again.';
      setSaveProblem(problem);
      announce(problem);
      return;
    }
    const found = new Map<string, string>();
    for (const [key, { path, locale, text }] of drafts) {
      const row = rowsByKey.get(rowKey(path));
      const problem =
        row === undefined ? undefined : problemFor(row, locale, text, drafts);
      if (problem !== undefined) found.set(key, problem);
    }
    const after = setLocalizedStrings(protocol, updates);
    if (after.ok) {
      const known = new Set(
        findFieldTextProblems(protocol).map((problem) =>
          JSON.stringify([problem.rule, problem.path, problem.locale]),
        ),
      );
      for (const problem of findFieldTextProblems(after.protocol)) {
        const key = cellKey(problem.path, problem.locale);
        if (
          !drafts.has(key) ||
          found.has(key) ||
          known.has(
            JSON.stringify([problem.rule, problem.path, problem.locale]),
          )
        )
          continue;
        found.set(key, ruleMessage(problem.rule, languageName(problem.locale)));
      }
    }
    if (found.size > 0) {
      setErrors(found);
      announce(
        found.size === 1
          ? 'One translation cannot be saved. Nothing was saved.'
          : `${found.size} translations cannot be saved. Nothing was saved.`,
      );
      const first = [...drafts].find(([key]) => found.has(key));
      if (first !== undefined) setFocusCell(first[1]);
      return;
    }
    setSaving(true);
    const count = drafts.size;
    const saved = drafts;
    const failure = await change((current) => {
      const now = new Map(
        translationGroups(current).flatMap((group) =>
          group.rows.map((row) => [rowKey(row.path), row] as const),
        ),
      );
      const latest = updatesFrom(now, saved);
      return latest === undefined
        ? { ok: false, reason: 'not-localized-string' }
        : setLocalizedStrings(current, latest);
    });
    setSaving(false);
    if (failure !== undefined) {
      setSaveProblem(failure);
      announce(failure);
      return;
    }
    setDrafts((current) =>
      current === saved
        ? NO_DRAFTS
        : new Map(
            [...current].filter(
              ([key, draft]) => saved.get(key)?.text !== draft.text,
            ),
          ),
    );
    setErrors(NO_ERRORS);
    announce(
      count === 1 ? 'Saved 1 translation.' : `Saved ${count} translations.`,
    );
  };

  const move = (rowIndex: number, colIndex: number, delta: number) => {
    const target = tableRef.current?.querySelector<HTMLElement>(
      `[data-row="${rowIndex + delta}"][data-col="${colIndex}"]`,
    );
    if (target === null || target === undefined) return false;
    target.focus();
    if (target instanceof HTMLTextAreaElement) {
      const end = target.value.length;
      target.setSelectionRange(end, end);
    }
    return true;
  };

  const columnId = (locale: LocaleTag) => `${baseId}-col-${locale}`;
  const columns = visible.length + 1;

  const bodies: ReactNode[] = [];
  let currentRow = 0;
  let skippedFrom: number | null = null;
  const closeSkipped = (to: number) => {
    if (skippedFrom === null) return;
    const from = arranged.numbered[skippedFrom];
    if (from === undefined) return;
    bodies.push(
      <tbody key={`gap-${from.group.key}`}>
        <GapRow
          height={windowing.heightBetween(
            from.headingItem,
            arranged.numbered[to]?.headingItem ?? arranged.items.length,
          )}
          columns={columns}
        />
      </tbody>,
    );
    skippedFrom = null;
  };
  arranged.numbered.forEach(({ group, heading, rows, headingItem }, index) => {
    const firstRow = currentRow;
    currentRow += rows.length;
    const rowItem = (position: number) => headingItem + 1 + position;
    const drawn = rows.map((_, position) =>
      windowing.isDrawn(rowItem(position)),
    );
    if (!windowing.isDrawn(headingItem) && !drawn.includes(true)) {
      skippedFrom ??= index;
      return;
    }
    closeSkipped(index);
    const groupId = `${baseId}-group-${index}`;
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
    rows.forEach(({ row, name }, position) => {
      if (!drawn[position]) {
        gapFrom ??= position;
        return;
      }
      closeGap(position);
      const rowIndex = firstRow + position;
      const rowHeaderId = `${groupId}-row-${rowIndex}`;
      children.push(
        <tr
          key={rowKey(row.path)}
          ref={windowing.measure}
          aria-rowindex={ariaRowIndex(rowItem(position))}
          {...(windowed
            ? windowItemProps(rowItemKey(rowKey(row.path)))
            : undefined)}
        >
          <th
            id={rowHeaderId}
            scope="row"
            className="border-outline border-e border-b px-3 py-2 text-start align-top text-sm font-normal wrap-anywhere"
          >
            {name}
          </th>
          {visible.map((locale, colIndex) => {
            const key = cellKey(row.path, locale);
            return (
              <TranslationCell
                key={`${locale}-${discarded}`}
                protocol={protocol}
                row={row}
                locale={locale}
                labelledBy={`${groupId} ${rowHeaderId} ${columnId(locale)}`}
                rowIndex={rowIndex}
                colIndex={colIndex}
                readOnly={readOnly || saving}
                draft={drafts.get(key)?.text}
                error={errors.get(key)}
                onMove={(delta) => move(rowIndex, colIndex, delta)}
                onChange={(text) => changeCell(row.path, locale, text)}
                onRevert={() => {
                  changeCell(row.path, locale, undefined);
                  setCellError(key, undefined);
                }}
                onLeave={() => leaveCell(row, locale)}
              />
            );
          })}
        </tr>,
      );
    });
    closeGap(rows.length);
    bodies.push(
      <tbody key={group.key}>
        <tr
          ref={windowing.measure}
          aria-rowindex={ariaRowIndex(headingItem)}
          {...(windowed
            ? windowItemProps(headingItemKey(group.key))
            : undefined)}
        >
          <th
            id={groupId}
            colSpan={columns}
            scope="rowgroup"
            className="bg-surface-1 text-surface-1-contrast border-outline border-b px-3 py-2 text-start text-sm"
          >
            <span lang={heading.lang}>{heading.text}</span>
          </th>
        </tr>
        {children}
      </tbody>,
    );
  });
  closeSkipped(arranged.numbered.length);

  return (
    <section
      aria-labelledby={`${baseId}-heading`}
      className="flex min-w-0 flex-col gap-3"
    >
      <Heading id={`${baseId}-heading`} level="h3" margin="none" tabIndex={-1}>
        Translations
      </Heading>
      <Paragraph margin="none">
        Every localized string that participants read, with its translation into
        each language. Changes are kept in the table until you save them. Press
        Escape to undo the change in the cell you are editing, and Enter (or
        Control+Enter in a translation of several lines) to move to the next
        string.
      </Paragraph>
      <div className="flex flex-wrap items-center gap-3">
        <InputField
          type="search"
          value={query}
          onChange={(value) => setQuery(value ?? '')}
          placeholder="Search translations"
          aria-label="Search translations"
          prefixComponent={<Search aria-hidden className="size-4" />}
          size="sm"
          className="max-w-80 min-w-60 flex-1"
        />
        <NativeSelectField
          name="translation-filter"
          aria-label="Translations to show"
          value={filter}
          onChange={(value) =>
            setFilter(value === 'missing' ? 'missing' : 'all')
          }
          options={[
            { value: 'all', label: 'All translations' },
            { value: 'missing', label: 'Missing translations' },
          ]}
          size="sm"
          className="w-auto"
        />
        {locales.length > 2 && (
          <NativeSelectField
            name="translation-languages"
            aria-label="Languages to show"
            value={shownLanguages ?? '*'}
            onChange={(value) =>
              onShownLanguagesChange(
                typeof value === 'string' && locales.includes(value)
                  ? value
                  : undefined,
              )
            }
            options={[
              { value: '*', label: 'All languages' },
              ...locales
                .filter((locale) => locale !== defaultLocale)
                .map((locale) => ({
                  value: locale,
                  label: `${languageName(defaultLocale)} and ${languageName(locale)}`,
                })),
            ]}
            size="sm"
            className="w-auto"
          />
        )}
        <div className="ms-auto flex gap-2">
          <Button
            size="sm"
            aria-disabled={!dirty || saving || undefined}
            onClick={() => {
              if (dirty && !saving) discard();
            }}
          >
            Discard changes
          </Button>
          <Button
            size="sm"
            color="primary"
            aria-disabled={readOnly || !dirty || saving || undefined}
            data-nc="save-translations"
            onClick={() => void save()}
          >
            {saving ? 'Saving…' : 'Save translations'}
          </Button>
        </div>
      </div>
      {saveProblem !== '' && <Alert variant="destructive">{saveProblem}</Alert>}
      <AssetManifestContext value={protocol.assetManifest}>
        <Table
          ref={tableRef}
          bodyScroll
          aria-labelledby={`${baseId}-heading`}
          aria-rowcount={windowed ? arranged.items.length + 1 : undefined}
          surfaceProps={{ className: 'max-h-[75vh]' }}
          scrollerClassName={windowed ? '[overflow-anchor:none]' : undefined}
          onFocus={(event) => onTableFocus(event.target)}
          onBlur={onTableBlur}
          className="w-full table-fixed border-separate border-spacing-0"
          style={{ minWidth: `calc(12rem + ${visible.length} * 14rem)` }}
        >
          <colgroup>
            <col className="w-48" />
            {visible.map((locale) => (
              <col key={locale} />
            ))}
          </colgroup>
          <thead>
            <tr aria-rowindex={windowed ? 1 : undefined}>
              <th
                scope="col"
                className="bg-surface-2 text-surface-2-contrast border-outline sticky top-0 z-30 border-e border-b px-3 py-2 text-start text-sm font-semibold"
              >
                Location
              </th>
              {visible.map((locale) => {
                const entry = coverage.locales.find(
                  (candidate) => candidate.locale === locale,
                );
                const translated = entry?.translated ?? 0;
                const name = languageName(locale);
                return (
                  <th
                    key={locale}
                    scope="col"
                    aria-labelledby={columnId(locale)}
                    className="bg-surface-2 text-surface-2-contrast border-outline sticky top-0 z-30 border-e border-b px-3 py-2 text-start font-normal"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span id={columnId(locale)} className="font-semibold">
                        {name}
                      </span>
                      {locale === defaultLocale && (
                        <Badge render={<span />} size="sm" tone="primary">
                          Default
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <div aria-hidden className="w-10">
                        <ProgressBar
                          orientation="horizontal"
                          percentProgress={
                            coverage.total === 0
                              ? 0
                              : (translated / coverage.total) * 100
                          }
                          nudge={false}
                          label={`${name} translation progress`}
                          className="h-1.5"
                        />
                      </div>
                      <span className="text-xs text-current/70">
                        {translated} of {coverage.total} translated
                      </span>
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
                  className="px-3 py-8 text-center text-current/70"
                >
                  {total === 0
                    ? 'There is nothing to translate yet.'
                    : 'Nothing matches your search.'}
                </td>
              </tr>
            </tbody>
          )}
          {bodies}
        </Table>
      </AssetManifestContext>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm text-current/70">
        <p className="m-0">
          * Participants may see another language instead, if their browser
          lists one that has a translation.
        </p>
        <output aria-live="polite" className="ms-auto">
          Showing {shown} of {total} {total === 1 ? 'string' : 'strings'}
          {dirty
            ? `, ${drafts.size} unsaved ${drafts.size === 1 ? 'change' : 'changes'}`
            : ''}
        </output>
      </div>
    </section>
  );
}
