import {
  type ComponentProps,
  createContext,
  Fragment,
  type ReactNode,
  useContext,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppDirection, useAppIntl } from '@codaco/app-i18n/react';
import {
  ConditionalTextPillMark,
  conditionalTextPillLookClasses,
  ConditionalTextPillSeparator,
  ConditionalTextTogetherRun,
  shownVersions,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import type { PresentationalText } from '@codaco/fresco-ui/PresentationalText';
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
  readConditionalText,
} from '@codaco/protocol-validation';
import {
  isRecord,
  keepWithWords,
  type WordPieces,
} from '@codaco/shared-consts';

import {
  asConditionDraft,
  conditionAboutChoices,
} from '../../localization/conditionText.ts';
import { resolveTranslation } from '../../localization/localizedText.ts';
import {
  branchesOfLogic,
  editableContentDocument,
  inlineContentNodes,
  conditionalTextVersions,
  isBlankStructure,
  metaOfLogic,
} from '../../localization/messageDocument.ts';
import { useEditingLanguage } from '../../localization/ProtocolLocalization.tsx';
import { functionRuleReadingOf } from '../../rules/ruleCodebookSource.ts';
import { shortConditionSentence } from '../../rules/shortRuleSentence.ts';
import { VariablePill, type VariablePillProps } from '../VariablePill.tsx';
import { VersionLabel } from './CaseRules.tsx';
import { logicMessages, type LogicSubject } from './logicOptions.ts';
import type { DynamicMessageSite } from './messageSite.ts';
import { namingFor } from './valueNaming.ts';
import {
  conditionalTextTitle,
  conditionalSectionTitle,
  logicCaseCaption,
} from './versionLabels.ts';

const messages = defineMessages({
  nothing: {
    id: 'protocolBuilder.dynamicText.caseShowsNothing',
    defaultMessage: 'nothing',
    description:
      'Stands for the cases of conditional text that show no words, in a list of what its cases show, such as “nothing / friend / friends”. Lowercase, as it is read among the words of the text.',
  },
});

/** The first of the private-use characters that hold a value's place. */
const VALUE_MARK = 0xf0000;

/** The property a value's place is recorded under once markdown is read. */
const VALUE_PROPERTY = 'dataDynamicValue';

/** The property of a run of a version that is kept together. */
const TOGETHER_PROPERTY = 'dataConditionalTextTogether';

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

/** The position among the message's values of the value a span marks. */
const valueIndexOf = (node: unknown): number | undefined =>
  isRecord(node) &&
  node.type === 'element' &&
  isRecord(node.properties) &&
  typeof node.properties[VALUE_PROPERTY] === 'string'
    ? Number(node.properties[VALUE_PROPERTY])
    : undefined;

const isValueSpan = (node: unknown): boolean =>
  valueIndexOf(node) !== undefined;

const valueSpan = (index: number) => ({
  type: 'element',
  tagName: 'span',
  properties: { [VALUE_PROPERTY]: String(index) },
  children: [],
});

/**
 * Puts the value at `index` after the last word of the text, inside the
 * paragraph and emphasis that the word is in (never inside a link), so that
 * it is kept with that word (`keepValuesWithWords`).
 */
const appendValue =
  (index: number) =>
  (tree: unknown): void => {
    let into = tree;
    for (;;) {
      if (!isRecord(into) || !Array.isArray(into.children)) return;
      const last = into.children.findLast(
        (child: unknown) =>
          !(
            isRecord(child) &&
            child.type === 'text' &&
            typeof child.value === 'string' &&
            child.value.trim() === ''
          ),
      );
      if (
        !isRecord(last) ||
        last.type !== 'element' ||
        last.tagName === 'a' ||
        isValueSpan(last) ||
        !Array.isArray(last.children)
      ) {
        break;
      }
      into = last;
    }
    into.children.push(valueSpan(index));
  };

/**
 * Keeps each value of a version of conditional text for which `kept` holds on a
 * line with the word before it and the word after it (`keepWithWords`), as
 * the pill's editor does: each run kept together is drawn as one box
 * (`SummaryValueSpan`).
 */
