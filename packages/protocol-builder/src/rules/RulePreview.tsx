import type { CSSProperties } from 'react';

import { isolateDirection } from '@codaco/app-i18n/messages';
import { formatListNodes, useAppIntl } from '@codaco/app-i18n/react';
import Icon from '@codaco/fresco-ui/Icon';
import Node, {
  NodeColors,
  type NodeColorSequence,
} from '@codaco/fresco-ui/Node';
import { RenderMarkdown } from '@codaco/fresco-ui/RenderMarkdown';
import type { ColorReference } from '@codaco/protocol-validation';

import {
  VariablePill,
  variablePillDescription,
} from '../fields/VariablePill.tsx';
import { protocolColor } from '../protocolColor.ts';
import {
  operandReadings,
  type RuleDescription,
  type RuleDescriptionAttribute,
  type RuleDescriptionEntity,
  type RuleDescriptionOperand,
} from './ruleDescription.ts';
import { ruleSubjectMessage } from './ruleMessages.ts';

type ProtocolIconStyle = CSSProperties & {
  '--icon-tone-primary'?: string;
  '--icon-tone-secondary'?: string;
};

const asNodeColor = (color: ColorReference): NodeColorSequence =>
  NodeColors.find((candidate) => candidate === color) ?? 'node-color-seq-1';

/**
 * The entity a rule is about, drawn the way the rest of the builder draws it:
 * a node as a node, an edge as its link glyph, the ego and the interview as
 * words.
 *
 * Presentational throughout — this is a preview of a rule, not another set of
 * controls inside the row that opens the editor.
 */
function RuleEntity({ entity }: { entity: RuleDescriptionEntity }) {
  // A type's name, which the researcher wrote in the protocol's language, is
  // a value of the sentence: isolated as the sentence's text isolates one, so
  // it keeps its own direction and the words round it keep theirs. The
  // words for the ego and the interview are the interface's own.
  const { direction } = useAppIntl();
  if (entity.kind === 'ego' || entity.kind === 'interview') {
    return (
      <strong data-rule-entity={entity.kind} className="font-bold">
        {entity.label}
      </strong>
    );
  }

  const iconStyle: ProtocolIconStyle = {
    '--icon-tone-primary': protocolColor(entity.color, { dark: true }),
    '--icon-tone-secondary': protocolColor(entity.color),
  };

  return (
    <span className="inline" data-rule-entity={entity.kind}>
      <span
        className="me-2 inline-flex size-8 items-center justify-center align-middle"
        data-rule-entity-glyph={entity.kind}
        aria-hidden
      >
        {entity.kind === 'edge' ? (
          <Icon name="links" className="size-7" style={iconStyle} />
        ) : (
          <Node
            label=""
            color={asNodeColor(entity.color)}
            shape={entity.shape}
            size="xxs"
            presentational
          />
        )}
      </span>
      <strong className="font-bold wrap-break-word">
        <bdi dir={isolateDirection(entity.label, direction)}>
          {entity.label}
        </bdi>
      </strong>
    </span>
  );
}

/**
 * The attribute a rule compares, drawn as the builder's one attribute pill, in
 * the small size that rule summaries use.
 *
 * The pill conveys the attribute's kind visually; the wrapper says it in
 * words, so assistive technology reads "Age (attribute type: Number)" rather
 * than a bare name. An attribute the codebook no longer has says so instead of
 * naming a type it cannot know, and wears the destructive accent.
 *
 * `data-rule-part` names the part of the SENTENCE, so it sits on the wrapper
 * that carries the words for it; the pill keeps what it says about the
 * attribute itself.
 */
function RuleAttribute({ attribute }: { attribute: RuleDescriptionAttribute }) {
  const pill = {
    name: attribute.label,
    ...(attribute.type === undefined ? {} : { kind: attribute.type }),
    ...(attribute.dynamic === true && { dynamic: true }),
    missing: attribute.missing,
    size: 'sm',
  } as const;

  return (
    <span
      // The pill is not text to select, and here nothing about it takes a
      // click.
      className="inline-flex max-w-full cursor-default align-middle"
      aria-label={variablePillDescription(pill)}
      data-rule-part="attribute"
    >
      <VariablePill {...pill} />
    </span>
  );
}

const operandClassName = (plain: boolean) =>
  plain
    ? 'max-w-full min-w-0 wrap-break-word whitespace-normal'
    : 'border-sea-green max-w-full min-w-0 rounded-sm border-2 border-dashed box-decoration-clone px-2 py-1 wrap-break-word whitespace-normal';

/**
 * One operand, isolated from the words around it as the sentence's text
 * isolates it: a value or a label in the protocol's language keeps its own
 * direction, so a right-to-left label among left-to-right words (or the
 * reverse) does not take the list's separators or the comparison with it.
 * Its direction is the one the text isolates `reading` (the operand as the
 * sentence reads it) in, so a value with no direction of its own, such as
 * "3+", reads right to left in a right-to-left sentence here as it does there.
 */
