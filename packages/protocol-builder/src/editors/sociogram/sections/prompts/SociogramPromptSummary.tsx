import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { RenderMarkdown } from '@codaco/fresco-ui/RenderMarkdown';
import type { VariableType } from '@codaco/protocol-validation';

import { DynamicTextPreview } from '../../../../fields/DynamicTextPreview.tsx';
import { EdgeTypeChip } from '../../../../fields/EdgeTypeChip.tsx';
import { NodeTypeChip } from '../../../../fields/EntityTypePickerField.tsx';
import { asNominationEntries } from '../../../../fields/NominationField.tsx';
import { VariablePill } from '../../../../fields/VariablePill.tsx';
import type { RowPreviewProps } from '../../../../form/rowDialog.tsx';
import { useLocalizedText } from '../../../../localization/ProtocolLocalization.tsx';
import { variableForSubject } from '../../../../protocol-context.ts';
import { codebookLabel } from '../../../../rules/ruleCodebook.ts';
import {
  asNestedIdList,
  asNestedText,
} from '../../../../sections/canvas/rowValues.ts';
import { useStageNodeTypes } from '../../../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../../../state/protocolContext.ts';
import { knownEdgeType } from '../../../dyad-census/sections/useCensusPairs.ts';
import { useEntityTypeNames } from '../../../one-to-many-dyad-census/sections/useEntityTypeNames.ts';
import { HIGHLIGHT_FIELD, TEXT_FIELD } from './SociogramPromptFields.tsx';
import { sociogramPromptMessages as promptMessages } from './sociogramPromptMessages.ts';

const messages = defineMessages({
  nominationsLabel: {
    id: 'protocolBuilder.networkCanvas.promptNominationsLabel',
    defaultMessage: 'Nominates',
    description:
      "Short label shown in the collapsed row of a Nominate nodes prompt in the prompt list of a Sociogram stage in Architect's stage editor. When the stage shows one node type, it comes before the pill of the Boolean attribute that records which nodes the participant nominates. When the stage shows several node types, it comes before a list of lines, each with a node type and the pill of the Boolean attribute that records which nodes of that type the participant nominates. Nominates is a verb, and its subject is the prompt. Use a short verb form that can stand alone as a label. Read by the researcher who designs the protocol.",
  },
  nominationsDescription: {
    id: 'protocolBuilder.networkCanvas.promptNominationsDescription',
    defaultMessage: 'Records nominations in the attribute {attribute}.',
    description:
      "Read by screen readers in the collapsed row of a Nominate nodes prompt in the prompt list of a Sociogram stage in Architect's stage editor, when the stage shows one node type. attribute is the name of the Boolean attribute that records which nodes the participant nominates. The subject of the sentence is the prompt.",
  },
  nominationsForTypeDescription: {
    id: 'protocolBuilder.networkCanvas.promptNominationsForTypeDescription',
    defaultMessage:
      'Records nominations of nodes of type {nodeType} in the attribute {attribute}.',
    description:
      "Read by screen readers in the collapsed row of a Nominate nodes prompt in the prompt list of a Sociogram stage in Architect's stage editor, once for each node type that the participant can nominate, when the stage shows several node types. nodeType is the name of the node type, and attribute is the name of the Boolean attribute that records which nodes of that type the participant nominates. The subject of the sentence is the prompt.",
  },
});

type Nomination = Readonly<{
  type: string;
  attribute: string;
  attributeType: VariableType;
}>;

/**
 * The attribute that a nomination prompt records each node type's nominations
 * in, in the order of the stage's node types. A type that the stage no longer
 * shows, or an attribute that the codebook no longer has, is left out.
 */
function useNominations(item: RowPreviewProps['item']): Nomination[] {
  const protocolContext = useProtocolContext();
  const stageTypes = useStageNodeTypes();
  const entries = asNominationEntries(item[HIGHLIGHT_FIELD]);
  return stageTypes.flatMap((type) => {
    const variableId = entries.find((entry) => entry.type === type)?.variable;
    if (variableId === undefined) return [];
    const variable = variableForSubject(
      protocolContext,
      { entity: 'node', type },
      variableId,
    );
    if (variable === undefined) return [];
    return [
      {
        type,
        attribute: codebookLabel(variable.name, variableId),
        attributeType: variable.type,
      },
    ];
  });
}

/**
 * The edge type that a prompt creates, and the other edge types that it
 * displays. The type that a prompt creates is always displayed, so it is not
 * repeated among the types that the prompt displays. A type that the codebook
 * no longer has is left out.
 */
function usePromptEdges(item: RowPreviewProps['item']) {
  const { codebook } = useProtocolContext();
  const created = knownEdgeType(codebook, asNestedText(item.edges, 'create'));
  const displayed = (asNestedIdList(item.edges, 'display') ?? []).filter(
    (type) => type !== created && knownEdgeType(codebook, type) !== undefined,
  );
  return { created, displayed };
}

// Pills, edge chips and node glyphs are all 2rem tall, and a label is centred
// on that height so that it lines up with the first line of its value.
const PILL_CLASS = 'h-8';
const VALUE_CLASS = 'flex min-w-0 flex-wrap items-start gap-2';

/**
 * One row of the summary's grid: a label in the first column and its value
 * in the second. The visible row is hidden from screen readers, which read
 * the row's sentence instead. A row without a sentence leaves its value to
 * describe itself.
 */
