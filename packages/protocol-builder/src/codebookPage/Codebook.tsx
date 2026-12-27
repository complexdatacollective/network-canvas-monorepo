import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { findRouteFocusTarget } from '@codaco/fresco-ui/navigation/RouteFocus';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@codaco/fresco-ui/Table';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { scrollParent } from '@codaco/fresco-ui/utils/scrollParent';

import type { CodebookVariableInlineEditorHandle } from '../codebook/components/CodebookVariableInlineEditor.tsx';
import type { CodebookLink } from '../display/codebookLinks.ts';
import { scrollBelowBars } from '../display/scrollBelowBars.ts';
import {
  useEditorHost,
  useEditorProtocol,
  useEditorReadOnly,
} from '../host/EditorHostProvider.tsx';
import { ReadOnlyReason } from '../host/ReadOnlyReason.tsx';
import { ProtocolBuilder } from '../ProtocolBuilder.tsx';
import { useNestedDraftRegistry } from '../stagePage/nestedDrafts.ts';
import {
  type CodebookSection,
  filterCodebookSections,
  LAYOUTS_KEY,
  makeCodebookSectionsOf,
  sectionRows,
  typeSectionKey,
  unusedRowCount,
} from './codebookSections.ts';
import CodebookSidebar, {
  type CodebookSidebarProps,
} from './CodebookSidebar.tsx';
import CodebookToolbar from './CodebookToolbar.tsx';
import {
  type CodebookView,
  CodebookViewContext,
  createCodebookView,
} from './codebookView.ts';
import LayoutsSectionRows from './LayoutsSectionRows.tsx';
import {
  createSectionElementIds,
  SectionElementIdsContext,
  useSectionElementIds,
} from './sectionElements.ts';
import TypeSectionRows, { type OpenAttribute } from './TypeSectionRows.tsx';
import {
  type CodebookColumn,
  useCodebookColumns,
} from './useCodebookColumns.ts';
import { type UndoScope, useCodebookDeletion } from './useCodebookDeletion.tsx';
import { useCodebookEditors } from './useCodebookEditors.tsx';
import { useCurrentSection } from './useCurrentSection.ts';
import { useCutAboveHeadings } from './useCutAboveHeadings.ts';

const messages = defineMessages({
  nothingMatches: {
    id: 'protocolBuilder.codebook.codebook.nothingMatches',
    defaultMessage: 'Nothing matches your search.',
    description:
      'Shown on the Codebook page in place of the list of types and attributes when nothing matches the search and the “Show unused only” filter. Read by the researcher who designs the protocol.',
  },
  nothingUnused: {
    id: 'protocolBuilder.codebook.codebook.nothingUnused',
    defaultMessage: 'Everything in the codebook is used.',
    description:
      'Shown on the Codebook page in place of the list of types and attributes when “Show unused only” is ticked, the search field is empty and nothing is unused. Read by the researcher who designs the protocol.',
  },
  attribute: {
    id: 'protocolBuilder.codebook.table.attribute',
    defaultMessage: 'Attribute',
    description:
      'Heading of the column of attribute names in the table on the Codebook page. Read by the researcher who designs the protocol.',
  },
  validation: {
    id: 'protocolBuilder.codebook.table.validation',
    defaultMessage: 'Validation',
    description:
      'Heading of the column of validation rules, such as Required, in the table on the Codebook page. Read by the researcher who designs the protocol.',
  },
  usedIn: {
    id: 'protocolBuilder.codebook.table.usedIn',
    defaultMessage: 'Used in',
    description:
      'Heading of the column that says how many stages use each attribute, in the table on the Codebook page. Read by the researcher who designs the protocol.',
  },
});

const COLUMN_HEADINGS: Record<CodebookColumn, MessageDescriptor> = {
  attribute: messages.attribute,
  validation: messages.validation,
  usedIn: messages.usedIn,
};

/** The attribute has what the others leave. */
const COLUMN_WIDTHS: Record<CodebookColumn, string> = {
  attribute: '',
  validation: 'w-[24%]',
  usedIn: 'w-[18%]',
};

