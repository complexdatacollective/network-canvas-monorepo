import { Fragment, type ReactNode } from 'react';

import { isolateDirection } from '@codaco/app-i18n/messages';
import { formatListNodes, useAppIntl } from '@codaco/app-i18n/react';
import type { Codebook } from '@codaco/protocol-validation';

import { EdgeGlyph, edgeTint } from '../fields/EdgeTypeChip.tsx';
import { EdgeTypeGlyph } from '../fields/EdgeTypeName.tsx';
import { entityTypeMark } from '../fields/entityTypeMark.ts';
import NodeTypeGlyph from '../fields/NodeTypeGlyph.tsx';
import {
  VariablePill,
  variablePillDescription,
  type VariablePillProps,
} from '../fields/VariablePill.tsx';
import {
  functionRuleMessages,
  operandReadings,
  type RuleDescription,
  type RuleDescriptionAttribute,
  type RuleDescriptionEntity,
  type RuleDescriptionFunction,
  type RuleDescriptionOperand,
} from './ruleDescription.ts';
import { ruleSubjectMessage } from './ruleMessages.ts';
import { shortRuleOf } from './shortRuleSentence.ts';
import { ValueToken } from './ValueToken.tsx';

type CodebookProp = Readonly<{ codebook: Readonly<Codebook> }>;

/**
 * The entity that a rule is about: a node type or an edge type as its glyph
 * beside its name, and the ego and the interview as words.
 *
 * Presentational throughout: a rule is shown here, and changed by the buttons
 * beside it (`RuleRow`).
 */
function RuleEntity({
  entity,
  codebook,
}: CodebookProp & Readonly<{ entity: RuleDescriptionEntity }>) {
  // The words for the ego, the interview and a node of any type are the
  // interface's own.
  if (entity.kind !== 'node' && entity.kind !== 'edge') {
    return (
      <strong data-rule-entity={entity.kind} className="font-bold">
        {entity.label}
      </strong>
    );
  }
  return (
    <RuleEntityType
      kind={entity.kind}
      typeId={entity.typeId ?? ''}
      label={entity.label}
      codebook={codebook}
    />
  );
}

/** A node type or an edge type in a rule: its glyph beside its name. */
function RuleEntityType({
  kind,
  typeId,
  label,
  codebook,
}: CodebookProp &
  Readonly<{ kind: 'node' | 'edge'; typeId: string; label: string }>) {
  // A type's name, which the researcher wrote in the protocol's language, is
  // a value of the sentence: isolated as the sentence's text isolates one, so
  // it keeps its own direction and the words round it keep theirs.
  const { direction } = useAppIntl();
  return (
    // One box on the baseline of its name, so that the glyph is never on a
    // line without it.
    <span
      data-rule-entity={kind}
      className="inline-flex max-w-full items-baseline gap-1.5"
    >
      {/* Centred on the line of text as the pills beside it are. */}
      <span data-rule-entity-glyph={kind} className="shrink-0">
        <span className="inline-flex align-middle">
          {kind === 'edge' ? (
            <EdgeTypeGlyph codebook={codebook} typeId={typeId} />
          ) : (
            <NodeTypeGlyph definition={codebook.node?.[typeId]} size="sm" />
          )}
        </span>
      </span>
      <strong className="min-w-0 leading-tight font-bold wrap-anywhere">
        <bdi dir={isolateDirection(label, direction)}>{label}</bdi>
      </strong>
    </span>
  );
}

/**
 * An attribute or a function in a rule, or in when an answer's case applies
 * (`CaseCaption`), drawn as the builder's one pill, in
 * the small size that rules use, with the whole of its name.
 *
 * The pill conveys the kind visually; the wrapper says it in words, so
 * assistive technology reads "Age (attribute type: Number)" rather than a bare
 * name. An attribute the codebook no longer has says so instead of naming a
 * type it cannot know, and wears the destructive accent.
 *
 * `data-rule-part` names the part of the SENTENCE, so it sits on the wrapper
 * that carries the words for it; the pill keeps what it says about the
 * attribute itself.
 */
export function RulePill({
  part,
  ...pill
}: Omit<VariablePillProps, 'size' | 'wraps'> &
  Readonly<{ part: 'attribute' | 'function' }>) {
  return (
    <span
      // The pill is not text to select, and here nothing about it takes a
      // click.
      className="inline-flex max-w-full cursor-default align-middle"
      aria-label={variablePillDescription(pill)}
      data-rule-part={part}
    >
      <VariablePill {...pill} size="sm" wraps />
    </span>
  );
}