function OperandToken({
  value,
  dir,
  plain,
  markdown,
}: {
  value: string | number;
  dir: ReturnType<typeof isolateDirection>;
  plain: boolean;
  markdown: boolean;
}) {
  const text = String(value);

  if (!markdown) {
    return (
      <bdi dir={dir} className={operandClassName(plain)} data-rule-part="value">
        {text}
      </bdi>
    );
  }

  return (
    <RenderMarkdown
      render={
        <bdi
          dir={dir}
          className={operandClassName(plain)}
          data-rule-part="value"
        />
      }
    >
      {text}
    </RenderMarkdown>
  );
}

function RuleOperand({
  operand,
  plain,
}: {
  operand: RuleDescriptionOperand;
  plain: boolean;
}) {
  const intl = useAppIntl();

  // Joined through the reader's own list grammar rather than with commas, with
  // the word that the comparison asks for ("and", or "or" for an option that
  // is one of several): English puts the word before the last item, Spanish
  // "e" rather than "y" before one that begins with an i sound. Which of
  // those it is depends on the WORDS, so the list is formatted from the
  // operands as the sentence's text reads them, without their Markdown, which
  // would otherwise hide the initial sound. Each operand is drawn by its
  // token: an option's label as the Markdown that it is, and anything else
  // exactly as it is stored.
  const readings = operandReadings(operand);

  // Named as one part, because it IS one: the operand list reads the same in
  // the editor's own list and in a printable summary, whose surrounding
  // markup differs.
  return (
    <span data-rule-part="operand">
      {formatListNodes(
        intl,
        readings,
        (reading, index, dir) => {
          const item = operand.items[index];
          return item === undefined ? (
            reading
          ) : (
            <OperandToken
              value={item.value}
              dir={dir}
              plain={plain}
              markdown={item.authoredLabel}
            />
          );
        },
        { type: operand.listType },
      )}
    </span>
  );
}

export type RulePreviewProps = Readonly<{
  id?: string;
  description: RuleDescription;
  /**
   * `summary` lays a rule out in three aligned columns for a printable
   * protocol summary; `default` reads it as one flowing sentence in the
   * editable list.
   */
  variant?: 'default' | 'summary';
}>;

/**
 * A rule, read back as one sentence.
 *
 * Takes an already-resolved description rather than a rule and a codebook, so
 * the resolution has exactly one implementation (`describeRule`) and the
 * editor's list and a host's printable summary cannot drift apart — which is
 * how the summary's attribute chip previously lost the words saying what kind
 * of attribute it was.
 */
export default function RulePreview({
  id,
  description,
  variant = 'default',
}: RulePreviewProps) {
  const intl = useAppIntl();
  const { entity, attribute, operator, operand, columns } = description;
  const isSummary = variant === 'summary';
  const isEgo = description.target === 'ego';

  // The connecting word and the two things it connects are ONE message, with
  // the entity and the attribute passed in as the markup they are: a node
  // glyph beside its type name, and the attribute's own chip. Written as
  // markup with the word between them, a translator could not move it. A
  // rule about whether the attribute has an answer reads the same way, with
  // its comparison after the attribute: "Person where Age has an answer".
  // A rule about whether a node has been placed in a layout is said whole by
  // its subject: "Person placed in the Home layout".
  const subject =
    attribute !== undefined ? (
      intl.formatMessage(
        ruleSubjectMessage({
          isEgo,
          hasEntity: entity !== undefined && entity.label !== '',
          attributeType: attribute.type,
          operatorId: operator.id,
        }),
        {
          ...(entity === undefined
            ? {}
            : { entity: <RuleEntity key="entity" entity={entity} /> }),
          attribute: <RuleAttribute key="attribute" attribute={attribute} />,
        },
      )
    ) : entity === undefined ? null : (
      <RuleEntity entity={entity} />
    );
  const predicate = <span data-rule-part="operator">{operator.text}</span>;
  const value =
    operand === undefined ? null : (
      <RuleOperand operand={operand} plain={isSummary} />
    );

  if (isSummary) {
    // A three-part rule takes the summary's three columns; a two-part rule has
    // nothing to put in the third and reads better as a run of phrases.
    return columns ? (
      <div
        id={id}
        className="grid w-full grid-cols-[minmax(16rem,2fr)_minmax(8rem,1fr)_minmax(0,2fr)] items-center gap-6"
      >
        <div className="flex min-w-0 items-center gap-3">{subject}</div>
        {predicate}
        {/*
          One cell, however many operands are in it. As direct grid children a
          multi-select rule's tokens — the bare ", " separators included — each
          became a grid item and wrapped the tail of the list under the entity
          column.
        */}
        <div className="min-w-0">{value}</div>
      </div>
    ) : (
      <span id={id}>
        {subject} {predicate} {value}
      </span>
    );
  }

  return (
    <span id={id} className="block w-full min-w-0 leading-[2.5] text-wrap">
      {/*
        A rule about a type alone ("Person exists") is one short phrase, kept
        on one line. A rule about an attribute wraps between its subject and
        its comparison, as a three-part rule does.
      */}
      {value === null && attribute === undefined ? (
        <span data-rule-part="subject" className="inline whitespace-nowrap">
          {subject} {predicate}
        </span>
      ) : (
        <>
          <span data-rule-part="subject" className="inline">
            {subject}
          </span>{' '}
          <span data-rule-part="predicate" className="inline">
            {predicate} {value}
          </span>
        </>
      )}
    </span>
  );
}
