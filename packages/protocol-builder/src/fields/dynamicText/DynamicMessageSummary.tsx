import {
  type ComponentProps,
  createContext,
  Fragment,
  type ReactNode,
  useContext,
} from 'react';

import { useAppDirection, useAppIntl } from '@codaco/app-i18n/react';
import {
  InlineLogicPillMark,
  inlineLogicPillLookClasses,
  InlineLogicPillSeparator,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import {
  markdownElementsFor,
  RenderMarkdown,
} from '@codaco/fresco-ui/RenderMarkdown';
import {
  type ContentNodes,
  type LocaleTag,
  type MessageNode,
  type MessageSwitch,
  messageStructure,
  printMessageStructure,
  readInlineLogic,
} from '@codaco/protocol-validation';
import {
  distinctReadings,
  isRecord,
  keepWithWords,
  type WordPieces,
} from '@codaco/shared-consts';

import {
  asConditionDraft,
  conditionAboutChoices,
  conditionCodebook,
  conditionSentence,
} from '../../localization/conditionText.ts';
import { resolveTranslation } from '../../localization/localizedText.ts';
import {
  branchesOfLogic,
  editableContentDocument,
  inlineContentNodes,
  inlineLogicVersions,
  isBlankStructure,
  metaOfLogic,
} from '../../localization/messageDocument.ts';
import { useEditingLanguage } from '../../localization/ProtocolLocalization.tsx';
import { functionRuleReadingOf } from '../../rules/ruleCodebookSource.ts';
import { VariablePill, type VariablePillProps } from '../VariablePill.tsx';
import {
  logicMessages,
  type LogicSubject,
  logicOptionLabel,
} from './logicOptions.ts';
import type { DynamicMessageSite } from './messageSite.ts';
import { namingFor } from './valueNaming.ts';
import { logicVersionLabel } from './versionLabels.ts';

/** The first of the private-use characters that hold a value's place. */
const VALUE_MARK = 0xf0000;

/** The property a value's place is recorded under once markdown is read. */
const VALUE_PROPERTY = 'dataDynamicValue';

/** The property of a run of a version that is kept together. */
const TOGETHER_PROPERTY = 'dataInlineLogicTogether';

/**
 * Splits the text the markdown was read into at each character holding a
 * value's place, leaving an empty `span` that records which value it is. Runs
 * on the finished structure, where an author's words are text only, so
 * nothing an author wrote can claim to be a value.
 */
const splitValueMarks = (node: unknown): void => {
  if (!isRecord(node) || !Array.isArray(node.children)) return;
  node.children = node.children.flatMap((child: unknown): unknown[] => {
    if (
      !isRecord(child) ||
      child.type !== 'text' ||
      typeof child.value !== 'string'
    ) {
      splitValueMarks(child);
      return [child];
    }
    const parts: unknown[] = [];
    let text = '';
    for (const character of child.value) {
      const index = (character.codePointAt(0) ?? 0) - VALUE_MARK;
      if (index < 0) {
        text += character;
        continue;
      }
      if (text !== '') parts.push({ type: 'text', value: text });
      text = '';
      parts.push({
        type: 'element',
        tagName: 'span',
        properties: { [VALUE_PROPERTY]: String(index) },
        children: [],
      });
    }
    if (text !== '') parts.push({ type: 'text', value: text });
    return parts;
  });
};

const isValueSpan = (node: unknown): boolean =>
  isRecord(node) &&
  node.type === 'element' &&
  isRecord(node.properties) &&
  typeof node.properties[VALUE_PROPERTY] === 'string';

const HAST_PIECES: WordPieces<unknown> = {
  text: (node) =>
    isRecord(node) && node.type === 'text' && typeof node.value === 'string'
      ? node.value
      : undefined,
  kept: isValueSpan,
  slice: (node, text) => (isRecord(node) ? { ...node, value: text } : node),
};

/**
 * Keeps each value of a version of inline logic on a line with the word
 * before it and the word after it (`keepWithWords`), as the pill's editor
 * does: each run kept together is drawn as one box (`SummaryValueSpan`).
 */
const keepValuesWithWords = (node: unknown): void => {
  if (!isRecord(node) || !Array.isArray(node.children)) return;
  node.children.forEach(keepValuesWithWords);
  if (!node.children.some(isValueSpan)) return;
  node.children = keepWithWords(node.children, HAST_PIECES).flatMap((run) =>
    run.together
      ? [
          {
            type: 'element',
            tagName: 'span',
            properties: { [TOGETHER_PROPERTY]: '' },
            children: [...run.pieces],
          },
        ]
      : run.pieces,
  );
};

const valueMarkPlugin = () => splitValueMarks;
const keepValuesWithWordsPlugin = () => keepValuesWithWords;
const SUMMARY_REHYPE_PLUGINS = [valueMarkPlugin];
const PILL_REHYPE_PLUGINS = [valueMarkPlugin, keepValuesWithWordsPlugin];

/**
 * A run of a version of inline logic that is kept together: one box, which
 * moves to the next line whole when it does not fit at the end of a line,
 * and wraps at its spaces only when it is wider than a whole line, so it
 * never pushes a narrow column or table cell wider.
 */
const TogetherRun = ({ children }: Readonly<{ children?: ReactNode }>) => (
  <span data-inline-logic-together="" className="inline-block">
    {children}
  </span>
);

/**
 * How markdown spread over several lines is drawn: which elements it keeps
 * and how it draws them. A host with rules of its own, such as a table cell
 * that draws headings as bold lines, passes its own.
 */
export type BlockMarkdown = Readonly<{
  allowedElements: readonly string[];
  components?: ComponentProps<typeof RenderMarkdown>['components'];
  /** How a file the text holds as a block is drawn; without it, it is not. */
  blockImages?: ComponentProps<typeof RenderMarkdown>['blockImages'];
}>;

const SECTION_MARKDOWN: BlockMarkdown = {
  allowedElements: markdownElementsFor(false),
};
const LABEL_MARKDOWN: BlockMarkdown = {
  allowedElements: markdownElementsFor(true),
};

/**
 * How a summary draws the value its markdown marked with a character of its
 * own, by that character's position among the message's values. Read through
 * a context so the span component below is defined once, at module level.
 */
const SummaryValueContext = createContext<(index: number) => ReactNode>(
  () => undefined,
);

/** The span markdown wraps a marked value in, drawn as its pill. */
function SummaryValueSpan({
  node,
  children,
}: Readonly<{
  node?: { properties?: Record<string, unknown> } | undefined;
  children?: ReactNode;
}>) {
  const shownValue = useContext(SummaryValueContext);
  if (node?.properties?.[TOGETHER_PROPERTY] !== undefined) {
    return <TogetherRun>{children}</TogetherRun>;
  }
  const index = node?.properties?.[VALUE_PROPERTY];
  if (typeof index !== 'string') return <span>{children}</span>;
  // A character past the values is the author's own, kept as is.
  return (
    shownValue(Number(index)) ??
    String.fromCodePoint(VALUE_MARK + Number(index))
  );
}

/**
 * The one set of versions a message is made of, with nothing but whitespace
 * around it, or undefined when it is anything else.
 */
const wholeSwitch = (
  nodes: readonly MessageNode[],
): MessageSwitch | undefined => {
  const only = nodes.filter(
    (node) => !(node.kind === 'text' && node.text.trim() === ''),
  );
  const [one] = only;
  return only.length === 1 && one?.kind === 'switch' ? one : undefined;
};

/**
 * What a version of inline logic reads as, for listing each wording once
 * (`distinctReadings`): its text as written, markdown included, so that two
 * versions that differ only in bold or italic are both listed, with spaces
 * read as one. A version that shows nothing reads as `''`.
 */
const versionReading = (nodes: readonly MessageNode[]): string =>
  isBlankStructure(nodes)
    ? ''
    : printMessageStructure(nodes).replace(/\s+/g, ' ').trim();

/**
 * The pill of inline logic, as its editor draws it: the logic mark, then
 * each version that shows something, each wording once, separated by
 * slashes, each drawn by `renderVersion`, which keeps the mark (`lead`, for
 * the first version) and each value with their words, as the editor does.
 */
function InlineLogicSummaryPill({
  versions,
  renderVersion,
}: Readonly<{
  versions: readonly (readonly MessageNode[])[];
  renderVersion: (nodes: readonly MessageNode[], lead?: ReactNode) => ReactNode;
}>) {
  const shown = distinctReadings(versions, versionReading);
  return (
    <span data-inline-logic-summary="" className={inlineLogicPillLookClasses()}>
      {shown.length === 0 && <InlineLogicPillMark />}
      {shown.map((nodes, index) => (
        <Fragment key={index}>
          {index > 0 && <InlineLogicPillSeparator />}
          <span data-inline-logic-version="">
            {renderVersion(
              nodes,
              index === 0 ? <InlineLogicPillMark /> : undefined,
            )}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

/** A value's pill, inside a line of text. */
const pill = (props: VariablePillProps, key: number) => (
  <VariablePill key={key} {...props} size="inline" />
);

/**
 * A message's words, read-only, each value as the pill an editor shows, and
 * each set of versions folded to a pill: the pill of the value it is on, for
 * wording that Network Canvas supplies, or the pill of its versions, for the
 * inline logic of researcher text (`inlineLogic`).
 */
export function MessageNodesSummary({
  nodes,
  markdown,
  multiline,
  blockMarkdown = SECTION_MARKDOWN,
  valuePill,
  switchPill,
  versionLabel,
  inlineLogic = false,
}: Readonly<{
  nodes: readonly MessageNode[];
  /** Whether the words are markdown, drawn here with their formatting. */
  markdown: boolean;
  /** Whether the text's field holds several lines. */
  multiline: boolean;
  /** How markdown in a field of several lines draws its blocks. */
  blockMarkdown?: BlockMarkdown;
  /** The pill of a value, by the name the message gives it. */
  valuePill: (argument: string) => VariablePillProps;
  /** The pill of a set of versions. */
  switchPill?: (node: MessageSwitch) => VariablePillProps;
  /**
   * What a version of a set is called, for a set that is the whole of the
   * message, or of one version of it: that set is written out, one labelled
   * line for each version. Without this, every set is a pill.
   */
  versionLabel?: (node: MessageSwitch, key: string) => string;
  /**
   * Whether the text is researcher text, whose sets of versions among words
   * are inline logic (`readInlineLogic`), each drawn as the pill of its
   * versions.
   */
  inlineLogic?: boolean;
}>) {
  const elements = multiline ? blockMarkdown : LABEL_MARKDOWN;
  const allowedElements = [...elements.allowedElements, 'span'];
  const labelLanguage = useInterfaceLanguage();

  /**
   * Draws a level of a message. In a pill of inline logic (`inPill`), each
   * value stays on a line with its words, and `lead` (the logic mark) with
   * the first word.
   */
  function render(
    levelNodes: readonly MessageNode[],
    plural: string | undefined,
    inPill = false,
    lead?: ReactNode,
  ): ReactNode {
    const whole =
      versionLabel === undefined ? undefined : wholeSwitch(levelNodes);
    if (whole !== undefined && versionLabel !== undefined) {
      return (
        <>
          {lead}
          <span data-versions-summary="" className="flex flex-col gap-1.5">
            {whole.versions.map((version) => (
              <span
                key={version.key}
                data-version-summary={version.key}
                className="flex flex-col"
              >
                {/* The interface's words, inside the protocol's text. */}
                <span
                  {...labelLanguage}
                  className="text-xs font-semibold text-current/70"
                >
                  {versionLabel(whole, version.key)}
                </span>
                <span
                  className={
                    wholeSwitch(version.nodes)
                      ? 'border-s border-current/20 ps-3'
                      : undefined
                  }
                >
                  {render(
                    version.nodes,
                    whole.type === 'plural' ? whole.argument : undefined,
                  )}
                </span>
              </span>
            ))}
          </span>
        </>
      );
    }
    const held: (string | MessageSwitch | Readonly<{ lead: ReactNode }>)[] = [];
    let source = '';
    if (lead !== undefined) {
      source += String.fromCodePoint(VALUE_MARK);
      held.push({ lead });
    }
    for (const node of levelNodes) {
      if (node.kind === 'text') {
        source += node.text;
      } else if (node.kind === 'count' && plural === undefined) {
        source += '#';
      } else {
        source += String.fromCodePoint(VALUE_MARK + held.length);
        held.push(
          node.kind === 'switch'
            ? node
            : node.kind === 'argument'
              ? node.name
              : (plural ?? ''),
        );
      }
    }
    const shown = (index: number, at: number): ReactNode => {
      const piece = held[index];
      if (piece === undefined) return undefined;
      if (typeof piece === 'string') return pill(valuePill(piece), at);
      if ('lead' in piece) return <Fragment key={at}>{piece.lead}</Fragment>;
      const logic = inlineLogic ? readInlineLogic(piece) : undefined;
      if (logic !== undefined) {
        return (
          <InlineLogicSummaryPill
            key={at}
            versions={inlineLogicVersions(logic).versions.map(({ content }) =>
              inlineContentNodes(content),
            )}
            renderVersion={(version, versionLead) =>
              render(version, undefined, true, versionLead)
            }
          />
        );
      }
      return pill(switchPill?.(piece) ?? valuePill(piece.argument), at);
    };
    if (markdown) {
      return (
        <SummaryValueContext value={(index) => shown(index, 0)}>
          <RenderMarkdown
            // A version in a pill is part of a line, whatever the text is.
            allowedElements={
              inPill
                ? [...LABEL_MARKDOWN.allowedElements, 'span']
                : allowedElements
            }
            rehypePlugins={
              inPill ? PILL_REHYPE_PLUGINS : SUMMARY_REHYPE_PLUGINS
            }
            components={{ ...elements.components, span: SummaryValueSpan }}
            blockImages={inPill ? undefined : elements.blockImages}
          >
            {source}
          </RenderMarkdown>
        </SummaryValueContext>
      );
    }
    // Words, and the position among the values of each value.
    const pieces: (string | number)[] = [];
    for (const character of source) {
      const index = (character.codePointAt(0) ?? 0) - VALUE_MARK;
      const last = pieces.at(-1);
      if (index >= 0 && index < held.length) pieces.push(index);
      else if (typeof last === 'string')
        pieces[pieces.length - 1] = last + character;
      else pieces.push(character);
    }
    const drawPiece = (piece: string | number, at: number): ReactNode =>
      typeof piece === 'number' ? shown(piece, at) : piece;
    if (!inPill) return pieces.map(drawPiece);
    return keepWithWords(pieces, {
      text: (piece) => (typeof piece === 'string' ? piece : undefined),
      kept: (piece) => typeof piece === 'number',
      slice: (_piece, text) => text,
    }).map((run, at) =>
      run.together ? (
        <TogetherRun key={at}>{run.pieces.map(drawPiece)}</TogetherRun>
      ) : (
        <Fragment key={at}>{run.pieces.map(drawPiece)}</Fragment>
      ),
    );
  }

  return <>{render(nodes, undefined)}</>;
}

/**
 * Whether a branch of a logic block shows nothing: no content, or only lines
 * with no words, as an empty branch is drawn in its editor (one empty
 * paragraph, `emptyBranchText`).
 */
const isEmptyContent = (content: ContentNodes): boolean =>
  content.every(
    (node) => node.kind === 'markdown' && isBlankStructure(node.nodes),
  );

/** The key of a branch, under the keys of the branches it is inside. */
const branchPath = (within: string, key: string) =>
  within === '' ? key : `${within}/${key}`;

/**
 * The branches of the logic blocks of `nodes` that show something, by
 * `branchPath`.
 */
const filledBranches = (
  nodes: ContentNodes,
  within = '',
  into = new Set<string>(),
): ReadonlySet<string> => {
  for (const node of nodes) {
    if (node.kind !== 'logic') continue;
    for (const branch of branchesOfLogic(node.logic)) {
      const path = branchPath(within, branch.key);
      if (!isEmptyContent(branch.content)) into.add(path);
      filledBranches(branch.content, path, into);
    }
  }
  return into;
};

/**
 * One translation of text with values, read-only, for a place that shows
 * text rather than editing it (a cell of the translation table): its words,
 * with each value as a pill (a function's, a Label's and a dynamic
 * attribute's as their editor draws them), each piece of inline logic as
 * the pill of its versions, and each logic block as its branches, each
 * labelled with the case in which it is shown.
 */
export function DynamicMessageSummary({
  message,
  markdown,
  multiline,
  locale,
  site,
  blockMarkdown,
  fieldSummary,
  logicChooses = 'content',
  source,
  untranslatedVersion,
}: Readonly<{
  message: string;
  /** Whether the words are markdown, drawn here with their formatting. */
  markdown: boolean;
  /**
   * Whether the text's field holds several lines, so that its markdown is
   * drawn with its blocks, as its editor draws them.
   */
  multiline: boolean;
  /**
   * What the logic that is drawn with its versions chooses: content, for a
   * logic block, or wording, for a line of text that is one piece of inline
   * logic written out by version. It decides what the logic is called.
   */
  logicChooses?: LogicSubject;
  /** How markdown with blocks is drawn (see `MessageNodesSummary`). */
  blockMarkdown?: BlockMarkdown;
  locale: LocaleTag;
  site: Pick<DynamicMessageSite, 'context' | 'conditions'>;
  /** How a field of a form is drawn, for the text of a form. */
  fieldSummary?: (fieldId: string) => ReactNode;
  /**
   * The text that this one translates (the protocol's default language): a
   * version of its logic that shows nothing here but something there is
   * drawn as `untranslatedVersion`, not as a version that shows nothing.
   */
  source?: string;
  /** What a version waiting for its translation is drawn as (see `source`). */
  untranslatedVersion?: ReactNode;
}>) {
  const intl = useAppIntl();
  const { localization } = useEditingLanguage();
  const labelLanguage = useInterfaceLanguage();
  const appDirection = useAppDirection();
  const { context } = site;
  const conditionValues = site.conditions?.values ?? {};
  const labelText = (label: unknown): string =>
    label === undefined
      ? ''
      : resolveTranslation(label, localization, locale).text;
  const naming = namingFor(intl, {
    context,
    codebook: site.conditions?.codebook,
    conditions: conditionValues,
    labelText,
    interfaceLanguage: { lang: intl.locale, dir: appDirection },
  });
  const valuePill = (argument: string) => naming.pillFor(argument);

  const lines = (nodes: readonly MessageNode[]) => (
    <MessageNodesSummary
      nodes={nodes}
      markdown={markdown}
      multiline={multiline}
      {...(blockMarkdown !== undefined && { blockMarkdown })}
      valuePill={valuePill}
      inlineLogic
    />
  );

  if (!(markdown && multiline)) {
    const structure = messageStructure(message);
    if (!('nodes' in structure)) return <>{message}</>;
    return lines(structure.nodes);
  }

  const document = editableContentDocument(message);
  if (document === undefined) {
    const structure = messageStructure(message);
    return 'nodes' in structure ? lines(structure.nodes) : <>{message}</>;
  }

  const subject = site.conditions?.subject;
  const aboutChoices = conditionAboutChoices(context, subject);
  const functionRuleReading = functionRuleReadingOf({
    functions: context.functions ?? {},
    naming,
  });
  const sentence = (conditionId: string) => {
    const condition = asConditionDraft(
      Object.hasOwn(conditionValues, conditionId)
        ? conditionValues[conditionId]
        : undefined,
    );
    return conditionSentence(condition, {
      codebook: conditionCodebook(
        site.conditions?.codebook,
        subject,
        condition.about ?? aboutChoices[0],
        true,
      ),
      intl,
      localization,
      locale,
      functions: functionRuleReading,
    });
  };

  // The versions of the source's logic that show something.
  const sourceDocument =
    source === undefined || untranslatedVersion === undefined
      ? undefined
      : editableContentDocument(source);
  const filledInSource =
    sourceDocument === undefined ? undefined : filledBranches(sourceDocument);

  // A version that shows nothing says so, as its editor does, or, where the
  // text it translates shows something there, that it waits for its
  // translation.
  const emptyVersion = (path: string): ReactNode =>
    filledInSource?.has(path) === true ? (
      <span data-untranslated-version="" className="text-current/60 italic">
        {untranslatedVersion}
      </span>
    ) : (
      <span
        {...labelLanguage}
        data-empty-version=""
        className="text-current/60 italic"
      >
        {intl.formatMessage(logicMessages.emptyBranch)}
      </span>
    );

  const renderNodes = (nodes: ContentNodes, within = ''): ReactNode =>
    nodes.map((node, index) => {
      switch (node.kind) {
        case 'markdown':
          return <div key={index}>{lines(node.nodes)}</div>;
        case 'field':
          return (
            <div key={index} data-field-summary={node.fieldId}>
              {fieldSummary?.(node.fieldId)}
            </div>
          );
        case 'logic': {
          const meta = metaOfLogic(node.logic);
          const option =
            meta.kind === 'conditions'
              ? node.logic.kind === 'conditions' &&
                node.logic.versions[0]?.when === 'notMet'
                ? 'ifNot'
                : 'if'
              : meta.kind;
          let rowIndex = -1;
          return (
            <div
              key={index}
              data-logic-summary={meta.kind}
              className="border-info/40 my-2 flex flex-col gap-2 border-s-2 ps-3"
            >
              <span
                {...labelLanguage}
                className="text-xs font-semibold text-current/70"
              >
                {logicOptionLabel(intl, option, logicChooses)}
                {(meta.kind === 'answers' || meta.kind === 'number') && (
                  <>
                    {': '}
                    <VariablePill {...valuePill(meta.value)} size="inline" />
                  </>
                )}
              </span>
              {branchesOfLogic(node.logic).map((branch) => {
                if (branch.meta !== null) rowIndex += 1;
                return (
                  <div
                    key={branch.key}
                    data-branch-summary={branch.key}
                    className="flex flex-col"
                  >
                    <span
                      {...labelLanguage}
                      className="text-info text-xs font-semibold"
                    >
                      {logicVersionLabel(
                        {
                          intl,
                          naming,
                          locale,
                          conditionSentence: sentence,
                          hasCondition: (conditionId) =>
                            Object.hasOwn(conditionValues, conditionId),
                        },
                        meta,
                        branch.key,
                        branch.meta ?? undefined,
                        Math.max(rowIndex, 0),
                      )}
                    </span>
                    <div className="min-w-0">
                      {isEmptyContent(branch.content)
                        ? emptyVersion(branchPath(within, branch.key))
                        : renderNodes(
                            branch.content,
                            branchPath(within, branch.key),
                          )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        }
        default: {
          const unhandled: never = node;
          throw new Error('Unhandled content node', { cause: unhandled });
        }
      }
    });

  return <>{renderNodes(document)}</>;
}
