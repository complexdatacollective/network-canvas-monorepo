import { Undo } from 'lucide-react';
import {
  type FocusEvent,
  Fragment,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import type { RichTextAssetBlocks } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { useFormFieldScope } from '@codaco/fresco-ui/form/store/formStoreProvider';
import {
  markdownElementsFor,
  RenderMarkdown,
} from '@codaco/fresco-ui/RenderMarkdown';
import {
  AssetBlockLine,
  createAssetBlockImages,
} from '@codaco/protocol-builder/fields/assetBlocks/assetBlockImages';
import { createAssetBlockView } from '@codaco/protocol-builder/fields/assetBlocks/AssetBlockView';
import { DynamicMessageEditor } from '@codaco/protocol-builder/fields/dynamicText/DynamicMessageEditor';
import {
  type BlockMarkdown,
  DynamicMessageSummary,
} from '@codaco/protocol-builder/fields/dynamicText/DynamicMessageSummary';
import {
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from '@codaco/protocol-builder/fields/dynamicText/editorEnvironment';
import type { DynamicMessageSite } from '@codaco/protocol-builder/fields/dynamicText/messageSite';
import {
  WordingSlot,
  type WordingSource,
} from '@codaco/protocol-builder/fields/dynamicText/WordingPopover';
import RichTextField from '@codaco/protocol-builder/fields/RichTextField';
import {
  localeDirection,
  type ProtocolLocalization,
  resolveTranslation,
} from '@codaco/protocol-builder/localization/localizedText';
import { ProtocolLocalizationProvider } from '@codaco/protocol-builder/localization/ProtocolLocalization';
import { textFieldPropsFor } from '@codaco/protocol-builder/localization/textShape';
import { FieldTextInTable } from '@codaco/protocol-builder/sections/form-document/FieldTextInTable';
import { FormDocumentEditor } from '@codaco/protocol-builder/sections/form-document/FormDocumentEditor';
import {
  type FormFieldDraft,
  formFieldDraftsOf,
} from '@codaco/protocol-builder/sections/form-document/formDocumentValue';
import {
  assetBlockFile,
  codebookDefinitionValueContext,
  type ContextualBinding,
  DEFAULT_NODE_LABEL,
  DEFAULT_NODE_LABEL_INTERFACE_TEXT,
  defaultNodeLabelText,
  isDefaultNodeLabel,
  ownerOfTextPath,
  parseDynamicValueName,
  rewriteDynamicValueReferences,
  type DynamicValueSite,
  dynamicValueContextFor,
  interfaceTextValueContext,
  LABEL_DEFINITION_KEY,
  type LocaleTag,
  type LocalizedString,
  type LocalizedStringFormat,
  getStageNodeTypes,
  type Stage,
} from '@codaco/protocol-validation';
import { isRecord, lineBreaksAsSpaces } from '@codaco/shared-consts';
import { LineInParagraph } from '~/components/LineInParagraph';
import { useAppSelector } from '~/ducks/hooks';
import type { TranslationRow } from '~/selectors/issues';
import { getDisplayAssetManifest, getProtocol } from '~/selectors/protocol';
import { cx } from '~/utils/cva';

import { useStablePath } from './cellNames';
import { formVariables } from './formTranslations';
import {
  findRow,
  cellMessage,
  getMissingVersions,
  hasUntranslatedVersions,
  isBlankTranslation,
  missingVersionsOf,
  rowValueWithCell,
  sourceOf,
  suppliedCellText,
} from './rowText';
import { isWholeLogic } from './sourceLogic';
import {
  type DefinitionsInTable,
  useDefinitionsInTable,
  useInTableAt,
  useTranslationDraft,
  useUsedInTable,
  useWordingWrite,
} from './translationDrafts';
import { useLanguageName } from './useLanguageName';

/**
 * The description of a cell whose translation still has versions of its
 * logic to translate. Read only by a screen reader, so English (see
 * `@codaco/app-i18n`): a sighted user sees the row's "Needs translation" tag
 * and the empty versions in the cell's logic.
 */
const UNTRANSLATED_VERSIONS = 'Some versions are not translated yet.';

const messages = defineMessages({
  shownIn: {
    id: 'architect.localization.translationTable.shownIn',
    defaultMessage: 'Shown in {language}',
    description:
      'Tag in an empty cell of the translation table, under the wording participants see instead of the missing translation. language is the language of that wording.',
  },
  shownInUnlessBrowserLists: {
    id: 'architect.localization.translationTable.shownInUnlessBrowserLists',
    defaultMessage: 'Shown in {language}*',
    description:
      'Tag in an empty cell of the translation table, under the wording participants see instead of the missing translation, when they may see another language instead. The asterisk refers to a note below the table explaining that the participant’s browser can list a language that has a translation. language is the language of the wording shown.',
  },
  notTranslated: {
    id: 'architect.localization.translationTable.notTranslated',
    defaultMessage: 'Not translated yet. Participants see it in {language}.',
    description:
      'Screen-reader description of an empty cell of the translation table, when participants see a closely related language instead, such as Brazilian Portuguese for European Portuguese. language is that language.',
  },
  notTranslatedUnlessBrowserLists: {
    id: 'architect.localization.translationTable.notTranslatedUnlessBrowserLists',
    defaultMessage:
      'Not translated yet. Participants see it in {language}, unless their browser also lists a language that has a translation.',
    description:
      'Screen-reader description of an empty cell of the translation table. Participants see the wording in another language their web browser lists, when it has a translation in one, and otherwise in language: the protocol’s default language, or failing that another of its languages.',
  },
  formFieldTextsInRows: {
    id: 'architect.localization.translationTable.formFieldTextsInRows',
    defaultMessage:
      'The question and hint of each field are translated in their own rows.',
    description:
      'Shown below the text of a form in the translation table. The text of the form is translated in this cell, and the fields of the form are shown in it, but the question and hint of each field have their own rows in the table.',
  },
  notUsed: {
    id: 'architect.localization.translationTable.notUsed',
    defaultMessage: 'Not used in {language}',
    description:
      'Shown in a cell of the translation table in place of a translation, when the localized string is not used in that language: the question or hint of a field that the form in that language does not include. The cell cannot be edited. language is the name of the language.',
  },
  suppliedWording: {
    id: 'architect.localization.translationTable.suppliedWording',
    defaultMessage: 'Wording supplied by Network Canvas',
    description:
      'Tag under a cell of the translation table that contains the wording supplied by Network Canvas, in the cell’s language, for the default label of nodes. Participants see this wording until the protocol has its own wording for this cell.',
  },
  versionNotTranslated: {
    id: 'architect.localization.translationTable.versionNotTranslated',
    defaultMessage: 'Not translated yet.',
    description:
      'Shown in a cell of the translation table under one version of a piece of logic (such as the wording shown for one answer) when the version has words in the protocol’s default language but none yet in the cell’s language.',
  },
  noTranslation: {
    id: 'architect.localization.translationTable.noTranslation',
    defaultMessage: 'Not translated into any language.',
    description:
      'Shown in an empty cell of the translation table when the localized string has no translation in any of the protocol’s languages.',
  },
});

export type TranslationCellProps = {
  /** The text, as the protocol has it. */
  row: TranslationRow;
  locale: LocaleTag;
  localization: ProtocolLocalization;
  /** The row header and column header that name the cell. */
  labelledBy: string;
  rowIndex: number;
  colIndex: number;
  /** Moves focus to the cell `delta` rows away; false where there is none. */
  onMove: (delta: number) => boolean;
};

// A cell pointed at gets a thin frame and a cell being edited a thick one, so
// the two read apart without relying on colour.
const CELL_CLASSES = cx(
  'border-outline relative border-e border-b p-0 align-top',
  'hover:not-focus-within:bg-current/3 hover:not-focus-within:outline-1 hover:not-focus-within:-outline-offset-1 hover:not-focus-within:outline-current/30',
  'focus-within:bg-input focus-within:text-input-contrast focus-within:outline-primary focus-within:outline-2 focus-within:-outline-offset-2',
);

// A cell whose text cannot be saved is framed as an error, beside the note
// that says why.
const INVALID_CELL_CLASSES = 'focus-within:outline-destructive';

/** The attribute that marks a cell's Undo button (`UndoButton`). */
const UNDO_BUTTON_ATTRIBUTE = 'data-cell-undo';

const isUndoButton = (target: EventTarget | null) =>
  target instanceof Element && target.hasAttribute(UNDO_BUTTON_ATTRIBUTE);

/**
 * In the end corner of a cell that has a change not yet saved into the
 * protocol: marks the change, and puts back what the protocol has. Saving
 * the table saves the change, and the button goes. Its name is read only by
 * a screen reader, so it is plain English.
 */
const UndoButton = ({ onUndo }: { onUndo: () => void }) => (
  <IconButton
    size="sm"
    variant="text"
    color="primary"
    icon={<Undo aria-hidden />}
    aria-label="Undo changes to this cell"
    lang="en"
    data-cell-undo=""
    onClick={onUndo}
    className="absolute inset-e-1 bottom-1 size-6 text-sm"
  />
);

// The text, the stand-in that shows through an empty cell, and the sizer that
// grows the cell share one padding and wrapping, so each lines up over the
// others. The padding at the end leaves room for the Undo button, so that it
// never covers the text. A word longer than the column breaks wherever it
// must: the cell is a grid item, which `break-word` would let widen past its
// column.
const CELL_END_PADDING = 'pe-8';
const CELL_TEXT_CLASSES = cx('py-2 ps-3 wrap-anywhere', CELL_END_PADDING);
const PLAIN_TEXT_CLASSES = cx(CELL_TEXT_CLASSES, 'whitespace-pre-wrap');

/** Every declared language the text has a translation in. */
const translatedLocales = (
  value: LocalizedString,
  localization: ProtocolLocalization,
) => localization.locales.filter((locale) => Object.hasOwn(value, locale));

const headingAsParagraph = ({ children }: { children?: ReactNode }) => (
  <p className="mb-2 font-semibold last:mb-0">{children}</p>
);

// What a cell draws text with: what the interview draws it with, but for
// links. Headings would add to the page's outline from inside a table cell,
// and a link would add a stop to the Tab order between cells, so a cell
// draws headings as bold lines and links as their text.
const cellMarkdownElements = (singleLine: boolean) =>
  markdownElementsFor(singleLine).filter((element) => element !== 'a');

const CellParagraph = ({ children }: { children?: ReactNode }) => (
  <p className="mb-2 last:mb-0">{children}</p>
);

const cellMarkdownComponents = {
  p: CellParagraph,
  h1: headingAsParagraph,
  h2: headingAsParagraph,
  h3: headingAsParagraph,
  h4: headingAsParagraph,
  h5: headingAsParagraph,
  h6: headingAsParagraph,
};

/** The file a block names, as the protocol being translated holds it. */
const useProtocolAsset = (assetId: string) =>
  assetBlockFile(useAppSelector(getDisplayAssetManifest), assetId);

// A file a text holds as a block is one line in a cell that shows the text
// (see `createAssetBlockImages`), and the same line in a cell that edits it,
// with what changes how it shows below it while it is selected. The table
// has no way to add one: which files a page shows is the page's to decide,
// in its stage editor, and a translation says the same page in other words.
const CELL_BLOCK_IMAGES = createAssetBlockImages(useProtocolAsset);
const CELL_ASSET_BLOCKS: RichTextAssetBlocks = {
  View: createAssetBlockView({
    useAsset: useProtocolAsset,
    Preview: ({ kind, name }) => <AssetBlockLine kind={kind} name={name} />,
  }),
};

/** The same rules for text that shows values. */
const CELL_BLOCK_MARKDOWN: BlockMarkdown = {
  allowedElements: cellMarkdownElements(false),
  components: cellMarkdownComponents,
};
const CELL_ASSET_BLOCK_MARKDOWN: BlockMarkdown = {
  ...CELL_BLOCK_MARKDOWN,
  blockImages: CELL_BLOCK_IMAGES,
};

const CellMarkdown = ({
  children,
  assetBlocks,
  singleLine,
}: {
  children: string;
  /** Whether the text holds files as blocks, which a cell then names. */
  assetBlocks: boolean;
  /**
   * Whether the text is one line, which is drawn with only what the editor
   * offers for one line (bold and italics), as the interview draws it.
   */
  singleLine: boolean;
}) => (
  <LineInParagraph singleLine={singleLine} paragraph={CellParagraph}>
    <RenderMarkdown
      allowedElements={cellMarkdownElements(singleLine)}
      components={cellMarkdownComponents}
      blockImages={assetBlocks ? CELL_BLOCK_IMAGES : undefined}
      unwrapDisallowed
    >
      {children}
    </RenderMarkdown>
  </LineInParagraph>
);

/**
 * The translation participants reading in `locale` see where the text has none
 * of its own, or null where it has no translation at all. Only a related
 * language is certain: Architect cannot know which other languages a browser
 * lists, and that only matters when the text has more than one translation to
 * choose from. `own` when the text has a translation in `locale` itself,
 * which an empty cell's text has only where Network Canvas words it.
 */
export const fallbackFor = (
  value: LocalizedString | undefined,
  locale: LocaleTag,
  localization: ProtocolLocalization,
) => {
  if (value === undefined) return null;
  const translated = translatedLocales(value, localization);
  if (translated.length === 0) return null;
  const shown = resolveTranslation(value, localization, locale);
  return shown.lang === undefined
    ? null
    : {
        text: shown.text,
        lang: shown.lang,
        dir: shown.dir,
        own: Object.hasOwn(value, locale),
        unlessBrowserLists:
          shown.matchedBy !== 'selected' && translated.length > 1,
      };
};

/**
 * What participants reading in `locale` see while the cell is empty, muted:
 * Network Canvas's own wording in that language for a text it words, which
 * the cell goes back to when it is left empty, and otherwise the text the
 * interview falls back to, tagged with its language.
 */
type FallbackProps = {
  value: LocalizedString | undefined;
  format: LocalizedStringFormat;
  /** Whether the text holds files as blocks (see `CellMarkdown`). */
  assetBlocks?: boolean;
  /** Whether the text is one line (see `CellMarkdown`). */
  singleLine?: boolean;
  locale: LocaleTag;
  localization: ProtocolLocalization;
  /**
   * For text that shows values: where it sits, and whether its field holds
   * several lines (see `DynamicMessageSummary`).
   */
  dynamic?: Readonly<{
    site: DynamicMessageSite;
    singleLine: boolean;
    /** Whether its words are markdown; as `format` says when not given. */
    markdown?: boolean;
    /** How the cell reads the text (see `CellWording`). */
    read?: (message: string) => string;
    fieldSummary?: (fieldId: string) => ReactNode;
  }>;
  /**
   * The source's logic that a translation in `locale` starts from, each
   * version empty (`startingTranslation`): drawn in place of the text that
   * participants see, with each version that has words in `source` drawn
   * as not translated yet. No tag names a language then: none of the
   * wording that participants see is drawn.
   */
  starting?: string;
  /** The text that `starting` starts from (see `DynamicSummary`). */
  source?: string | undefined;
};

/**
 * How text with values draws `message`: one piece of logic in a line is
 * written out, each version under the case it is shown in, as text of
 * several lines draws a logic block; other text of one line is drawn in a
 * paragraph, with its logic as the pill of its versions.
 */
const linesOf = (message: string, markdown: boolean, singleLine: boolean) => {
  const writtenOut = singleLine && markdown && isWholeLogic(message);
  return {
    multiline: !singleLine || writtenOut,
    inParagraph: singleLine && !writtenOut,
  };
};

/** A text with values, read-only, drawn as `linesOf` says. */
const DynamicSummary = ({
  message,
  markdown,
  singleLine,
  locale,
  site,
  assetBlocks,
  fieldSummary,
  source,
}: Readonly<{
  message: string;
  markdown: boolean;
  singleLine: boolean;
  locale: LocaleTag;
  site: DynamicMessageSite;
  assetBlocks: boolean;
  fieldSummary?: (fieldId: string) => ReactNode;
  /**
   * The text that `message` translates, whose versions that have words are
   * drawn as not translated yet where `message` has none.
   */
  source?: string | undefined;
}>) => {
  const { multiline, inParagraph } = linesOf(message, markdown, singleLine);
  return (
    <LineInParagraph singleLine={inParagraph} paragraph={CellParagraph}>
      <DynamicMessageSummary
        message={message}
        markdown={markdown}
        multiline={multiline}
        // A line of text written out by version is inline logic, which
        // chooses wording, as its editor calls it.
        logicChooses={singleLine ? 'wording' : 'content'}
        locale={locale}
        site={site}
        blockMarkdown={
          assetBlocks ? CELL_ASSET_BLOCK_MARKDOWN : CELL_BLOCK_MARKDOWN
        }
        fieldSummary={fieldSummary}
        {...(source !== undefined && {
          source,
          untranslatedVersion: <UntranslatedVersion />,
        })}
      />
    </LineInParagraph>
  );
};

/**
 * Below a cell that contains wording supplied by Network Canvas in its language,
 * which participants see until the protocol has its own wording for the cell.
 */
const SuppliedWordingTag = () => {
  const intl = useAppIntl();
  return (
    <p className={cx('ps-3 pb-2', CELL_END_PADDING)}>
      <span
        lang={intl.locale}
        dir="auto"
        data-supplied-wording=""
        className="text-match-parent rounded-sm bg-current/8 px-1.5 text-xs leading-5 text-current/80"
      >
        {intl.formatMessage(messages.suppliedWording)}
      </span>
    </p>
  );
};

/**
 * What a version of a translation's logic shows while it waits for its
 * translation, in Architect's language.
 */
const UntranslatedVersion = () => {
  const intl = useAppIntl();
  return (
    <span lang={intl.locale} dir="auto" className="text-match-parent">
      {intl.formatMessage(messages.versionNotTranslated)}
    </span>
  );
};

const Fallback = ({
  id,
  value,
  format,
  locale,
  localization,
  dynamic,
  starting,
  source,
  assetBlocks = false,
  singleLine = false,
  blockFrames = false,
}: FallbackProps & {
  id: string;
  /** Whether the cell's editor frames its blocks (see `EditedCellFrame`). */
  blockFrames?: boolean;
}) => {
  const intl = useAppIntl();
  const languageName = useLanguageName();
  const shown = fallbackFor(value, locale, localization);

  if (shown === null) {
    return (
      <p
        id={id}
        lang={intl.locale}
        className={cx(
          CELL_TEXT_CLASSES,
          blockFrames && 'ps-11',
          'pointer-events-none col-start-1 row-start-1 text-current/60 italic',
        )}
      >
        {intl.formatMessage(messages.noTranslation)}
      </p>
    );
  }

  const { unlessBrowserLists } = shown;
  const language = languageName(shown.lang);
  const drawn = starting ?? dynamic?.read?.(shown.text) ?? shown.text;

  // The tag lines up with the text it names the language of, not with the
  // column's language when the two are written in different directions.
  return (
    <div
      id={id}
      dir={shown.dir}
      className={cx(
        format === 'markdown' ? CELL_TEXT_CLASSES : PLAIN_TEXT_CLASSES,
        blockFrames && 'ps-11',
        'pointer-events-none col-start-1 row-start-1 flex flex-col items-start gap-1',
      )}
    >
      <div
        lang={starting === undefined ? shown.lang : locale}
        data-starting-translation={starting === undefined ? undefined : ''}
        className="w-full text-current/60"
      >
        {dynamic !== undefined ? (
          <DynamicSummary
            message={drawn}
            markdown={dynamic.markdown ?? format === 'markdown'}
            singleLine={dynamic.singleLine}
            locale={starting === undefined ? shown.lang : locale}
            site={dynamic.site}
            assetBlocks={assetBlocks}
            fieldSummary={dynamic.fieldSummary}
            source={starting === undefined ? undefined : source}
          />
        ) : format === 'markdown' ? (
          <CellMarkdown assetBlocks={assetBlocks} singleLine={singleLine}>
            {shown.text}
          </CellMarkdown>
        ) : (
          shown.text
        )}
      </div>
      {!shown.own && (
        <>
          {starting === undefined && (
            <span
              lang={intl.locale}
              dir="auto"
              aria-hidden
              className="text-match-parent max-w-full rounded-sm bg-current/8 px-1.5 text-xs leading-5 text-current/80"
            >
              {intl.formatMessage(
                unlessBrowserLists
                  ? messages.shownInUnlessBrowserLists
                  : messages.shownIn,
                { language },
              )}
            </span>
          )}
          <span lang={intl.locale} className="sr-only">
            {intl.formatMessage(
              unlessBrowserLists
                ? messages.notTranslatedUnlessBrowserLists
                : messages.notTranslated,
              { language },
            )}
          </span>
        </>
      )}
    </div>
  );
};

/** Why the cell's text cannot be saved, in Architect's language. */
const ProblemNote = ({ id, children }: { id: string; children: string }) => {
  const intl = useAppIntl();
  return (
    <output
      id={id}
      aria-live="polite"
      lang={intl.locale}
      dir="auto"
      className={cx(
        'text-destructive-ink text-match-parent block ps-3 pb-2 text-sm',
        CELL_END_PADDING,
      )}
    >
      {children}
    </output>
  );
};

const isCaretAt = (element: HTMLTextAreaElement, edge: 'start' | 'end') => {
  const { selectionStart, selectionEnd, value } = element;
  if (selectionStart !== selectionEnd) return false;
  return edge === 'start'
    ? selectionStart === 0
    : selectionEnd === value.length;
};

/**
 * Plain text, edited where it is shown. A change is kept in the table until
 * the table is saved, and checked once focus leaves the cell; Escape leaves
 * the cell and keeps the change, and the cell's Undo button puts back what
 * the protocol has.
 */
const PlainTextCell = ({
  row,
  locale,
  localization,
  labelledBy,
  rowIndex,
  colIndex,
  onMove,
}: TranslationCellProps) => {
  const fallbackId = useId();
  const noteId = useId();
  const formScope = useFormFieldScope();
  // As the text's field declares it, so Enter in a one-line text moves on.
  const { singleLine } = textFieldPropsFor(row);
  const draft = useTranslationDraft({ row, locale });
  const { text, error } = draft;
  const empty = isBlankTranslation(row, text);
  const fallbackShown = empty && error === undefined;

  const textRef = useRef<HTMLTextAreaElement>(null);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      // Leaving the cell checks it (`onBlur`).
      event.currentTarget.blur();
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.altKey) {
      const modifier = event.metaKey || event.ctrlKey;
      if (!singleLine && !modifier) return;
      event.preventDefault();
      // The last row has nowhere to go, so the cell is checked where it is.
      if (!onMove(1)) draft.leave();
      return;
    }
    if (
      (event.key === 'ArrowUp' && isCaretAt(event.currentTarget, 'start')) ||
      (event.key === 'ArrowDown' && isCaretAt(event.currentTarget, 'end'))
    ) {
      if (onMove(event.key === 'ArrowUp' ? -1 : 1)) event.preventDefault();
    }
  };

  // A trailing line break only takes up room once something follows it.
  const sizerText = text.concat(' ');
  const describedBy = [
    fallbackShown ? fallbackId : undefined,
    error === undefined ? undefined : noteId,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <td
      lang={locale}
      dir={localeDirection(locale)}
      // Typed in this column's language: nothing to guess.
      data-typed-language=""
      data-field-path={draft.name}
      data-field-form={formScope}
      className={cx(CELL_CLASSES, error !== undefined && INVALID_CELL_CLASSES)}
    >
      <div className="grid">
        <div
          aria-hidden
          className={cx(
            PLAIN_TEXT_CLASSES,
            'invisible col-start-1 row-start-1',
          )}
        >
          {sizerText}
        </div>
        {fallbackShown && (
          <Fallback
            id={fallbackId}
            value={rowValueWithCell(row, locale, text)}
            format={row.format}
            singleLine={singleLine}
            locale={locale}
            localization={localization}
          />
        )}
        <textarea
          ref={textRef}
          rows={1}
          // The translation is in this column's language, whatever its first
          // letter: an Arabic sentence that opens with a product name is
          // still right to left.
          dir={localeDirection(locale)}
          value={text}
          // A one-line text holds no line break: one typed with Shift+Enter
          // or pasted becomes a space.
          onChange={(event) =>
            draft.change(
              singleLine
                ? lineBreaksAsSpaces(event.target.value)
                : event.target.value,
            )
          }
          onBlur={draft.leave}
          onKeyDown={handleKeyDown}
          aria-labelledby={labelledBy}
          aria-describedby={describedBy || undefined}
          aria-invalid={error !== undefined}
          data-row={rowIndex}
          data-col={colIndex}
          className={cx(
            PLAIN_TEXT_CLASSES,
            'col-start-1 row-start-1 block size-full resize-none overflow-hidden bg-transparent outline-none',
            'scroll-ms-(--translation-table-names) scroll-mt-(--translation-table-sticky-top)',
          )}
        />
      </div>
      {error !== undefined && <ProblemNote id={noteId}>{error}</ProblemNote>}
      {draft.changed && (
        <UndoButton
          onUndo={() => {
            draft.revert();
            textRef.current?.focus();
          }}
        />
      )}
    </td>
  );
};