const keepValuesWithWords = (kept: (index: number) => boolean) => {
  const isKept = (node: unknown) => {
    const index = valueIndexOf(node);
    return index !== undefined && kept(index);
  };
  const pieces: WordPieces<unknown> = {
    text: (node) =>
      isRecord(node) && node.type === 'text' && typeof node.value === 'string'
        ? node.value
        : undefined,
    kept: isKept,
    slice: (node, text) => (isRecord(node) ? { ...node, value: text } : node),
  };
  const visit = (node: unknown): void => {
    if (!isRecord(node) || !Array.isArray(node.children)) return;
    node.children.forEach(visit);
    if (!node.children.some(isKept)) return;
    node.children = keepWithWords(node.children, pieces).flatMap((run) =>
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
  return visit;
};

const valueMarkPlugin = () => splitValueMarks;
const SUMMARY_REHYPE_PLUGINS = [valueMarkPlugin];

type RehypePlugins = NonNullable<
  ComponentProps<typeof RenderMarkdown>['rehypePlugins']
>;
type Pluggable = RehypePlugins[number];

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
    return <ConditionalTextTogetherRun>{children}</ConditionalTextTogetherRun>;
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
 * What a version of conditional text reads as, for listing each wording once
 * (`shownVersions`): its text as written, markdown included, so that two
 * versions that differ only in bold or italic are both listed, with spaces
 * read as one. A version that shows nothing reads as `''`.
 */
const versionReading = (nodes: readonly MessageNode[]): string =>
  isBlankStructure(nodes)
    ? ''
    : printMessageStructure(nodes).replace(/\s+/g, ' ').trim();

/**
 * The pill of conditional text, as its editor draws it: the logic mark, then its
 * versions (`shownVersions`), separated by slashes: the word “nothing” for
 * those that show nothing, and each other wording once, drawn by
 * `renderVersion`, which keeps the mark (`lead`, for
 * the first version), each value, and the slash after the version (`trail`)
 * with their words, as the editor does.
 */
function ConditionalTextSummaryPill({
  versions,
  renderVersion,
}: Readonly<{
  versions: readonly (readonly MessageNode[])[];
  renderVersion: (
    nodes: readonly MessageNode[],
    lead?: ReactNode,
    trail?: ReactNode,
  ) => ReactNode;
}>) {
  const intl = useAppIntl();
  const interfaceLanguage = useInterfaceLanguage();
  const shown = shownVersions(versions, versionReading);
  const nothing = (
    <span
      {...interfaceLanguage}
      data-shows-nothing=""
      className="italic opacity-75"
    >
      {intl.formatMessage(messages.nothing)}
    </span>
  );
  return (
    <span
      data-conditional-text-summary=""
      className={conditionalTextPillLookClasses()}
    >
      {shown.length === 0 && <ConditionalTextPillMark />}
      {shown.map((nodes, index) => (
        <span key={index} data-conditional-text-version="">
          {versionReading(nodes) === '' ? (
            <ConditionalTextTogetherRun>
              {index === 0 && <ConditionalTextPillMark />}
              {nothing}
              {index < shown.length - 1 && <ConditionalTextPillSeparator />}
            </ConditionalTextTogetherRun>
          ) : (
            renderVersion(
              nodes,
              index === 0 ? <ConditionalTextPillMark /> : undefined,
              index < shown.length - 1 ? (
                <ConditionalTextPillSeparator />
              ) : undefined,
            )
          )}
        </span>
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
 * conditional text of researcher text (`conditionalText`).
 */
export function MessageNodesSummary({
  nodes,
  markdown,
  multiline,
  blockMarkdown = SECTION_MARKDOWN,
  valuePill,
  switchPill,
  versionLabel,
  conditionalText = false,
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
  versionLabel?: (node: MessageSwitch, key: string) => PresentationalText;
  /**
   * Whether the text is researcher text, whose sets of versions among words
   * are conditional text (`readConditionalText`), each drawn as the pill of its
   * versions.
   */
  conditionalText?: boolean;
}>) {
  const elements = multiline ? blockMarkdown : LABEL_MARKDOWN;
  const allowedElements = [...elements.allowedElements, 'span'];
  const logicOf = (piece: MessageSwitch) =>
    conditionalText ? readConditionalText(piece) : undefined;

  /**
   * Draws a level of a message. In a pill of conditional text (`inPill`), each
   * value stays on a line with its words, `lead` (the logic mark) with the
   * first word, and `trail` (the slash after a version) with the last word.
   * A piece of conditional text inside the pill is a pill of its own that wraps
   * like the words around it, so it is not kept with them.
   */
  function render(
    levelNodes: readonly MessageNode[],
    plural: string | undefined,
    inPill = false,
    lead?: ReactNode,
    trail?: ReactNode,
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
                <VersionLabel
                  label={versionLabel(whole, version.key)}
                  className="text-xs font-semibold text-current/70"
                />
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
          {trail}
        </>
      );
    }
    const held: (string | MessageSwitch | Readonly<{ drawn: ReactNode }>)[] =
      [];
    let source = '';
    if (lead !== undefined) {
      source += String.fromCodePoint(VALUE_MARK);
      held.push({ drawn: lead });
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
    // The slash after a version, drawn after its last word.
    const trailIndex = trail === undefined ? undefined : held.length;
    if (trail !== undefined) held.push({ drawn: trail });
    const kept = (index: number) => {
      const piece = held[index];
      return !(
        typeof piece === 'object' &&
        'kind' in piece &&
        logicOf(piece) !== undefined
      );
    };
    const shown = (index: number, at: number): ReactNode => {
      const piece = held[index];
      if (piece === undefined) return undefined;
      if (typeof piece === 'string') return pill(valuePill(piece), at);
      if ('drawn' in piece) return <Fragment key={at}>{piece.drawn}</Fragment>;
      const logic = logicOf(piece);
      if (logic !== undefined) {
        return (
          <ConditionalTextSummaryPill
            key={at}
            versions={conditionalTextVersions(logic).versions.map(
              ({ content }) => inlineContentNodes(content),
            )}
            renderVersion={(version, versionLead, versionTrail) =>
              render(version, undefined, true, versionLead, versionTrail)
            }
          />
        );
      }
      return pill(switchPill?.(piece) ?? valuePill(piece.argument), at);
    };
    const pillPlugins = (): RehypePlugins => [
      valueMarkPlugin,
      ...(trailIndex === undefined
        ? []
        : [[appendValue, trailIndex] satisfies Pluggable]),
      [keepValuesWithWords, kept],
    ];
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
            rehypePlugins={inPill ? pillPlugins() : SUMMARY_REHYPE_PLUGINS}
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
    if (trailIndex !== undefined) pieces.push(trailIndex);
    const drawPiece = (piece: string | number, at: number): ReactNode =>
      typeof piece === 'number' ? shown(piece, at) : piece;
    if (!inPill) return pieces.map(drawPiece);
    return keepWithWords(pieces, {
      text: (piece) => (typeof piece === 'string' ? piece : undefined),
      kept: (piece) => typeof piece === 'number' && kept(piece),
      slice: (_piece, text) => text,
    }).map((run, at) =>
      run.together ? (
        <ConditionalTextTogetherRun key={at}>
          {run.pieces.map(drawPiece)}
        </ConditionalTextTogetherRun>
      ) : (
        <Fragment key={at}>{run.pieces.map(drawPiece)}</Fragment>
      ),
    );
  }

  return <>{render(nodes, undefined)}</>;
}

/**
 * Whether a branch of a conditional section shows nothing: no content, or only lines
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
 * The branches of the conditional sections of `nodes` that show something, by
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
 * with each value as a pill (a function's, a label's and a dynamic
 * attribute's as their editor draws them), each piece of conditional text as
 * the pill of its versions, and each conditional section as its branches, each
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
   * conditional section, or wording, for a line of text that is one piece of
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
  const labelTranslation = (label: unknown) =>
    label === undefined
      ? { text: '' }
      : resolveTranslation(label, localization, locale);
  const naming = namingFor(intl, {
    context,
    codebook: site.conditions?.codebook,
    conditions: conditionValues,
    labelText: labelTranslation,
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
      conditionalText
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
    return shortConditionSentence(intl, condition, {
      codebook: site.conditions?.codebook ?? {},
      localization,
      locale,
      functions: functionRuleReading,
      aboutEdge: (condition.about ?? aboutChoices[0]) === 'edge',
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
          let rowIndex = -1;
          return (
            <div
              key={index}
              data-logic-summary={meta.kind}
              className="border-info/40 my-2 flex flex-col gap-2 border-s-2 ps-3"
            >
              <span
                {...labelLanguage}
                className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-semibold text-current/70"
              >
                {intl.formatMessage(
                  logicChooses === 'content'
                    ? conditionalSectionTitle
                    : conditionalTextTitle,
                )}{' '}
                {(meta.kind === 'answers' || meta.kind === 'number') && (
                  <VariablePill {...valuePill(meta.value)} size="inline" />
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
                    <VersionLabel
                      label={logicCaseCaption(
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
                      className="text-info text-xs font-semibold"
                    />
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