function RuleAttribute({
  attribute: { label, type, dynamic, contextual, missing },
}: Readonly<{ attribute: RuleDescriptionAttribute }>) {
  return (
    <RulePill
      part="attribute"
      name={label}
      {...(type !== undefined && { kind: type })}
      {...(dynamic === true && { dynamic })}
      {...(contextual === true && { contextual })}
      missing={missing}
    />
  );
}

/**
 * The function whose result a rule compares, with the mark of each node type
 * and edge type that its parameters name, as the pill of a function has in the
 * text of an editor.
 */
function RuleFunction({
  compared: { label, parts, missing },
  codebook,
}: CodebookProp & Readonly<{ compared: RuleDescriptionFunction }>) {
  const drawnPart = (
    part: NonNullable<RuleDescriptionFunction['parts']>[number],
  ): ReactNode => {
    if (typeof part === 'string') return part;
    const mark = entityTypeMark({ codebook, ...part });
    return (
      <span {...{ [`data-${part.entity}-type`]: part.type }}>
        {mark !== undefined && (
          <span
            aria-hidden
            className={mark.className}
            style={
              mark.edge === undefined
                ? { backgroundColor: mark.color }
                : edgeTint(mark.color)
            }
          >
            {mark.edge !== undefined && <EdgeGlyph {...mark.edge} endpoints />}
          </span>
        )}
        <bdi>{part.name}</bdi>
      </span>
    );
  };
  return (
    <RulePill
      part="function"
      name={label}
      kind="function"
      missing={missing}
      {...(parts !== undefined && {
        // The name is drawn whole each time, so a part's place is its key.
        drawnName: parts.map((part, index) => (
          <Fragment key={index}>{drawnPart(part)}</Fragment>
        )),
      })}
    />
  );
}

/**
 * The values that a rule compares with, each a token (`ValueToken`).
 *
 * Joined through the reader's own list grammar rather than with commas, with
 * the word that the comparison asks for ("and", or "or" for an option that is
 * one of several): English puts the word before the last item, Spanish "e"
 * rather than "y" before one that begins with an i sound. Which of those it is
 * depends on the WORDS, so the list is formatted from the operands as the
 * sentence's text reads them, without their Markdown, which would otherwise
 * hide the initial sound. Each operand is drawn by its token: an option's label
 * as the Markdown that it is, a node type as its glyph and name, and anything
 * else exactly as it is stored.
 *
 * Each token is isolated from the words around it as the sentence's text
 * isolates it: its direction is the one the text isolates `reading` in, so a
 * value with no direction of its own, such as "3+", reads right to left in a
 * right-to-left sentence here as it does there.
 */
function RuleOperand({
  operand,
  codebook,
}: CodebookProp & Readonly<{ operand: RuleDescriptionOperand }>) {
  const intl = useAppIntl();
  // Named as one part, because it IS one: the operand list reads the same in
  // the editor's own list and in a printable summary, whose surrounding
  // markup differs.
  return (
    <span data-rule-part="operand">
      {formatListNodes(
        intl,
        operandReadings(operand),
        (reading, index, dir) => {
          const item = operand.items[index];
          if (item?.nodeType !== undefined) {
            return (
              <RuleEntityType
                kind="node"
                typeId={item.nodeType}
                label={reading}
                codebook={codebook}
              />
            );
          }
          return item === undefined ? (
            reading
          ) : (
            <ValueToken
              value={String(item.value)}
              dir={dir}
              markdown={item.authoredLabel}
            />
          );
        },
        { type: operand.listType },
      )}
    </span>
  );
}

const Comparison = ({ children }: Readonly<{ children: string }>) => (
  <span data-rule-part="operator">{children}</span>
);

/**
 * What a rule is about, and how it is compared: the parts of its sentence
 * before the values.
 *
 * The connecting word and the two things it connects are ONE message, with
 * the entity and the attribute passed in as the markup they are. Written as
 * markup with the word between them, a translator could not move it. A rule
 * about whether the attribute has an answer reads the same way, with its
 * comparison after the attribute: "Person where Age has an answer". A rule
 * about whether a node has been placed in a layout is said whole by its
 * subject: "Person placed in the Home layout".
 */