/**
 * Whether the caret in a contenteditable is at the very start or end of its
 * text, where the up and down arrow keys have no line left to move to.
 */
const isEditableCaretAt = (editable: HTMLElement, edge: 'start' | 'end') => {
  const selection = editable.ownerDocument.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) {
    return false;
  }
  const caret = selection.getRangeAt(0);
  const before = editable.ownerDocument.createRange();
  before.selectNodeContents(editable);
  if (edge === 'start') before.setEnd(caret.startContainer, caret.startOffset);
  else before.setStart(caret.endContainer, caret.endOffset);
  return before.toString() === '';
};

// The stage editor's rich-text field, fitted to a cell: no frame of its own,
// its text where the cell shows text, with headings drawn as the cell draws
// them when it is not being edited. Its toolbar wraps inside the cell's frame,
// and stays in view below the sticky headings while a long text scrolls under
// it, which it can only do while the editor's frame does not clip it. Text
// whose blocks have frames keeps a start gutter wide enough for their drag
// handles (`BlockFrameLayer` draws each 40px before its block), so a handle
// stays inside the cell rather than over the column beside it.
const CELL_EDITOR_CLASSES = cx(
  'min-w-0 overflow-visible rounded-none border-0 bg-transparent text-current',
  '[&>:first-child]:min-h-0 [&>:first-child]:py-2 [&>:first-child]:pe-8',
  '[&:not([data-block-frames-host])>:first-child]:ps-3 [&[data-block-frames-host]>:first-child]:ps-11',
  '[&_.tiptap.ProseMirror]:min-h-0 [&>:first-child>.tiptap]:py-0',
  '[&_.tiptap_:is(h1,h2,h3,h4)]:mt-0 [&_.tiptap_:is(h1,h2,h3,h4)]:mb-2 [&_.tiptap_:is(h1,h2,h3,h4)]:font-[inherit] [&_.tiptap_:is(h1,h2,h3,h4)]:text-base [&_.tiptap_:is(h1,h2,h3,h4)]:font-semibold',
  '[&_[role=toolbar]]:sticky [&_[role=toolbar]]:top-(--translation-table-sticky-top) [&_[role=toolbar]]:z-1 [&_[role=toolbar]]:mx-0.5 [&_[role=toolbar]]:mt-0.5 [&_[role=toolbar]]:w-auto [&_[role=toolbar]]:min-w-0 [&_[role=toolbar]]:px-1 [&_[role=toolbar]]:py-1',
);

