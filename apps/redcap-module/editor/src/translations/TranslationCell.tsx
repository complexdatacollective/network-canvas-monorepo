import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import type { RichTextAssetBlocks } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import {
  markdownElementsFor,
  RenderMarkdown,
} from '@codaco/fresco-ui/RenderMarkdown';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  AssetBlockLine,
  createAssetBlockImages,
} from '@codaco/protocol-builder/fields/assetBlocks/assetBlockImages';
import { createAssetBlockView } from '@codaco/protocol-builder/fields/assetBlocks/AssetBlockView';
import {
  DynamicMessageEditor,
  DynamicMessageSummary,
  type BlockMarkdown,
  type DynamicMessageSite,
} from '@codaco/protocol-builder/fields/DynamicTextField';
import {
  LocalizedMessageVersions,
  LocalizedMessageVersionsSummary,
} from '@codaco/protocol-builder/fields/LocalizedMessageField';
import RichTextField from '@codaco/protocol-builder/fields/RichTextField';
import {
  localeDirection,
  resolveTranslation,
  translationText,
  withMessage,
  withTranslation,
  type ProtocolLocalization,
} from '@codaco/protocol-builder/localization/localizedText';
import { ProtocolLocalizationProvider } from '@codaco/protocol-builder/localization/ProtocolLocalization';
import { textFieldPropsFor } from '@codaco/protocol-builder/localization/textShape';
import {
  assetBlockFile,
  dynamicValueContextFor,
  isBlankMessage,
  isBlankText,
  nodeLabelValueContext,
  type CurrentProtocol,
  type LocaleTag,
  type LocalizedString,
} from '@codaco/protocol-validation';
import { lineBreaksAsSpaces } from '@codaco/shared-consts';

import { languageName } from './languageNaming.ts';
import type { TranslationRow } from './translationRows.ts';

type TextKind = 'text' | 'message';

const kindOf = (row: TranslationRow): TextKind =>
  row.arguments === undefined && row.dynamicValues === undefined
    ? 'text'
    : 'message';

const storedTranslation = (row: TranslationRow, locale: LocaleTag) =>
  kindOf(row) === 'message'
    ? (row.value[locale] ?? '')
    : translationText(row.value, locale);

export const isBlankTranslation = (row: TranslationRow, text: string) =>
  kindOf(row) === 'message' ? isBlankMessage(text) : isBlankText(text);

const withCellText = (
  row: TranslationRow,
  value: LocalizedString,
  locale: LocaleTag,
  text: string,
): LocalizedString => {
  const blank = isBlankTranslation(row, text);
  const supplied = blank ? row.supplied?.[locale] : undefined;
  if (supplied !== undefined) return { ...value, [locale]: supplied };
  return (
    (kindOf(row) === 'message'
      ? withMessage(value, locale, blank ? undefined : text)
      : withTranslation(value, locale, blank ? '' : text)) ?? {}
  );
};

export const rowValueWithCell = (
  row: TranslationRow,
  locale: LocaleTag,
  text: string,
): LocalizedString => withCellText(row, row.value, locale, text);