/** Under the toolbar the table is wider, with room for the name of a stage. */
const TOOLBAR_COLUMN_WIDTHS: Record<CodebookColumn, string> = {
  attribute: '',
  validation: 'w-[28%]',
  usedIn: 'w-[28%]',
};

/** How long what was just created or linked to stays highlighted. */
const HIGHLIGHT_MS = 2500;

/** The height of the column headings, which the card sets. */
const HEADINGS_HEIGHT = 'var(--codebook-headings-height)';

/**
 * The sections with some attributes in them, whether or not the filters would
 * list those: the row that is being edited, and one that was just saved, are
 * not taken off the page by the change that was made there.
 */
const withAttributes = (
  listed: readonly CodebookSection[],
  all: readonly CodebookSection[],
  kept: readonly OpenAttribute[],
): readonly CodebookSection[] => {
  const byKey = new Map(listed.map((section) => [section.key, section]));
  return all.flatMap((section) => {
    const match = byKey.get(section.key);
    const keptHere = new Set(
      kept.flatMap(({ sectionKey, id }) =>
        sectionKey === section.key ? [id] : [],
      ),
    );
    if (keptHere.size === 0) return match ? [match] : [];
    if (section.kind === 'layouts') {
      const matching = match?.kind === 'layouts' ? match.layouts : [];
      const layouts = section.layouts.filter(
        (layout) => matching.includes(layout) || keptHere.has(layout.id),
      );
      return layouts.length > 0 ? [{ ...section, layouts }] : [];
    }
    const matching = match?.kind === 'type' ? match : undefined;
    const attributes = section.attributes.flatMap((attribute) => {
      const shown = matching?.attributes.find(({ id }) => id === attribute.id);
      if (shown) return [shown];
      return keptHere.has(attribute.id) ? [attribute] : [];
    });
    if (matching === undefined && attributes.length === 0) return [];
    const { label: _label, ...rest } = section;
    return [
      {
        ...rest,
        ...(matching?.label === undefined ? {} : { label: matching.label }),
        attributes,
        dynamicAttributes: matching?.dynamicAttributes ?? [],
      },
    ];
  });
};

/** The room that the page already leaves above what is scrolled into view. */
const scrollPaddingAbove = (element: HTMLElement): number => {
  const scroller = scrollParent(element);
  return scroller === null
    ? 0
    : Number.parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0;
};

const hasRow = (
  sections: readonly CodebookSection[],
  { sectionKey, id }: OpenAttribute,
): boolean =>
  sections.some(
    (section) =>
      section.key === sectionKey &&
      sectionRows(section).some((row) => row.id === id),
  );

export type CodebookProps = {
  /**
   * Where the filters are, with the way to each section: in a sidebar beside
   * the table, or in a bar on top of the table, for a host that has a sidebar
   * of its own.
   */
  layout?: 'sidebar' | 'toolbar';
  /** What the page's URL asked to open. */
  link?: CodebookLink;
  /** Told when the page has done with `link`, so that the URL can drop it. */
  onLinkClosed?: () => void;
  undoScope: UndoScope;
};

/**
 * The codebook of the open protocol: the participant, the node types and edge
 * types with their attributes, the interview's dynamic attributes, and the
 * layouts, as one table with the way to each of its sections.
 */
const Codebook = (props: CodebookProps) => {
  const { adapter, protocol } = useEditorHost();
  const protocolId = useSyncExternalStore(
    protocol.subscribe,
    () => protocol.getSnapshot().protocolId,
    () => protocol.getSnapshot().protocolId,
  );
  const { register } = useNestedDraftRegistry();
  const pageId = useId();
  const elementIds = useMemo(() => createSectionElementIds(pageId), [pageId]);
  return (
    // An open editor counts as one of the page's nested editors, so every way
    // off the page asks about its unsaved work.
    <ProtocolBuilder
      adapter={adapter}
      protocolId={protocolId}
      dialogDraftRegistrar={register}
    >
      <ReadOnlyReason>
        <SectionElementIdsContext value={elementIds}>
          <CodebookContent {...props} />
        </SectionElementIdsContext>
      </ReadOnlyReason>
    </ProtocolBuilder>
  );
};

/** Somewhere on the page to move to once it is drawn. */
type Destination = Readonly<{
  sectionKey: string;
  controlId: string;
  highlight: boolean;
}>;