function useRuleParts(
  description: RuleDescription,
  codebook: Readonly<Codebook>,
  inColumns: boolean,
): Readonly<{ subject: ReactNode; comparison: ReactNode }> {
  const intl = useAppIntl();
  const { entity, attribute, operator, function: compared } = description;
  if (compared !== undefined) {
    const drawn = (
      <RuleFunction key="function" compared={compared} codebook={codebook} />
    );
    const comparison =
      compared.comparison === '' ? null : (
        <Comparison key="comparison">{compared.comparison}</Comparison>
      );
    // In a sentence, a translation puts the function and its comparison in
    // order. In columns, each has its own place.
    return inColumns || comparison === null
      ? { subject: drawn, comparison }
      : {
          subject: intl.formatMessage(functionRuleMessages.comparison, {
            function: drawn,
            comparison,
          }),
          comparison: null,
        };
  }
  const drawnEntity =
    entity === undefined ? null : (
      <RuleEntity key="entity" entity={entity} codebook={codebook} />
    );
  return {
    subject:
      attribute === undefined
        ? drawnEntity
        : intl.formatMessage(
            ruleSubjectMessage({
              isEgo: description.target === 'ego',
              hasEntity: entity !== undefined && entity.label !== '',
              attributeType: attribute.type,
              operatorId: operator.id,
            }),
            {
              ...(drawnEntity !== null && { entity: drawnEntity }),
              attribute: (
                <RuleAttribute key="attribute" attribute={attribute} />
              ),
            },
          ),
    comparison:
      operator.text === '' ? null : <Comparison>{operator.text}</Comparison>,
  };
}

/** A rule in a few words, as `shortRuleSentence` writes it, or in full. */
function useShortRule(
  description: RuleDescription,
  codebook: Readonly<Codebook>,
  aboutEdge: boolean,
): ReactNode {
  const intl = useAppIntl();
  const short = shortRuleOf(intl, description, aboutEdge);
  if (short === undefined) return undefined;
  const { attribute, function: compared } = description;
  return intl.formatMessage(short.message, {
    attribute:
      compared !== undefined ? (
        <RuleFunction key="attribute" compared={compared} codebook={codebook} />
      ) : attribute !== undefined ? (
        <RuleAttribute key="attribute" attribute={attribute} />
      ) : (
        short.compared
      ),
    ...(short.operand !== undefined && {
      value: (
        <RuleOperand key="value" operand={short.operand} codebook={codebook} />
      ),
    }),
  });
}

export type RulePreviewProps = CodebookProp &
  Readonly<{
    id?: string;
    description: RuleDescription;
    /**
     * `summary` lays a rule out in three aligned columns for a printable
     * protocol summary; `default` reads it as one flowing sentence.
     */
    variant?: 'default' | 'summary';
    /**
     * Leaves out the entity that the rule is about, where the reader knows it
     * (the rules of a case), exactly where `shortRuleSentence` does. A rule
     * that it writes in full is drawn in full. Only for `default`.
     */
    brief?: boolean;
    /** Whether the entity that the reader knows is an edge (`brief`). */
    aboutEdge?: boolean;
  }>;

/**
 * A rule, read back as one sentence: the one drawing of a rule, wherever one is
 * shown. An attribute or a function is its pill, a node type or an edge type
 * has its glyph, and each value is a token.
 *
 * Takes an already-resolved description rather than a rule, so the resolution
 * has exactly one implementation (`describeRule`) and the editor's list and a
 * host's printable summary cannot drift apart. The codebook that the
 * description was resolved against is what the glyphs are drawn from.
 */
export default function RulePreview({
  id,
  description,
  codebook,
  variant = 'default',
  brief = false,
  aboutEdge = false,
}: RulePreviewProps) {
  const { operand } = description;
  // A three-part rule takes the summary's three columns; a two-part rule has
  // nothing to put in the third and reads better as a run of phrases.
  const inColumns = variant === 'summary' && description.columns;
  const { subject, comparison } = useRuleParts(
    description,
    codebook,
    inColumns,
  );
  const short = useShortRule(description, codebook, aboutEdge);
  const value =
    operand === undefined ? null : (
      <RuleOperand operand={operand} codebook={codebook} />
    );

  if (inColumns) {
    return (
      <div
        id={id}
        className="grid w-full grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,2fr)] items-center gap-6 leading-8"
      >
        <div className="min-w-0">{subject}</div>
        <div className="min-w-0 leading-normal">{comparison}</div>
        {/*
          One cell, however many operands are in it. As direct grid children a
          multi-select rule's tokens — the bare ", " separators included — each
          became a grid item and wrapped the tail of the list under the entity
          column.
        */}
        <div className="min-w-0">{value}</div>
      </div>
    );
  }

  // Each line has room for a pill with space above and below it, so that the
  // pills and the values of two lines never touch.
  return (
    <span id={id} data-rule-preview="" className="leading-8">
      {brief && short !== undefined ? (
        short
      ) : (
        <>
          <span data-rule-part="subject">{subject}</span>
          {(comparison !== null || value !== null) && ' '}
          {(comparison !== null || value !== null) && (
            <span data-rule-part="predicate">
              {comparison}
              {comparison !== null && value !== null && ' '}
              {value}
            </span>
          )}
        </>
      )}
    </span>
  );
}