function SummaryRow({
  label,
  description,
  children,
}: Readonly<{ label: string; description?: string; children: ReactNode }>) {
  return (
    <div className="col-span-2 grid grid-cols-subgrid items-start">
      {description !== undefined && (
        <span className="sr-only">{description}</span>
      )}
      <span aria-hidden="true" className="flex min-h-8 items-center">
        <span className="text-current/70">{label}</span>
      </span>
      {children}
    </div>
  );
}

/**
 * The attributes that a nomination prompt records nominations in, drawn as
 * their pills. On a stage that shows several node types, each pill is on its
 * own line, after the node type whose nominations it records.
 */
function NominationRows({
  nominations,
  severalTypes,
}: Readonly<{ nominations: Nomination[]; severalTypes: boolean }>) {
  const intl = useAppIntl();
  const names = useEntityTypeNames();
  const [only] = nominations;
  if (only === undefined) return null;
  const label = intl.formatMessage(messages.nominationsLabel);

  if (!severalTypes) {
    return (
      <SummaryRow
        label={label}
        description={intl.formatMessage(messages.nominationsDescription, {
          attribute: only.attribute,
        })}
      >
        <span aria-hidden="true" className={VALUE_CLASS}>
          <VariablePill
            name={only.attribute}
            kind={only.attributeType}
            size="md"
            className={PILL_CLASS}
          />
        </span>
      </SummaryRow>
    );
  }

  return (
    <SummaryRow label={label}>
      <div className="grid min-w-0 grid-cols-[auto_auto_auto_minmax(0,1fr)] items-center gap-2">
        {nominations.map((nomination) => (
          <div
            key={nomination.type}
            className="col-span-4 grid grid-cols-subgrid items-center"
            data-nomination-type={nomination.type}
          >
            <span className="sr-only">
              {intl.formatMessage(messages.nominationsForTypeDescription, {
                nodeType: names.nodeType(nomination.type),
                attribute: nomination.attribute,
              })}
            </span>
            <span aria-hidden="true" className="flex shrink-0">
              <NodeTypeChip typeId={nomination.type} size="xxs" glyph />
            </span>
            {/* The researcher's name for the type reads in its own direction. */}
            <span aria-hidden="true" dir="auto" className="text-match-parent">
              {names.nodeType(nomination.type)}
            </span>
            <ArrowRight
              aria-hidden="true"
              className="size-4 shrink-0 text-current/70 rtl:-scale-x-100"
            />
            <span aria-hidden="true" className="flex min-w-0">
              <VariablePill
                name={nomination.attribute}
                kind={nomination.attributeType}
                size="md"
                className={PILL_CLASS}
              />
            </span>
          </div>
        ))}
      </div>
    </SummaryRow>
  );
}

/**
 * How one sociogram prompt reads in the list when its dialog is closed: its
 * text, then one grid of what the prompt does, with a label in the first
 * column and the edge types that it creates and displays, or the attributes
 * that it records nominations in, in the second.
 *
 * The text goes through the markdown renderer, because it was WRITTEN through
 * the markdown editor: a researcher who emphasised a word in the dialog would
 * otherwise meet their own asterisks in the list, and the prompt lists of
 * every other interface render the same text the same way.
 */
export function SociogramPromptSummary({ item }: RowPreviewProps) {
  const intl = useAppIntl();
  const localize = useLocalizedText();
  const names = useEntityTypeNames();
  const severalTypes = useStageNodeTypes().length > 1;
  const { created, displayed } = usePromptEdges(item);
  const nominations = useNominations(item);
  const text = localize(item[TEXT_FIELD]);
  const hasRows =
    created !== undefined || displayed.length > 0 || nominations.length > 0;
  const displays = {
    count: displayed.length,
    edgeTypes: intl.formatList(displayed.map(names.edgeType)),
  };

  return (
    <>
      {text.text === '' ? (
        <RenderMarkdown render={<div />}>
          {intl.formatMessage(promptMessages.promptEmptyPreview)}
        </RenderMarkdown>
      ) : (
        <DynamicTextPreview value={item[TEXT_FIELD]} />
      )}
      {hasRows && (
        <div className="mt-2 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          {created !== undefined && (
            <SummaryRow
              label={intl.formatMessage(promptMessages.promptCreatesLabel)}
              description={intl.formatMessage(
                promptMessages.promptCreatesDescription,
                { edgeType: names.edgeType(created) },
              )}
            >
              <span aria-hidden="true" className={VALUE_CLASS}>
                <EdgeTypeChip typeId={created} size="sm" />
              </span>
            </SummaryRow>
          )}
          {displayed.length > 0 && (
            <SummaryRow
              label={intl.formatMessage(
                created === undefined
                  ? promptMessages.promptDisplaysLabel
                  : promptMessages.promptAlsoDisplaysLabel,
              )}
              description={intl.formatMessage(
                created === undefined
                  ? promptMessages.promptDisplaysDescription
                  : promptMessages.promptAlsoDisplaysDescription,
                displays,
              )}
            >
              <span aria-hidden="true" className={VALUE_CLASS}>
                {displayed.map((type) => (
                  <EdgeTypeChip key={type} typeId={type} size="sm" />
                ))}
              </span>
            </SummaryRow>
          )}
          <NominationRows
            nominations={nominations}
            severalTypes={severalTypes}
          />
        </div>
      )}
    </>
  );
}