const CodebookContent = ({
  link,
  onLinkClosed,
  undoScope,
  layout = 'sidebar',
}: CodebookProps) => {
  const intl = useAppIntl();
  const inToolbar = layout === 'toolbar';
  const { protocol } = useEditorHost();
  const { rowControlId, sectionControlId } = useSectionElementIds();
  const readOnly = useEditorReadOnly();
  const sectionsOf = useMemo(() => makeCodebookSectionsOf(intl), [intl]);
  const sections = useEditorProtocol(sectionsOf);
  const readSections = useCallback(
    () => sectionsOf(protocol.getSnapshot().protocol),
    [protocol, sectionsOf],
  );

  const [ownView] = useState(createCodebookView);
  const storedView = useContext(CodebookViewContext) ?? ownView;
  const [view, setView] = useState(storedView.get);
  const updateView = useCallback((next: Partial<CodebookView>) => {
    setView((current) => ({ ...current, ...next }));
  }, []);
  useEffect(() => {
    storedView.set(view);
  }, [storedView, view]);
  const { search, unusedOnly, collapsed } = view;
  const filtering = search.trim() !== '' || unusedOnly;

  const editorRef = useRef<CodebookVariableInlineEditorHandle>(null);
  const [openAttribute, setOpenAttribute] = useState<OpenAttribute | null>(
    null,
  );
  // Whether the open attribute has unsaved changes.
  const [edited, setEdited] = useState(false);
  const closeAttribute = useCallback(() => {
    setOpenAttribute(null);
    setEdited(false);
  }, []);
  // An attribute that is gone, for example because its creation was undone,
  // is no longer open, and does not open again if it comes back.
  if (openAttribute !== null && !hasRow(sections, openAttribute)) {
    closeAttribute();
  }
  const { onDiscardAll } = useNestedDraftRegistry();
  useEffect(() => onDiscardAll(closeAttribute), [closeAttribute, onDiscardAll]);
  // The attribute that was saved last, until the filters change.
  const [saved, setSaved] = useState<OpenAttribute | null>(null);

  const matching = useMemo(
    () => filterCodebookSections(sections, { search, unusedOnly }, intl.locale),
    [sections, search, unusedOnly, intl.locale],
  );
  const listed = useMemo(
    () =>
      withAttributes(
        matching,
        sections,
        [openAttribute, saved].filter((attribute) => attribute !== null),
      ),
    [matching, sections, openAttribute, saved],
  );

  const headingRef = useRef<HTMLTableCellElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const columns = useCodebookColumns(tableRef);
  // The toolbar is above the headings, and covers what passes there itself.
  useCutAboveHeadings(tableRef, headingRef, !inToolbar);
  const { reading, current, choose } = useCurrentSection(
    listed.map(({ key }) => key),
    headingRef,
  );

  const [destination, setDestination] = useState<Destination | null>(null);
  const [highlighted, setHighlighted] = useState<string>();
  // What the page last moved to for an editor that is still closing.
  const movedTo = useRef<string | null>(null);

  /** Moves to a section, or to one of its attributes, once it is listed. */
  const goTo = useCallback(
    (
      sectionKey: string,
      {
        attributeId,
        highlight = false,
      }: Readonly<{ attributeId?: string; highlight?: boolean }> = {},
    ) => {
      setView((latest) => {
        // Read from the host: what was just created is not in the sections
        // that this render was given.
        const visible = filterCodebookSections(
          readSections(),
          latest,
          intl.locale,
        );
        const shown =
          attributeId === undefined
            ? visible.some(({ key }) => key === sectionKey)
            : hasRow(visible, { sectionKey, id: attributeId });
        if (shown && !latest.collapsed.has(sectionKey)) return latest;
        return {
          ...(shown ? latest : { search: '', unusedOnly: false }),
          collapsed: new Set(
            [...latest.collapsed].filter((key) => key !== sectionKey),
          ),
        };
      });
      setDestination({
        sectionKey,
        controlId:
          attributeId === undefined
            ? sectionControlId(sectionKey)
            : rowControlId(sectionKey, attributeId),
        highlight,
      });
    },
    [intl.locale, readSections, rowControlId, sectionControlId],
  );

  useLayoutEffect(() => {
    if (destination === null) return;
    const control = document.getElementById(destination.controlId);
    // Not drawn yet: asked again when the sections or the filters change.
    if (control === null) return;
    const isSection =
      destination.controlId === sectionControlId(destination.sectionKey);
    // A section's own box, because its header stays in view as it scrolls.
    const target = control.closest<HTMLElement>(isSection ? 'tbody' : 'tr');
    if (target) {
      // A row is also kept clear of the name line of its section, which can
      // take several lines.
      const nameLine = control.closest('tbody')?.rows[0]?.offsetHeight ?? 0;
      const padding = scrollPaddingAbove(target);
      scrollBelowBars(
        target,
        isSection
          ? `calc(${HEADINGS_HEIGHT} - ${padding}px)`
          : `calc(${HEADINGS_HEIGHT} + ${nameLine}px + 0.5rem - ${padding}px)`,
      );
    }
    control.focus({ preventScroll: true });
    choose(destination.sectionKey);
    if (destination.highlight) {
      movedTo.current = destination.controlId;
      // oxlint-disable-next-line react/set-state-in-effect -- highlighted from the moment that it is drawn and scrolled to, which only an effect knows
      setHighlighted(destination.controlId);
    }
    setDestination(null);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `listed` and `collapsed` are the triggers to look again for what was not drawn yet
  }, [choose, destination, listed, collapsed, sectionControlId]);

  useEffect(() => {
    if (highlighted === undefined) return undefined;
    const timer = setTimeout(() => setHighlighted(undefined), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlighted]);

  /** The first of these sections that the page still lists, or the page. */
  const focusFirstSection = (sectionKeys: readonly string[]) => () => {
    for (const key of sectionKeys) {
      const control = document.getElementById(sectionControlId(key));
      if (control) return control;
    }
    return findRouteFocusTarget();
  };

  /** Does `next` once the open attribute is closed, asking first if need be. */
  const leaveAttribute = (next: () => void) => {
    if (openAttribute !== null && editorRef.current !== null) {
      editorRef.current.requestClose(next);
      return;
    }
    closeAttribute();
    next();
  };

  const toggleAttribute = (sectionKey: string, id: string) => {
    const wasOpen =
      openAttribute?.sectionKey === sectionKey && openAttribute.id === id;
    leaveAttribute(() => {
      if (wasOpen) return;
      setOpenAttribute({ sectionKey, id });
      // Closing the row that was open gave focus to that row.
      document.getElementById(rowControlId(sectionKey, id))?.focus();
    });
  };

  const toggleSection = (sectionKey: string) => {
    const toggle = () =>
      setView((latest) => {
        const next = new Set(latest.collapsed);
        if (!next.delete(sectionKey)) next.add(sectionKey);
        return { ...latest, collapsed: next };
      });
    if (openAttribute?.sectionKey !== sectionKey) {
      toggle();
      return;
    }
    leaveAttribute(() => {
      toggle();
      // Closing the editor gave focus to its row, which goes too.
      document.getElementById(sectionControlId(sectionKey))?.focus();
    });
  };

  const { deleteAttribute, deleteDynamicAttribute, deleteType, deleteLayout } =
    useCodebookDeletion(undoScope, sectionsOf);
  const {
    createEntity,
    editEntity,
    editDynamicAttribute,
    addVariable,
    addLayout,
    dialogs,
  } = useCodebookEditors({
    onCreated: (created) =>
      goTo(typeSectionKey(created), {
        ...(created.attribute === undefined
          ? {}
          : { attributeId: created.attribute }),
        highlight: true,
      }),
    onLayoutCreated: (layoutId) =>
      goTo(LAYOUTS_KEY, { attributeId: layoutId, highlight: true }),
    onLinkClosed: () => onLinkClosed?.(),
    focusAfterClose: () => {
      const id = movedTo.current;
      movedTo.current = null;
      return id === null ? null : document.getElementById(id);
    },
  });

  // Follows a link once: `onLinkClosed` drops it from the URL, so the same
  // link can be followed again.
  const linkKey = link
    ? [link.entity, link.type, link.attribute].join('\n')
    : undefined;
  const followedLink = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (linkKey === followedLink.current) return;
    followedLink.current = linkKey;
    if (link === undefined) return;
    const { attribute } = link;
    const sectionKey = typeSectionKey(link);
    const all = readSections();
    const section = all.find(({ key }) => key === sectionKey);
    // A link to a type that is no longer in the codebook leads nowhere.
    if (section === undefined) return;
    // A dynamic attribute is edited in a dialog, and not in its row.
    if (
      attribute !== undefined &&
      section.kind === 'type' &&
      section.dynamicAttributes.some(({ id }) => id === attribute)
    ) {
      // oxlint-disable-next-line react/set-state-in-effect -- the URL asked for this, and only once it has rendered
      goTo(sectionKey, { attributeId: attribute, highlight: true });
      editDynamicAttribute(section.subject, attribute, { fromLink: true });
      return;
    }
    if (attribute !== undefined && hasRow(all, { sectionKey, id: attribute })) {
      const openLinked = () => {
        setOpenAttribute({ sectionKey, id: attribute });
        goTo(sectionKey, { attributeId: attribute, highlight: true });
      };
      onLinkClosed?.();
      // Another attribute may be open, with unsaved changes to ask about.
      if (editorRef.current === null) openLinked();
      else editorRef.current.requestClose(openLinked);
      return;
    }
    // oxlint-disable-next-line react/set-state-in-effect -- the URL asked for this, and only once it has rendered
    goTo(sectionKey, { highlight: true });
    // The participant and the interview have no editor of that kind; an
    // attribute that is gone leads to the type that it belonged to.
    if (link.type === undefined || attribute !== undefined) onLinkClosed?.();
    else editEntity(link, { fromLink: true });
  }, [
    editDynamicAttribute,
    editEntity,
    editorRef,
    followedLink,
    goTo,
    link,
    linkKey,
    onLinkClosed,
    readSections,
  ]);

  const unusedCount = useMemo(
    () =>
      sections.reduce((count, section) => count + unusedRowCount(section), 0),
    [sections],
  );
  const resultCount = listed.reduce(
    (count, section) => count + sectionRows(section).length,
    0,
  );

  const navigation: CodebookSidebarProps = {
    sections: listed,
    filter: view,
    onFilterChange: (filter) => {
      // An editor with nothing to lose is closed rather than coming
      // and going with what is typed.
      if (openAttribute !== null && !edited) closeAttribute();
      setSaved(null);
      updateView({ search: filter.search, unusedOnly: filter.unusedOnly });
    },
    unusedCount,
    current,
    onSelect: goTo,
    onCreateType: createEntity,
  };
  const table = (
    <div ref={tableRef} className="min-w-0">
      <output aria-live="polite" className="sr-only" lang="en">
        {/* oxlint-disable formatjs/no-literal-string-in-jsx -- screen-reader text */}
        {filtering &&
          (listed.length === 0
            ? 'Nothing matches'
            : `Attributes and layouts found: ${resultCount}. Sections shown: ${listed.length}.`)}
        {/* oxlint-enable formatjs/no-literal-string-in-jsx */}
      </output>
      <Table
        aria-label="Codebook"
        className="table-fixed"
        // The page scrolls, not the table, so that the headings and the
        // header of the section being read can stay in view.
        surfaceProps={{
          className: cx(
            'overflow-clip border-0',
            inToolbar
              ? 'rounded-t-none [--codebook-headings-height:2.75rem]'
              : '[--codebook-headings-height:3.75rem]',
            // What takes focus is scrolled clear of all that stands over
            // the rows: the bars of the app at the top and the bottom,
            // the column headings and a section's name line. A margin of
            // the rows and not a padding of what scrolls, because the
            // sidebar scrolls with the page too and is always in view.
            '[&_tbody_*]:scroll-mt-[calc(var(--protocol-builder-covered-top,0px)+var(--codebook-headings-height)+var(--codebook-name-line-height,4.5rem)+0.5rem)]',
            '[&_tbody_*]:scroll-mb-[calc(var(--protocol-builder-covered-bottom,0px)+0.5rem)]',
          ),
          shadow: 'sm',
        }}
        scrollerClassName="overflow-visible"
      >
        <colgroup>
          {columns.map((column) => (
            <col
              key={column}
              className={cx(
                (inToolbar ? TOOLBAR_COLUMN_WIDTHS : COLUMN_WIDTHS)[column],
                // Room for "Not used" beside a name on a phone.
                column === 'usedIn' && columns.length === 2 && 'w-[32%]',
              )}
            />
          ))}
        </colgroup>
        <TableHeader>
          <TableRow className="h-(--codebook-headings-height) border-b-0 transition-none">
            {columns.map((column, index) => (
              <TableHead
                key={column}
                ref={index === 0 ? headingRef : undefined}
                scope="col"
                className="bg-surface text-surface-contrast font-heading sticky top-(--protocol-builder-covered-top,0px) z-3 w-auto px-4 text-sm font-bold whitespace-normal after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-current/20"
              >
                {intl.formatMessage(COLUMN_HEADINGS[column])}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        {listed.map((section, index) => {
          const shared = {
            columns,
            pinned: section.key === reading,
            highlighted,
            readOnly,
            expanded: !collapsed.has(section.key),
            onToggle: () => toggleSection(section.key),
          };
          const openRowId =
            openAttribute?.sectionKey === section.key
              ? openAttribute.id
              : undefined;
          const focusAfterDeletion = focusFirstSection([
            section.key,
            ...listed.slice(index + 1).map(({ key }) => key),
            ...listed
              .slice(0, index)
              .map(({ key }) => key)
              .toReversed(),
          ]);
          if (section.kind === 'layouts') {
            return (
              <LayoutsSectionRows
                key={section.key}
                {...shared}
                section={section}
                openLayoutId={openRowId}
                onToggleLayout={(id) => toggleAttribute(section.key, id)}
                onDeleteLayout={(deleted) =>
                  deleteLayout(deleted, focusAfterDeletion)
                }
                onAddLayout={addLayout}
                onGoToSection={(key) => goTo(key)}
              />
            );
          }
          const { subject } = section;
          return (
            <TypeSectionRows
              key={section.key}
              {...shared}
              section={section}
              filtered={filtering}
              openAttributeId={openRowId}
              onToggleAttribute={(id) => toggleAttribute(section.key, id)}
              onCloseAttribute={() => {
                closeAttribute();
                if (openAttribute === null) return;
                // Back to the row, which the editor was opened from.
                document
                  .getElementById(rowControlId(section.key, openAttribute.id))
                  ?.focus();
              }}
              onAttributeEditedChange={setEdited}
              onAttributeSaved={() => setSaved(openAttribute)}
              editorRef={editorRef}
              onEditType={(focus) =>
                editEntity(subject, focus === undefined ? {} : { focus })
              }
              onAddAttribute={addVariable}
              onEditDynamicAttribute={(id) => editDynamicAttribute(subject, id)}
              onDeleteDynamicAttribute={(attribute) =>
                deleteDynamicAttribute(subject, attribute, focusAfterDeletion)
              }
              onDeleteAttribute={(owner, attribute) =>
                deleteAttribute(
                  owner,
                  attribute,
                  focusAfterDeletion,
                  closeAttribute,
                )
              }
              onDeleteType={() => {
                if (subject.type !== undefined) {
                  deleteType(subject, section.name, () =>
                    findRouteFocusTarget(),
                  );
                }
              }}
            />
          );
        })}
        {listed.length === 0 && (
          <TableBody>
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="w-auto px-4 py-6 text-center whitespace-normal"
              >
                <Paragraph emphasis="muted" margin="none">
                  {intl.formatMessage(
                    search.trim() === ''
                      ? messages.nothingUnused
                      : messages.nothingMatches,
                  )}
                </Paragraph>
              </TableCell>
            </TableRow>
          </TableBody>
        )}
      </Table>
      {dialogs}
    </div>
  );

  return (
    <div className="@container w-full">
      {inToolbar ? (
        <CodebookToolbar {...navigation}>{table}</CodebookToolbar>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 @min-[60rem]:grid-cols-[17rem_minmax(0,1fr)]">
          <CodebookSidebar {...navigation} />
          {table}
        </div>
      )}
    </div>
  );
};

export default Codebook;