const fallbackFor = (
  value: LocalizedString,
  locale: LocaleTag,
  localization: ProtocolLocalization,
) => {
  const translated = localization.locales.filter((candidate) =>
    Object.hasOwn(value, candidate),
  );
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

type AssetManifest = CurrentProtocol['assetManifest'];

export const AssetManifestContext = createContext<AssetManifest>(undefined);

const useProtocolAsset = (assetId: string) =>
  assetBlockFile(useContext(AssetManifestContext), assetId);

const CELL_BLOCK_IMAGES = createAssetBlockImages(useProtocolAsset);
const CELL_ASSET_BLOCKS: RichTextAssetBlocks = {
  View: createAssetBlockView({
    useAsset: useProtocolAsset,
    Preview: ({ kind, name }) => <AssetBlockLine kind={kind} name={name} />,
  }),
};

const headingAsParagraph = ({ children }: { children?: ReactNode }) => (
  <p className="mb-2 font-semibold last:mb-0">{children}</p>
);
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
// Links would add a stop to the Tab order between cells.
const cellMarkdownElements = (singleLine: boolean) =>
  markdownElementsFor(singleLine).filter((element) => element !== 'a');
const CELL_BLOCK_MARKDOWN: BlockMarkdown = {
  allowedElements: cellMarkdownElements(false),
  components: cellMarkdownComponents,
};
const CELL_ASSET_BLOCK_MARKDOWN: BlockMarkdown = {
  ...CELL_BLOCK_MARKDOWN,
  blockImages: CELL_BLOCK_IMAGES,
};

const LineInParagraph = ({
  singleLine,
  children,
}: {
  singleLine: boolean;
  children: ReactNode;
}) => (singleLine ? <CellParagraph>{children}</CellParagraph> : children);

const CELL_CLASSES = cx(
  'border-outline relative border-e border-b p-0 align-top',
  'hover:not-focus-within:bg-current/3',
  'focus-within:bg-input focus-within:text-input-contrast focus-within:outline-primary focus-within:outline-2 focus-within:-outline-offset-2',
);
const CELL_TEXT_CLASSES = 'px-3 py-2 wrap-anywhere';
const PLAIN_TEXT_CLASSES = cx(CELL_TEXT_CLASSES, 'whitespace-pre-wrap');
const CELL_EDITOR_CLASSES = cx(
  'min-w-0 overflow-visible rounded-none border-0 bg-transparent text-current',
  '[&>:first-child]:min-h-0 [&>:first-child]:px-3 [&>:first-child]:py-2',
  '[&_.tiptap.ProseMirror]:min-h-0 [&>:first-child>.tiptap]:py-0',
  '[&_[role=toolbar]]:mx-0.5 [&_[role=toolbar]]:mt-0.5 [&_[role=toolbar]]:w-auto [&_[role=toolbar]]:min-w-0 [&_[role=toolbar]]:px-1 [&_[role=toolbar]]:py-1',
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const useDynamicSite = (
  protocol: CurrentProtocol,
  row: TranslationRow,
): DynamicMessageSite | undefined => {
  const { path, dynamicValues: site } = row;
  const key = JSON.stringify(path);
  return useMemo(() => {
    if (site === undefined) return undefined;
    const [root, stageIndex, ...sitePath] = path;
    const { codebook } = protocol;
    const labelledNodeType =
      site === 'nodeLabel' && root === 'codebook' && path[1] === 'node'
        ? path[2]
        : undefined;
    if (typeof labelledNodeType === 'string') {
      const nodeLabel = codebook.node?.[labelledNodeType]?.dynamicLabel;
      return {
        context: nodeLabelValueContext({
          codebook,
          nodeType: labelledNodeType,
          conditions: nodeLabel?.conditions,
        }),
        conditions: {
          values: nodeLabel?.conditions ?? {},
          codebook,
          subject: { entity: 'node', type: labelledNodeType },
          allowEgoRules: false,
        },
      };
    }
    const stage =
      root === 'stages' && typeof stageIndex === 'number'
        ? protocol.stages[stageIndex]
        : undefined;
    const subject: unknown =
      isRecord(stage) && 'subject' in stage ? stage.subject : undefined;
    return {
      context: dynamicValueContextFor({ codebook, stage, sitePath, site }),
      conditions: {
        values:
          isRecord(stage) && isRecord(stage.conditions) ? stage.conditions : {},
        codebook,
        subject:
          isRecord(subject) &&
          (subject.entity === 'node' || subject.entity === 'edge') &&
          typeof subject.type === 'string'
            ? { entity: subject.entity, type: subject.type }
            : undefined,
        allowEgoRules: true,
      },
    };
    // The row's path decides it; `path` is a new array each reading.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [protocol, site, key]);
};

function CellView({
  id,
  row,
  locale,
  localization,
  text,
  site,
}: Readonly<{
  id: string;
  row: TranslationRow;
  locale: LocaleTag;
  localization: ProtocolLocalization;
  text: string;
  site: DynamicMessageSite | undefined;
}>) {
  const { markdown, singleLine, assetBlocks } = textFieldPropsFor(row);
  const empty = isBlankTranslation(row, text);
  const value = rowValueWithCell(row, locale, text);
  const shown = empty ? fallbackFor(value, locale, localization) : null;

  if (empty && shown === null)
    return (
      <p id={id} lang="en" className={cx(CELL_TEXT_CLASSES, 'italic')}>
        <span className="text-current/60">
          Not translated into any language.
        </span>
      </p>
    );

  const message = shown?.text ?? text;
  const lang = shown?.lang ?? locale;
  const body =
    site !== undefined ? (
      <LineInParagraph singleLine={singleLine}>
        <DynamicMessageSummary
          message={message}
          markdown={markdown}
          multiline={!singleLine}
          locale={lang}
          site={site}
          blockMarkdown={
            assetBlocks ? CELL_ASSET_BLOCK_MARKDOWN : CELL_BLOCK_MARKDOWN
          }
        />
      </LineInParagraph>
    ) : row.arguments !== undefined ? (
      <LocalizedMessageVersionsSummary
        message={message}
        declaration={row.arguments}
        locale={lang}
      />
    ) : markdown ? (
      <LineInParagraph singleLine={singleLine}>
        <RenderMarkdown
          allowedElements={cellMarkdownElements(singleLine)}
          components={cellMarkdownComponents}
          blockImages={assetBlocks ? CELL_BLOCK_IMAGES : undefined}
          unwrapDisallowed
        >
          {message}
        </RenderMarkdown>
      </LineInParagraph>
    ) : (
      message
    );

  if (shown === null)
    return (
      <div
        id={id}
        className={markdown ? CELL_TEXT_CLASSES : PLAIN_TEXT_CLASSES}
      >
        {body}
      </div>
    );

  const language = languageName(shown.lang);
  return (
    <div
      id={id}
      dir={shown.dir}
      className={cx(
        markdown ? CELL_TEXT_CLASSES : PLAIN_TEXT_CLASSES,
        'flex flex-col items-start gap-1',
      )}
    >
      <div lang={shown.lang} className="w-full text-current/60">
        {body}
      </div>
      {!shown.own && (
        <>
          <span
            lang="en"
            dir="auto"
            aria-hidden
            className="rounded-sm bg-current/8 px-1.5 text-xs leading-5 text-current/80"
            data-nc="shown-in"
          >
            Missing. Shown in {language}
            {shown.unlessBrowserLists ? '*' : ''}
          </span>
          <span lang="en" className="sr-only">
            {shown.unlessBrowserLists
              ? `Not translated yet. Participants see it in ${language}, unless their browser also lists a language that has a translation.`
              : `Not translated yet. Participants see it in ${language}.`}
          </span>
        </>
      )}
    </div>
  );
}

const isTextareaCaretAt = (
  element: HTMLTextAreaElement,
  edge: 'start' | 'end',
) => {
  const { selectionStart, selectionEnd, value } = element;
  if (selectionStart !== selectionEnd) return false;
  return edge === 'start'
    ? selectionStart === 0
    : selectionEnd === value.length;
};

const isEditableCaretAt = (editable: HTMLElement, edge: 'start' | 'end') => {
  const selection = editable.ownerDocument.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed)
    return false;
  const caret = selection.getRangeAt(0);
  const before = editable.ownerDocument.createRange();
  before.selectNodeContents(editable);
  if (edge === 'start') before.setEnd(caret.startContainer, caret.startOffset);
  else before.setStart(caret.endContainer, caret.endOffset);
  return before.toString() === '';
};

const EDITABLE_SELECTOR = '[contenteditable="true"]';

export type TranslationCellProps = Readonly<{
  protocol: CurrentProtocol;
  row: TranslationRow;
  locale: LocaleTag;
  labelledBy: string;
  rowIndex: number;
  colIndex: number;
  readOnly: boolean;
  draft: string | undefined;
  error: string | undefined;
  onMove: (delta: number) => boolean;
  onChange: (text: string) => void;
  onRevert: () => void;
  onLeave: () => void;
}>;

export default function TranslationCell({
  protocol,
  row,
  locale,
  labelledBy,
  rowIndex,
  colIndex,
  readOnly,
  draft,
  error,
  onMove,
  onChange,
  onRevert,
  onLeave,
}: TranslationCellProps) {
  const intl = useAppIntl();
  const viewId = useId();
  const editorId = useId();
  const noteId = useId();
  const cellRef = useRef<HTMLTableCellElement>(null);
  const leaveTimer = useRef<number | null>(null);
  const stored = storedTranslation(row, locale);
  const text = draft ?? stored;
  const setText = (next: string) =>
    next === stored ? onRevert() : onChange(next);
  const [editing, setEditing] = useState(false);
  const [revision, setRevision] = useState(0);
  const site = useDynamicSite(protocol, row);
  const { markdown, singleLine, assetBlocks } = textFieldPropsFor(row);
  const plain = site === undefined && row.arguments === undefined && !markdown;
  const changed = text !== stored;

  useEffect(
    () => () => {
      if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    },
    [],
  );

  const revert = () => {
    onRevert();
    setRevision((current) => current + 1);
  };

  const leave = () => {
    if (changed) onLeave();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target;
    const editable =
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.matches(EDITABLE_SELECTOR));
    if (!editable) return;
    if (event.key === 'Escape') {
      if (!changed) return;
      if (target instanceof HTMLElement && target.matches('[data-version]'))
        return;
      event.preventDefault();
      event.stopPropagation();
      if (!plain) cellRef.current?.focus({ preventScroll: true });
      revert();
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.altKey) {
      if (!singleLine && !event.metaKey && !event.ctrlKey) return;
      event.preventDefault();
      event.stopPropagation();
      if (!onMove(1)) leave();
      return;
    }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const edge = event.key === 'ArrowUp' ? 'start' : 'end';
    const atEdge =
      target instanceof HTMLTextAreaElement
        ? isTextareaCaretAt(target, edge)
        : target instanceof HTMLElement && isEditableCaretAt(target, edge);
    if (atEdge && onMove(event.key === 'ArrowUp' ? -1 : 1)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const onFocus = (event: FocusEvent<HTMLTableCellElement>) => {
    if (plain || readOnly) return;
    if (leaveTimer.current !== null) {
      window.clearTimeout(leaveTimer.current);
      leaveTimer.current = null;
    }
    if (!editing) {
      cellRef.current?.focus({ preventScroll: true });
      setEditing(true);
    } else if (event.target === cellRef.current) {
      cellRef.current
        ?.querySelector<HTMLElement>(EDITABLE_SELECTOR)
        ?.focus({ preventScroll: true });
    }
  };

  const onBlur = (event: FocusEvent<HTMLTableCellElement>) => {
    if (plain || !editing) return;
    const next = event.relatedTarget;
    if (next instanceof Node && cellRef.current?.contains(next)) return;
    leaveTimer.current = window.setTimeout(() => {
      leaveTimer.current = null;
      if (!document.hasFocus()) return;
      if (cellRef.current?.contains(document.activeElement)) return;
      setEditing(false);
      leave();
    }, 0);
  };

  const describedBy =
    [
      plain && !isBlankTranslation(row, text) ? undefined : viewId,
      error === undefined ? undefined : noteId,
    ]
      .filter(Boolean)
      .join(' ') || undefined;

  const editor = () => {
    if (site !== undefined)
      return (
        <ProtocolLocalizationProvider
          localization={protocol.localization}
          initialLocale={locale}
        >
          <DynamicMessageEditor
            key={revision}
            id={editorId}
            name={editorId}
            ariaLabelledBy={labelledBy}
            ariaDescribedBy={describedBy ?? ''}
            ariaInvalid={error !== undefined}
            autoFocus
            readOnly={false}
            markdown={markdown}
            singleLine={singleLine}
            assetBlocks={assetBlocks ? CELL_ASSET_BLOCKS : undefined}
            message={text}
            onMessageChange={(next) => setText(next ?? '')}
            locale={locale}
            site={site}
            showsProblems={false}
            className={CELL_EDITOR_CLASSES}
          />
        </ProtocolLocalizationProvider>
      );
    if (row.arguments !== undefined)
      return (
        <LocalizedMessageVersions
          key={revision}
          id={editorId}
          name={editorId}
          message={text}
          onMessageChange={(next) => setText(next ?? '')}
          declaration={row.arguments}
          locale={locale}
          ariaLabelledBy={labelledBy}
          ariaDescribedBy={describedBy ?? ''}
          ariaInvalid={error !== undefined}
          autoFocus
          className={CELL_EDITOR_CLASSES}
        />
      );
    return (
      <RichTextField
        key={revision}
        id={editorId}
        name={editorId}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy ?? ''}
        aria-invalid={error !== undefined}
        value={text}
        onChange={(next) => setText(next ?? '')}
        singleLine={singleLine}
        assetBlocks={assetBlocks ? CELL_ASSET_BLOCKS : undefined}
        dir={localeDirection(locale)}
        className={CELL_EDITOR_CLASSES}
        autoFocus
      />
    );
  };

  return (
    <td
      ref={cellRef}
      tabIndex={plain ? undefined : -1}
      lang={locale}
      dir={localeDirection(locale)}
      data-cell={JSON.stringify([row.path, locale])}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDownCapture={onKeyDown}
      className={cx(
        CELL_CLASSES,
        error !== undefined && 'focus-within:outline-destructive',
      )}
    >
      {plain ? (
        <div className="grid">
          <div
            aria-hidden
            className={cx(
              PLAIN_TEXT_CLASSES,
              'invisible col-start-1 row-start-1',
            )}
          >
            {text.concat(' ')}
          </div>
          {isBlankTranslation(row, text) && (
            <div className="pointer-events-none col-start-1 row-start-1">
              <CellView
                id={viewId}
                row={row}
                locale={locale}
                localization={protocol.localization}
                text={text}
                site={site}
              />
            </div>
          )}
          <textarea
            key={revision}
            rows={1}
            dir={localeDirection(locale)}
            value={text}
            readOnly={readOnly}
            onChange={(event) =>
              setText(
                singleLine
                  ? lineBreaksAsSpaces(event.target.value)
                  : event.target.value,
              )
            }
            onBlur={leave}
            aria-labelledby={labelledBy}
            aria-describedby={describedBy}
            aria-invalid={error !== undefined}
            data-row={rowIndex}
            data-col={colIndex}
            className={cx(
              PLAIN_TEXT_CLASSES,
              'col-start-1 row-start-1 block size-full resize-none overflow-hidden bg-transparent outline-none',
            )}
          />
        </div>
      ) : editing ? (
        <>
          {isBlankTranslation(row, text) && (
            <div className="sr-only">
              <CellView
                id={viewId}
                row={row}
                locale={locale}
                localization={protocol.localization}
                text={text}
                site={site}
              />
            </div>
          )}
          {editor()}
        </>
      ) : (
        <>
          <CellView
            id={viewId}
            row={row}
            locale={locale}
            localization={protocol.localization}
            text={text}
            site={site}
          />
          <button
            type="button"
            aria-labelledby={labelledBy}
            aria-describedby={describedBy}
            aria-disabled={readOnly || undefined}
            data-row={rowIndex}
            data-col={colIndex}
            className="absolute inset-0 cursor-text outline-none"
          />
        </>
      )}
      {error !== undefined && (
        <output
          id={noteId}
          aria-live="polite"
          lang={intl.locale}
          className="text-destructive block px-3 pb-2 text-sm"
        >
          {error}
        </output>
      )}
      {changed && (
        <span
          aria-hidden
          className="bg-primary pointer-events-none absolute inset-e-1.5 bottom-1.5 size-1.5 rounded-full"
        />
      )}
    </td>
  );
}