const EDITABLE_SELECTOR = '[contenteditable="true"]';

const focusEditorIn = (cell: HTMLElement | null) =>
  cell
    ?.querySelector<HTMLElement>(EDITABLE_SELECTOR)
    ?.focus({ preventScroll: true });

/**
 * Whether the editor's selection is a whole block or value, rather than a
 * caret or a range of text: ProseMirror marks what it selects so.
 */
const hasSelectedNode = (editable: HTMLElement) =>
  editable.querySelector('.ProseMirror-selectednode') !== null;

/**
 * A cell shown as participants see it until it has focus, then edited in
 * place: whether it is being edited, what to do as focus comes and goes, and
 * how its Undo button puts back what the protocol has. Leaving the cell
 * checks its text and keeps it. Escape leaves the cell once the editor has
 * nothing of its own to close or select with it, and Enter, where it moves
 * on, moves to the cell below.
 */
const useEditedCell = ({
  draft,
  singleLine,
  onMove,
  isAtEdge,
}: {
  draft: ReturnType<typeof useTranslationDraft>;
  singleLine: boolean;
  onMove: (delta: number) => boolean;
  isAtEdge: (editable: HTMLElement, edge: 'start' | 'end') => boolean;
}) => {
  const cellRef = useRef<HTMLTableCellElement>(null);
  const leaveTimer = useRef<number | null>(null);
  const [editing, setEditing] = useState(false);
  // The editor takes no new value while it has focus, so putting back what
  // the protocol has replaces it with a fresh one.
  const [revision, setRevision] = useState(0);

  // The cell holds focus while the editor replaces what had it, so focus is
  // never left nowhere in between.
  const holdFocus = () => cellRef.current?.focus({ preventScroll: true });

  useEffect(
    () => () => {
      if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    },
    [],
  );

  const cancelLeaving = () => {
    if (leaveTimer.current === null) return;
    window.clearTimeout(leaveTimer.current);
    leaveTimer.current = null;
  };

  const onFocus = (event: FocusEvent<HTMLTableCellElement>) => {
    cancelLeaving();
    // The Undo button is reached without opening the cell, and leaves an
    // open cell open.
    if (isUndoButton(event.target)) return;
    if (!editing) {
      holdFocus();
      setEditing(true);
    } else if (event.target === cellRef.current) {
      focusEditorIn(cellRef.current);
    }
  };

  // Focus that moves into the editor's link form has left the cell's
  // elements but not the cell: the form is in a portal, and its focus event
  // reaches the cell through React before this check runs.
  const onBlur = (event: FocusEvent<HTMLTableCellElement>) => {
    if (!editing) return;
    const next = event.relatedTarget;
    if (next instanceof Node && cellRef.current?.contains(next)) return;
    // Focus can leave twice before it comes back, as when it passes through
    // a popup's trigger on its way into the popup: only the last leaving
    // counts, so a focus that comes back cancels it.
    if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => {
      leaveTimer.current = null;
      // The window itself lost focus, as when switching to another app; focus
      // comes back here with it.
      if (!document.hasFocus()) return;
      if (cellRef.current?.contains(document.activeElement)) return;
      setEditing(false);
      draft.leave();
    }, 0);
  };

  /**
   * Leaves the cell, as a press elsewhere on the page would: focus goes
   * nowhere in particular, the cell is checked, and its change is kept.
   */
  const leaveCell = () => {
    const active = cellRef.current?.ownerDocument.activeElement;
    if (active instanceof HTMLElement && cellRef.current?.contains(active)) {
      active.blur();
    }
    // Left here, rather than once focus has settled as `onBlur` waits for.
    cancelLeaving();
    setEditing(false);
    draft.leave();
  };

  /**
   * Puts back what the protocol has, and returns to the cell's text, in a
   * fresh editor where the cell was being edited.
   */
  const undo = () => {
    draft.revert();
    setRevision((current) => current + 1);
    holdFocus();
  };

  // Whether a key is from the cell's own elements: a popup that the editor
  // opened, such as the rules of a logic block or a pill's wording, is
  // elsewhere on the page, but its keys reach the cell through React.
  const fromCell = (target: EventTarget) =>
    target instanceof Node && cellRef.current?.contains(target) === true;

  // Caught before the editor sees them, and only from its text: the toolbar
  // and the link form keep their own keys, and so does a popup that the
  // editor opened.
  const onKeyDownCapture = (event: KeyboardEvent<HTMLTableCellElement>) => {
    const editable = event.target;
    if (
      !(editable instanceof HTMLElement) ||
      !editable.matches(EDITABLE_SELECTOR) ||
      !fromCell(editable)
    ) {
      return;
    }
    if (event.key === 'Escape') {
      // With a block or a value selected, the editor has nothing left to do
      // with Escape: it leaves the cell.
      if (event.nativeEvent.isComposing || !hasSelectedNode(editable)) return;
      event.preventDefault();
      event.stopPropagation();
      leaveCell();
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.altKey) {
      const modifier = event.metaKey || event.ctrlKey;
      if (!singleLine && !modifier) return;
      event.preventDefault();
      event.stopPropagation();
      // The last row has nowhere to go, so the cell is checked where it is.
      if (!onMove(1)) draft.leave();
      return;
    }
    if (
      (event.key === 'ArrowUp' && isAtEdge(editable, 'start')) ||
      (event.key === 'ArrowDown' && isAtEdge(editable, 'end'))
    ) {
      if (onMove(event.key === 'ArrowUp' ? -1 : 1)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
  };

  // Escape, once whatever in the cell had a use for it has had it: the
  // editor closes its own list with it, and selects the block that the caret
  // is in, where blocks have frames. Escape that is left leaves the cell,
  // and keeps its change.
  const onKeyDown = (event: KeyboardEvent<HTMLTableCellElement>) => {
    if (
      event.key !== 'Escape' ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      !fromCell(event.target)
    ) {
      return;
    }
    const { target } = event;
    if (
      target instanceof HTMLElement &&
      target.matches(EDITABLE_SELECTOR) &&
      hasSelectedNode(target)
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    leaveCell();
  };

  return {
    editing,
    revision,
    undo,
    cellProps: {
      ref: cellRef,
      tabIndex: -1,
      onFocus,
      onBlur,
      onKeyDownCapture: editing ? onKeyDownCapture : undefined,
      onKeyDown: editing ? onKeyDown : undefined,
    },
  };
};

/** Focus, by any means, turns the cell into its editor. */
const CellOpener = ({
  labelledBy,
  describedBy,
  invalid,
  rowIndex,
  colIndex,
}: {
  labelledBy: string;
  describedBy: string;
  invalid: boolean;
  rowIndex: number;
  colIndex: number;
}) => (
  <button
    type="button"
    aria-labelledby={labelledBy}
    aria-describedby={describedBy}
    // oxlint-disable-next-line jsx-a11y/role-supports-aria-props -- the closed cell's opener stands in for the editor it opens; screen readers still say "invalid entry" for it, which the description alone does not.
    aria-invalid={invalid}
    data-row={rowIndex}
    data-col={colIndex}
    className="absolute inset-0 cursor-text scroll-ms-(--translation-table-names) scroll-mt-(--translation-table-sticky-top) outline-none"
  />
);

/** What a cell's editor is given by the frame it is drawn in. */
type CellEditorProps = Readonly<{
  id: string;
  describedBy: string;
  invalid: boolean;
}>;

/**
 * The frame of a cell that is shown as participants see it until it has
 * focus, then edited in place (see `useEditedCell`): what participants see
 * while it is empty, its text, its editor, why it cannot be saved, and
 * whether it is unsaved.
 */
const EditedCellFrame = ({
  row,
  locale,
  localization,
  labelledBy,
  rowIndex,
  colIndex,
  onMove,
  draft,
  singleLine,
  fallback,
  summary,
  summaryClassName,
  renderEditor,
  note,
  formText = false,
  blockFrames = false,
  providesLocalization = false,
  untranslated = false,
}: TranslationCellProps & {
  draft: ReturnType<typeof useTranslationDraft>;
  /** Whether the text is one line, so that Enter always moves on. */
  singleLine: boolean;
  /** What participants see while the cell is empty (see `Fallback`). */
  fallback: FallbackProps;
  /** The cell's text as participants see it. */
  summary: ReactNode;
  summaryClassName: string;
  renderEditor: (props: CellEditorProps) => ReactNode;
  /** Shown below the text, edited or not. */
  note?: ReactNode;
  /** Whether the cell holds the text of a form. */
  formText?: boolean;
  /**
   * Whether the cell's editor frames its blocks, with their handles in a
   * gutter at its start (`CELL_EDITOR_CLASSES`): a text of several lines
   * that can contain fields, logic blocks or files. The text keeps that
   * inset when it is not edited too, so it stays in place as the cell is
   * edited.
   */
  blockFrames?: boolean;
  /**
   * Whether the cell's text and editor read the protocol's languages, as
   * text that shows values does.
   */
  providesLocalization?: boolean;
  /**
   * Whether the translation still has versions of its logic to translate
   * (`hasUntranslatedVersions`), which the cell's description says.
   */
  untranslated?: boolean;
}) => {
  const contentId = useId();
  const editorId = useId();
  const noteId = useId();
  const untranslatedId = useId();
  const formScope = useFormFieldScope();
  const { text, error } = draft;
  const { editing, revision, undo, cellProps } = useEditedCell({
    draft,
    singleLine,
    onMove,
    isAtEdge: isEditableCaretAt,
  });
  const empty = isBlankTranslation(row, text);
  const fallbackShown = empty && error === undefined;
  const untranslatedShown = untranslated && !empty;
  const describedBy = [
    fallbackShown || !editing ? contentId : undefined,
    untranslatedShown ? untranslatedId : undefined,
    error === undefined ? undefined : noteId,
  ]
    .filter(Boolean)
    .join(' ');

  const content = editing ? (
    <>
      {fallbackShown && (
        <div className="sr-only">
          <Fallback id={contentId} {...fallback} blockFrames={blockFrames} />
        </div>
      )}
      {/* The editor takes no new value while it has focus, so putting back
          what the protocol has gives it a fresh one. */}
      <Fragment key={revision}>
        <CellWordingSlot locale={locale} localization={localization}>
          {renderEditor({
            id: editorId,
            describedBy,
            invalid: error !== undefined,
          })}
        </CellWordingSlot>
      </Fragment>
    </>
  ) : (
    <>
      <div className="grid">
        {empty ? (
          <Fallback id={contentId} {...fallback} blockFrames={blockFrames} />
        ) : (
          <div
            id={contentId}
            className={cx(
              summaryClassName,
              blockFrames && 'ps-11',
              'col-start-1 row-start-1',
            )}
          >
            {summary}
          </div>
        )}
      </div>
      <CellOpener
        labelledBy={labelledBy}
        describedBy={describedBy}
        invalid={error !== undefined}
        rowIndex={rowIndex}
        colIndex={colIndex}
      />
    </>
  );

  return (
    <td
      {...cellProps}
      lang={locale}
      dir={localeDirection(locale)}
      // Typed in this column's language: nothing to guess.
      data-typed-language=""
      data-field-path={draft.name}
      data-field-form={formScope}
      data-form-text={formText ? '' : undefined}
      className={cx(CELL_CLASSES, error !== undefined && INVALID_CELL_CLASSES)}
    >
      {providesLocalization ? (
        <ProtocolLocalizationProvider
          localization={localization}
          initialLocale={locale}
        >
          {content}
        </ProtocolLocalizationProvider>
      ) : (
        content
      )}
      {note}
      {untranslatedShown && (
        <span id={untranslatedId} lang="en" className="sr-only">
          {UNTRANSLATED_VERSIONS}
        </span>
      )}
      {error !== undefined && <ProblemNote id={noteId}>{error}</ProblemNote>}
      {draft.changed && <UndoButton onUndo={undo} />}
    </td>
  );
};

/**
 * The message that a cell shows and edits for its translation as the table
 * holds it (`cellMessage`): where it has none, the source's logic that it
 * starts from (`starting`); where it lacks versions of the source's logic,
 * the translation with them put in, empty. And whether it still has
 * versions to translate (`untranslated`).
 */
const useCellLogic = (
  row: TranslationRow,
  locale: LocaleTag,
  localization: ProtocolLocalization,
  text: string,
) => {
  const missing = useAppSelector((state) =>
    missingVersionsOf(getMissingVersions(state), row.path, locale),
  );
  const { defaultLocale } = localization;
  return useMemo(() => {
    const starting = cellMessage(row, locale, defaultLocale, '', missing);
    return {
      source: sourceOf(row, locale, defaultLocale),
      message: cellMessage(row, locale, defaultLocale, text, missing),
      starting:
        starting !== '' && isBlankTranslation(row, text) ? starting : undefined,
      untranslated: hasUntranslatedVersions(
        row,
        locale,
        defaultLocale,
        text,
        missing,
      ),
    };
  }, [row, locale, defaultLocale, text, missing]);
};

/**
 * Rich text, shown as participants see it until the cell has focus, then
 * edited in the cell with the same editor the stage editor uses.
 */
const RichTextCell = (props: TranslationCellProps) => {
  const { row, locale, localization, labelledBy } = props;
  // The editor the text's field declares, as the stage editor offers it: a
  // one-line text gets bold and italics, a text of several lines the whole
  // toolbar, whatever its translations hold now.
  const { singleLine, assetBlocks, topHeadingLevel } = textFieldPropsFor(row);
  const draft = useTranslationDraft({ row, locale });
  const value = rowValueWithCell(row, locale, draft.text);
  return (
    <EditedCellFrame
      {...props}
      draft={draft}
      singleLine={singleLine}
      blockFrames={!singleLine && assetBlocks}
      fallback={{
        value,
        format: row.format,
        assetBlocks,
        singleLine,
        locale,
        localization,
      }}
      summaryClassName={CELL_TEXT_CLASSES}
      summary={
        <CellMarkdown assetBlocks={assetBlocks} singleLine={singleLine}>
          {draft.text}
        </CellMarkdown>
      }
      renderEditor={({ id, describedBy, invalid }) => (
        <RichTextField
          id={id}
          name={id}
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          value={draft.text}
          onChange={(markdown) => draft.change(markdown ?? '')}
          singleLine={singleLine}
          {...(topHeadingLevel !== undefined && { topHeadingLevel })}
          assetBlocks={assetBlocks ? CELL_ASSET_BLOCKS : undefined}
          // In this column's language, as the plain-text cell's box is.
          dir={localeDirection(locale)}
          className={CELL_EDITOR_CLASSES}
          autoFocus
        />
      )}
    />
  );
};

/**
 * The codebook entity type whose own text (a node type's Label, or the text
 * of one of its dynamic attributes) is at `path`, or undefined for any other
 * text.
 */
const codebookEntityAt = (
  path: TranslationRow['path'],
):
  | Readonly<{ entity: 'node' | 'edge'; type: string }>
  | Readonly<{ entity: 'ego'; type?: undefined }>
  | undefined => {
  const owner = ownerOfTextPath(path);
  if (owner === undefined || owner[0] !== 'codebook') return undefined;
  const [, entity, type, ...rest] = owner;
  if (rest.length > 0) return undefined;
  if (entity === 'ego') return { entity };
  return typeof type === 'string' ? { entity, type } : undefined;
};

/**
 * `codebook`, with the conditions and uses of functions of the entity type
 * `of` as the table holds them (`definitions`), or as it is when the table
 * holds none.
 */
const codebookWithDefinitions = (
  codebook: unknown,
  of: NonNullable<ReturnType<typeof codebookEntityAt>>,
  definitions: TextDefinitions | undefined,
): unknown => {
  if (definitions === undefined || !isRecord(codebook)) return codebook;
  if (of.entity === 'ego') {
    const ego = isRecord(codebook.ego) ? codebook.ego : {};
    return { ...codebook, ego: { ...ego, ...definitions } };
  }
  const held = codebook[of.entity];
  const types = isRecord(held) ? held : {};
  const typeDefinition = types[of.type];
  const definition = isRecord(typeDefinition) ? typeDefinition : {};
  return {
    ...codebook,
    [of.entity]: { ...types, [of.type]: { ...definition, ...definitions } },
  };
};

/**
 * What a stage's conditions are asked of, as the stage's check asks them:
 * the node types it shows (a Network Composer's node entries' included), or
 * the edge type it is about.
 */
type ConditionSubject = NonNullable<
  DynamicMessageSite['conditions']
>['subject'];

const conditionSubjectOf = (stage: Stage): ConditionSubject => {
  const types = getStageNodeTypes(stage);
  const [only] = types;
  if (types.length === 1 && only !== undefined) {
    return { entity: 'node', type: only };
  }
  if (types.length > 1) return { entity: 'node', types };
  return 'subject' in stage && stage.subject.entity === 'edge'
    ? stage.subject
    : undefined;
};

/**
 * What text at `path` can show: the roles on screen where it sits and their
 * attributes, and the conditions and uses of functions that its stage
 * declares, as the table holds them. The text of a codebook entity type's
 * definitions shows what is known of its own entity instead, and the
 * conditions and functions that the type declares. A cell writes the
 * conditions as the stage editor does: its logic blocks can test new rules
 * (see `useDefinitionsInTable`). `locale` is the language of the cell whose
 * editor writes them, which keeps the change, so that the Undo button there
 * puts it back; without it they are only read.
 *
 * Built-in wording can also show its contextual attributes (`contextual`),
 * some of which it must show. Interface text belongs to no stage: it shows
 * only those and the interview attributes, and has no owner.
 */
const useDynamicSite = (
  path: TranslationRow['path'],
  site: DynamicValueSite,
  locale?: LocaleTag,
  contextual?: ContextualBinding,
): Readonly<{ site: DynamicMessageSite; owner: EditorOwner | null }> => {
  const protocol = useAppSelector(getProtocol);
  const stablePath = useStablePath(path);
  const definitions = useDefinitionsInTable(
    ownerOfTextPath(path),
    locale === undefined ? undefined : { path, locale },
  );
  const conditions = definitions?.conditions;
  const functions = definitions?.functions;
  const interfaceText = site === 'interfaceText';
  const owner = useMemo(
    () =>
      interfaceText ? null : cellEditorOwner(stablePath, conditions, functions),
    [interfaceText, stablePath, conditions, functions],
  );
  const messageSite = useMemo((): DynamicMessageSite => {
    if (interfaceText) {
      return { context: interfaceTextValueContext(contextual) };
    }
    const [root, stageIndex, ...sitePath] = stablePath;
    const stage =
      root === 'stages' && typeof stageIndex === 'number'
        ? protocol?.stages[stageIndex]
        : undefined;
    const codebook = protocol?.codebook;
    const conditionValues = conditions?.values ?? {};
    const setConditions =
      conditions?.set === undefined ? {} : { set: conditions.set };
    const held =
      conditions === undefined || functions === undefined
        ? undefined
        : { conditions: conditions.values, functions: functions.values };
    // A node type's Label and the text of an entity type's dynamic
    // attributes read only their own entity, whatever stage shows them.
    const definitionOf =
      site === 'codebookDefinition' ? codebookEntityAt(stablePath) : undefined;
    if (definitionOf !== undefined) {
      return {
        context: codebookDefinitionValueContext({
          codebook: codebookWithDefinitions(codebook, definitionOf, held),
          entity: definitionOf.entity,
          type: definitionOf.type,
        }),
        conditions: {
          values: conditionValues,
          ...setConditions,
          codebook,
          subject:
            definitionOf.entity === 'ego'
              ? undefined
              : { entity: definitionOf.entity, type: definitionOf.type },
          // Only the participant's own text reads the participant.
          allowEgoRules: definitionOf.entity === 'ego',
        },
      };
    }
    const drafted =
      isRecord(stage) && held !== undefined ? { ...stage, ...held } : stage;
    const context = dynamicValueContextFor({
      codebook,
      stage: drafted,
      sitePath,
      site,
    });
    return {
      context: contextual === undefined ? context : { ...context, contextual },
      conditions: {
        values: conditionValues,
        ...setConditions,
        codebook,
        subject: stage === undefined ? undefined : conditionSubjectOf(stage),
        allowEgoRules: true,
      },
    };
  }, [
    interfaceText,
    contextual,
    protocol,
    stablePath,
    site,
    conditions,
    functions,
  ]);
  return { site: messageSite, owner };
};

/**
 * The owner of the text of a cell, for its editor (`EditorOwnerContext`): the
 * stage, or the codebook entity type whose definition the text is, with the
 * conditions and uses of functions as the table holds them, and how the
 * cell writes them (see `useDefinitionsInTable`). Where they are only read
 * (the editor in a pill's popover), it has no `writeDefinitions`, so that
 * only the wording of its logic can be changed. Null where there is no
 * owner.
 */
const cellEditorOwner = (
  path: TranslationRow['path'],
  conditions: DefinitionsInTable | undefined,
  functions: DefinitionsInTable | undefined,
): EditorOwner | null => {
  if (conditions === undefined || functions === undefined) return null;
  const setConditions = conditions.set;
  const setFunctions = functions.set;
  const definitions: TextDefinitions = {
    conditions: conditions.values,
    functions: functions.values,
  };
  const entity = codebookEntityAt(path);
  const ownerPath = ownerOfTextPath(path);
  if (entity === undefined && ownerPath?.[0] !== 'stages') return null;
  // The definition's key follows its owner in the path: `label`, or
  // `dynamicAttributes` and the dynamic attribute's id.
  const key = path[entity?.entity === 'ego' ? 2 : 3];
  const id = path[entity?.entity === 'ego' ? 3 : 4];
  const definition =
    key === LABEL_DEFINITION_KEY
      ? LABEL_DEFINITION_KEY
      : key === 'dynamicAttributes' && typeof id === 'string'
        ? id
        : undefined;
  return {
    owner:
      entity === undefined
        ? { kind: 'stage' }
        : {
            kind: 'codebook',
            entity: entity.entity,
            ...(entity.type !== undefined && { type: entity.type }),
            ...(definition !== undefined && { definition }),
          },
    definitions,
    ...(setConditions !== undefined &&
      setFunctions !== undefined && {
        writeDefinitions: (
          update: (current: TextDefinitions) => TextDefinitions,
        ) => {
          const next = update(definitions);
          if (next.conditions !== definitions.conditions) {
            setConditions(next.conditions);
          }
          if (next.functions !== definitions.functions) {
            setFunctions(next.functions);
          }
        },
      }),
  };
};

/**
 * A field where the text of a form places it, in a cell of the translation
 * table: its question and hint, drawn as the cell's editor draws them
 * (`FieldTextInTable`), so the cell keeps its layout when it is edited.
 */
const CellFieldSummary = ({
  field,
  path,
  locale,
  localization,
}: Readonly<{
  field: FormFieldDraft;
  path: TranslationRow['path'];
  locale: LocaleTag;
  localization: ProtocolLocalization;
}>) => {
  const { site } = useDynamicSite(path, 'formField');
  return (
    <div className="my-2">
      <FieldTextInTable
        question={field.prompt}
        hint={field.hint}
        locale={locale}
        localization={localization}
        site={site}
      />
    </div>
  );
};

/** Below the text of a form: where its fields' questions are translated. */
const FormTextNote = () => {
  const intl = useAppIntl();
  return (
    <p
      lang={intl.locale}
      dir="auto"
      className={cx(
        'text-match-parent ps-3 pb-2 text-sm text-current/70',
        CELL_END_PADDING,
      )}
    >
      {intl.formatMessage(messages.formFieldTextsInRows)}
    </p>
  );
};

/**
 * The fields of the form at `formPath`, with their questions and hints, as
 * the table holds the protocol (`protocolInTable`).
 */
const useFieldsInTable = (
  formPath: TranslationRow['path'],
): readonly FormFieldDraft[] => {
  const fields = useInTableAt([...formPath, 'fields']);
  return useMemo(() => formFieldDraftsOf(fields), [fields]);
};

/**
 * The text of a form: shown with its fields, each with its question, until
 * the cell has focus, then edited in the cell with the stage editor's form
 * editor. The text is translated here, with its logic blocks and dynamic
 * attributes, which can be created and changed here as in the stage editor;
 * each field's question and hint are shown and translated in rows of their
 * own, and only the form's own fields can be put in. New fields and
 * attributes are made in the stage editor.
 */
const FormContentCell = ({
  formPath,
  ...props
}: TranslationCellProps & { formPath: TranslationRow['path'] }) => {
  const { row, locale, localization, labelledBy } = props;
  const protocol = useAppSelector(getProtocol);
  const { site, owner } = useDynamicSite(row.path, 'formField', locale);
  // The levels of heading that the form's declaration allows, as the stage
  // editor offers them.
  const { topHeadingLevel } = textFieldPropsFor(row);
  const fields = useFieldsInTable(formPath);
  const variables = useMemo(
    () => formVariables(protocol, fields),
    [fields, protocol],
  );
  const draft = useTranslationDraft({ row, locale });
  const { message, starting, source, untranslated } = useCellLogic(
    row,
    locale,
    localization,
    draft.text,
  );
  const value = rowValueWithCell(row, locale, draft.text);
  const fieldSummary = (fieldId: string) => {
    const index = fields.findIndex(({ id }) => id === fieldId);
    const field = fields[index];
    return field === undefined ? null : (
      <CellFieldSummary
        field={field}
        path={[...formPath, 'fields', index, 'prompt']}
        locale={locale}
        localization={localization}
      />
    );
  };

  return (
    <EditedCellFrame
      {...props}
      draft={draft}
      singleLine={false}
      formText
      blockFrames
      providesLocalization
      untranslated={untranslated}
      note={<FormTextNote />}
      fallback={{
        value,
        format: row.format,
        assetBlocks: true,
        locale,
        localization,
        dynamic: { site, singleLine: false, fieldSummary },
        starting,
        source,
      }}
      summaryClassName={CELL_TEXT_CLASSES}
      summary={
        <DynamicMessageSummary
          message={message}
          markdown
          multiline
          locale={locale}
          site={site}
          blockMarkdown={CELL_ASSET_BLOCK_MARKDOWN}
          fieldSummary={fieldSummary}
          {...(source !== undefined && {
            source,
            untranslatedVersion: <UntranslatedVersion />,
          })}
        />
      }
      renderEditor={({ id, describedBy, invalid }) => (
        <EditorOwnerContext value={owner}>
          <FormDocumentEditor
            id={id}
            name={id}
            ariaLabelledBy={labelledBy}
            ariaDescribedBy={describedBy}
            ariaInvalid={invalid}
            ariaRequired={false}
            autoFocus
            editable
            className={CELL_EDITOR_CLASSES}
            message={message}
            onMessageChange={(next) => draft.change(next ?? '')}
            content={value}
            fields={fields}
            locale={locale}
            localization={localization}
            interfaceText={undefined}
            site={site}
            showsProblems={false}
            assetBlocks={CELL_ASSET_BLOCKS}
            {...(topHeadingLevel !== undefined && { topHeadingLevel })}
            variables={variables}
            editing={{ kind: 'translation' }}
          />
        </EditorOwnerContext>
      )}
    />
  );
};

/**
 * How a cell reads a text that it shows and edits as text with values, and
 * writes it back: the default Label's wording names its values by arguments
 * of its own, which a cell reads as the definitions they are bound to.
 */
type CellWording = Readonly<{
  read: (message: string) => string;
  write: (message: string) => string;
}>;

const AS_WRITTEN: CellWording = {
  read: (message) => message,
  write: (message) => message,
};

/**
 * Text that can show values the interview fills in: shown with its values
 * as pills until the cell has focus, then edited in the cell with the stage
 * editor's own editor, offering the values text there can show.
 */
const DynamicTextCell = ({
  site,
  owner,
  wording = AS_WRITTEN,
  shape,
  marksSupplied = false,
  ...props
}: TranslationCellProps &
  Readonly<{
    site: DynamicMessageSite;
    owner: EditorOwner | null;
    wording?: CellWording;
    /** How the text's field declares it (see `RichTextCell`). */
    shape: Readonly<{
      markdown: boolean;
      singleLine: boolean;
      assetBlocks: boolean;
    }>;
    /** Whether an empty cell says that Network Canvas words it. */
    marksSupplied?: boolean;
  }>) => {
  const { row, locale, localization, labelledBy } = props;
  const { markdown, singleLine, assetBlocks } = shape;
  const draft = useTranslationDraft({ row, locale });
  const cellLogic = useCellLogic(row, locale, localization, draft.text);
  const { untranslated } = cellLogic;
  const message = wording.read(cellLogic.message);
  const starting =
    cellLogic.starting === undefined
      ? undefined
      : wording.read(cellLogic.starting);
  const source =
    cellLogic.source === undefined ? undefined : wording.read(cellLogic.source);
  const value = rowValueWithCell(row, locale, draft.text);
  // The cell holds Network Canvas's own wording, not the protocol's.
  const supplied =
    marksSupplied &&
    draft.text !== '' &&
    draft.text === suppliedCellText(row, locale);
  return (
    <EditedCellFrame
      {...props}
      draft={draft}
      singleLine={singleLine}
      // Text of several lines offers logic blocks (`DynamicMessageEditor`).
      blockFrames={!singleLine && (markdown || assetBlocks)}
      providesLocalization
      untranslated={untranslated}
      note={supplied ? <SuppliedWordingTag /> : undefined}
      fallback={{
        value,
        format: row.format,
        assetBlocks,
        locale,
        localization,
        dynamic: { site, singleLine, markdown, read: wording.read },
        starting,
        source,
      }}
      summaryClassName={markdown ? CELL_TEXT_CLASSES : PLAIN_TEXT_CLASSES}
      summary={
        <DynamicSummary
          message={message}
          markdown={markdown}
          singleLine={singleLine}
          locale={locale}
          site={site}
          assetBlocks={assetBlocks}
          source={source}
        />
      }
      renderEditor={({ id, describedBy, invalid }) => (
        <EditorOwnerContext value={owner}>
          <DynamicMessageEditor
            id={id}
            name={id}
            ariaLabelledBy={labelledBy}
            ariaDescribedBy={describedBy}
            ariaInvalid={invalid}
            autoFocus
            readOnly={false}
            markdown={markdown}
            singleLine={singleLine}
            assetBlocks={assetBlocks ? CELL_ASSET_BLOCKS : undefined}
            message={message}
            onMessageChange={(next) => draft.change(wording.write(next ?? ''))}
            locale={locale}
            site={site}
            showsProblems={false}
            className={CELL_EDITOR_CLASSES}
          />
        </EditorOwnerContext>
      )}
    />
  );
};

/** Text that can show values the interview fills in (see `DynamicTextCell`). */
const DynamicCell = ({
  dynamicValues,
  ...props
}: TranslationCellProps & { dynamicValues: DynamicValueSite }) => {
  const { site, owner } = useDynamicSite(
    props.row.path,
    dynamicValues,
    props.locale,
    props.row.contextualValues,
  );
  return (
    <DynamicTextCell
      {...props}
      site={site}
      owner={owner}
      shape={textFieldPropsFor(props.row)}
    />
  );
};

/**
 * The default Label's wording names its values by arguments of its own
 * (`hasName`, `name`, …), bound to fixed definitions (`DEFAULT_NODE_LABEL`).
 * A cell reads them as those definitions, as any Label names its own, and
 * writes them back as the arguments.
 */
const DEFAULT_LABEL_ARGUMENTS = new Map<string, string>(
  Object.entries(DEFAULT_NODE_LABEL.argumentNames).map(([argument, name]) => [
    name,
    argument,
  ]),
);

const DEFAULT_LABEL_WORDING: CellWording = {
  read: defaultNodeLabelText,
  write: (message) =>
    rewriteDynamicValueReferences(message, {
      name: (name) => DEFAULT_LABEL_ARGUMENTS.get(name),
    }),
};

/**
 * What the default Label's wording can show: what a node type that uses it
 * knows of its own nodes, which is only the fixed definitions that the
 * default reads. They are only read here (`DEFAULT_LABEL_OWNER`): the
 * default Label's logic is Network Canvas's, and a cell translates the
 * wording of its cases.
 */
const DEFAULT_LABEL_TYPE = 'defaultNodeLabel';
const DEFAULT_LABEL_CODEBOOK = {
  node: {
    [DEFAULT_LABEL_TYPE]: {
      variables: {},
      conditions: DEFAULT_NODE_LABEL.conditions,
      functions: DEFAULT_NODE_LABEL.functions,
    },
  },
};
const DEFAULT_LABEL_SITE: DynamicMessageSite = {
  context: codebookDefinitionValueContext({
    codebook: DEFAULT_LABEL_CODEBOOK,
    entity: 'node',
    type: DEFAULT_LABEL_TYPE,
  }),
  conditions: {
    values: DEFAULT_NODE_LABEL.conditions,
    // Its rules read functions only, which the context above declares.
    codebook: undefined,
    subject: { entity: 'node', type: DEFAULT_LABEL_TYPE },
    allowEgoRules: false,
  },
};

/**
 * The owner of the default Label's wording: its fixed definitions, only read,
 * so that its editor changes the wording of each case and never its rules or
 * cases, which the wording's arguments could not name.
 */
const DEFAULT_LABEL_OWNER: EditorOwner = {
  owner: {
    kind: 'codebook',
    entity: 'node',
    type: DEFAULT_LABEL_TYPE,
    definition: LABEL_DEFINITION_KEY,
  },
  definitions: {
    conditions: DEFAULT_NODE_LABEL.conditions,
    functions: DEFAULT_NODE_LABEL.functions,
  },
};

/**
 * The wording of the default Label, which Network Canvas supplies: drawn and
 * edited as any text with inline logic is, as a node type's own Label is
 * (one "If … else" with a version for each case).
 */
const DefaultLabelCell = (props: TranslationCellProps) => (
  <DynamicTextCell
    {...props}
    site={DEFAULT_LABEL_SITE}
    owner={DEFAULT_LABEL_OWNER}
    wording={DEFAULT_LABEL_WORDING}
    shape={{ markdown: true, singleLine: true, assetBlocks: false }}
    marksSupplied
  />
);

/** The row of a translation, and the language of one of its cells. */
type CellAt = Readonly<{ path: TranslationRow['path']; locale: LocaleTag }>;

/**
 * The editor of the wording of the row `target` in its cell's language, in
 * the popover that a pill opens in another cell (`CellWordingSlot`): the
 * same editor as the row's own cell, whose changes are the row's own
 * (`useWordingWrite`), unsaved there until the table is saved. Its logic is
 * read from the target's own definitions (`owner`, which only reads them),
 * not from the opening cell's, and only the wording of its cases can be
 * changed here.
 */
const WordingEditor = ({
  target,
  localization,
  wording,
  site,
  owner,
  labelledBy,
}: Readonly<{
  target: CellAt;
  localization: ProtocolLocalization;
  wording: CellWording;
  site: DynamicMessageSite;
  owner: EditorOwner | null;
  labelledBy: string;
}>) => {
  const id = useId();
  const row = useAppSelector((state) => findRow(state, target.path));
  const write = useWordingWrite();
  if (row === undefined) return null;
  return (
    <WordingEditorFor
      id={id}
      row={row}
      locale={target.locale}
      localization={localization}
      wording={wording}
      site={site}
      owner={owner}
      labelledBy={labelledBy}
      onChange={(text) => write(target, text)}
    />
  );
};

const WordingEditorFor = ({
  id,
  row,
  locale,
  localization,
  wording,
  site,
  owner,
  labelledBy,
  onChange,
}: Readonly<{
  id: string;
  row: TranslationRow;
  locale: LocaleTag;
  localization: ProtocolLocalization;
  wording: CellWording;
  site: DynamicMessageSite;
  owner: EditorOwner | null;
  labelledBy: string;
  onChange: (text: string) => void;
}>) => {
  const draft = useTranslationDraft({ row, locale });
  const { message } = useCellLogic(row, locale, localization, draft.text);
  // The target's own owner, in place of the opening cell's.
  return (
    <EditorOwnerContext value={owner}>
      <div lang={locale}>
        <DynamicMessageEditor
          id={id}
          name={id}
          ariaLabelledBy={labelledBy}
          ariaDescribedBy=""
          readOnly={false}
          markdown
          singleLine
          message={wording.read(message)}
          onMessageChange={(next) => onChange(wording.write(next ?? ''))}
          locale={locale}
          site={site}
          showsProblems={false}
        />
      </div>
    </EditorOwnerContext>
  );
};

/**
 * The editor of a dynamic attribute's wording, with what it can show and its
 * own definitions, only read.
 */
const DynamicAttributeWordingEditor = (
  props: Omit<
    Parameters<typeof WordingEditor>[0],
    'site' | 'owner' | 'wording'
  >,
) => {
  const { site, owner } = useDynamicSite(
    props.target.path,
    'codebookDefinition',
  );
  return (
    <WordingEditor {...props} site={site} owner={owner} wording={AS_WRITTEN} />
  );
};

const DEFAULT_LABEL_PATH: TranslationRow['path'] = [
  'interfaceText',
  DEFAULT_NODE_LABEL_INTERFACE_TEXT.group,
  DEFAULT_NODE_LABEL_INTERFACE_TEXT.key,
];

/** The definition of the node type `type`, if the codebook has it. */
const nodeTypeIn = (codebook: unknown, type: string) => {
  const types = isRecord(codebook) ? codebook.node : undefined;
  const definition = isRecord(types) ? types[type] : undefined;
  return isRecord(definition) ? definition : undefined;
};

/** The name of a codebook entity type, or empty for the participant. */
const typeNameOf = (definition: unknown) =>
  isRecord(definition) && typeof definition.name === 'string'
    ? definition.name
    : '';

/**
 * What the Label and dynamic attribute pills in the editor of a cell in
 * `locale` open (see `CellWordingSlot`).
 */
const cellWordingSource =
  ({
    codebook,
    locale,
    localization,
  }: Readonly<{
    codebook: unknown;
    locale: LocaleTag;
    localization: ProtocolLocalization;
  }>): WordingSource =>
  (valueName, entities) => {
    const parsed = parseDynamicValueName(valueName);
    if (parsed?.kind === 'dynamicAttribute') {
      const owner = dynamicAttributeOwnerIn(codebook, parsed.id);
      if (owner === undefined) return undefined;
      const target: CellAt = {
        path: [...owner.path, 'dynamicAttributes', parsed.id, 'text'],
        locale,
      };
      return {
        kind: 'dynamicAttribute',
        name: owner.name,
        entity: owner.entity,
        typeName: owner.typeName,
        editor: (labelledBy) => (
          <DynamicAttributeWordingEditor
            target={target}
            localization={localization}
            labelledBy={labelledBy}
          />
        ),
      };
    }
    if (parsed?.kind === 'label') {
      const type = entities.find(
        (entity) => entity.role === parsed.role && entity.entity === 'node',
      )?.type;
      const definition =
        type === undefined ? undefined : nodeTypeIn(codebook, type);
      if (type === undefined || definition === undefined) return undefined;
      const usesDefault = isDefaultNodeLabel(definition);
      return {
        kind: 'label',
        typeName: typeNameOf(definition),
        editor: (labelledBy) =>
          usesDefault ? (
            <WordingEditor
              target={{ path: DEFAULT_LABEL_PATH, locale }}
              localization={localization}
              wording={DEFAULT_LABEL_WORDING}
              site={DEFAULT_LABEL_SITE}
              owner={DEFAULT_LABEL_OWNER}
              labelledBy={labelledBy}
            />
          ) : (
            <DynamicAttributeWordingEditor
              target={{ path: ['codebook', 'node', type, 'label'], locale }}
              localization={localization}
              labelledBy={labelledBy}
            />
          ),
      };
    }
    return undefined;
  };

/**
 * The editor of a cell, whose Label and dynamic attribute pills open their
 * wording in the cell's language (`WordingSlot`), written into their own
 * rows of the table as changes of those rows (see `WordingEditor`). A Label
 * pill opens its node type's own Label, or the default Label's wording where
 * the type uses the default; for an end of an edge, which can be a node of
 * any type, it first asks which node type's Label to edit, naming each stage
 * in the cell's language.
 */
const CellWordingSlot = ({
  locale,
  localization,
  children,
}: Readonly<{
  locale: LocaleTag;
  localization: ProtocolLocalization;
  children: ReactNode;
}>) => {
  const protocol = useAppSelector(getProtocol);
  const codebook = protocol?.codebook;
  const stages = protocol?.stages;
  const source = useMemo(
    () => cellWordingSource({ codebook, locale, localization }),
    [codebook, locale, localization],
  );
  const nodeTypes = useMemo(
    () => ({
      codebook,
      stages: stages ?? [],
      stageName: (stageId: string) => {
        const stage = stages?.find((candidate) => candidate.id === stageId);
        return stage === undefined
          ? ''
          : resolveTranslation(stage.label, localization, locale).text;
      },
    }),
    [codebook, stages, localization, locale],
  );
  return (
    <WordingSlot source={source} nodeTypes={nodeTypes}>
      {children}
    </WordingSlot>
  );
};

/**
 * The entity type that has the dynamic attribute `id` (a dynamic attribute's
 * id is unique in the protocol): its path in the protocol, and the names of
 * the dynamic attribute and of the type.
 */
const dynamicAttributeOwnerIn = (
  codebook: unknown,
  id: string,
):
  | Readonly<{
      path: TranslationRow['path'];
      entity: 'node' | 'edge' | 'ego';
      name: string;
      typeName: string;
    }>
  | undefined => {
  const nameIn = (definition: Record<string, unknown>) => {
    const attributes = definition.dynamicAttributes;
    const attribute = isRecord(attributes) ? attributes[id] : undefined;
    return isRecord(attribute) && typeof attribute.name === 'string'
      ? attribute.name
      : undefined;
  };
  if (!isRecord(codebook)) return undefined;
  for (const entity of ['node', 'edge'] as const) {
    const types = codebook[entity];
    if (!isRecord(types)) continue;
    for (const [type, definition] of Object.entries(types)) {
      if (!isRecord(definition)) continue;
      const name = nameIn(definition);
      if (name !== undefined) {
        return {
          path: ['codebook', entity, type],
          entity,
          name,
          typeName: typeNameOf(definition),
        };
      }
    }
  }
  const ego = codebook.ego;
  const name = isRecord(ego) ? nameIn(ego) : undefined;
  return name === undefined
    ? undefined
    : { path: ['codebook', 'ego'], entity: 'ego', name, typeName: '' };
};

/** Whether `path` is the wording of the default Label. */
const isDefaultLabelWording = (path: TranslationRow['path']) => {
  const { group, key } = DEFAULT_NODE_LABEL_INTERFACE_TEXT;
  return (
    path.length === 3 &&
    path[0] === 'interfaceText' &&
    path[1] === group &&
    path[2] === key
  );
};

/**
 * The cell of a localized string in a language that it is not used in, such
 * as the question of a field that the form in that language does not
 * include. It has no translation to write, so it cannot be edited. It still
 * marks its row, without a column, so that moving from cell to cell passes
 * over it even when every cell of its row that is shown is one of these.
 */
const NotUsedCell = ({
  locale,
  rowIndex,
}: Pick<TranslationCellProps, 'locale' | 'rowIndex'>) => {
  const intl = useAppIntl();
  const languageName = useLanguageName();
  return (
    <td
      data-row={rowIndex}
      className="border-outline border-e border-b p-0 align-top"
    >
      <div className={cx(CELL_TEXT_CLASSES, 'text-sm text-current/60 italic')}>
        {intl.formatMessage(messages.notUsed, {
          language: languageName(locale),
        })}
      </div>
    </td>
  );
};

/** One translation of one text: a cell of the translation table. */
const TranslationCell = (props: TranslationCellProps) => {
  const { dynamicValues, format } = props.row;
  const used = useUsedInTable(props.row, props.locale);
  // A translation that is there is still shown, so that it can be cleared.
  if (!used && !Object.hasOwn(props.row.value, props.locale)) {
    return <NotUsedCell locale={props.locale} rowIndex={props.rowIndex} />;
  }
  const { place } = props.row;
  if (isDefaultLabelWording(props.row.path)) {
    return <DefaultLabelCell {...props} />;
  }
  if (place.kind === 'formContent' && dynamicValues !== undefined) {
    return <FormContentCell {...props} formPath={place.form} />;
  }
  if (dynamicValues !== undefined) {
    return <DynamicCell {...props} dynamicValues={dynamicValues} />;
  }
  return format === 'markdown' ? (
    <RichTextCell {...props} />
  ) : (
    <PlainTextCell {...props} />
  );
};

export default TranslationCell;
