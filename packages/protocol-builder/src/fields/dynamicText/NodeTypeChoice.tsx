import { ArrowRight } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { Codebook } from '@codaco/protocol-validation';

import { protocolColor } from '../../protocolColor.ts';
import { edgeEndNodeTypes } from './edgeEndNodeTypes.ts';
import { PillPopoverHeading } from './PillPopoverContent.tsx';
import { RemoveFromWordingButton } from './RemoveFromWordingButton.tsx';

const messages = defineMessages({
  chooseTitle: {
    id: 'protocolBuilder.labelPopover.chooseTitle',
    defaultMessage: 'Which node type’s label do you want to edit?',
    description:
      'Heading of the first step of the settings that the Label pill of one end of an edge opens. The ends of an edge can be nodes of several types, so the researcher first chooses which node type’s label to edit.',
  },
  chooseDescription: {
    id: 'protocolBuilder.labelPopover.chooseDescription',
    defaultMessage:
      '{end, select, first {The first node of a {edge} edge can be a node of any of these types. Changes apply to every node of the type that you choose.} other {The second node of a {edge} edge can be a node of any of these types. Changes apply to every node of the type that you choose.}}',
    description:
      'Explains the choice of a node type, in the settings that the Label pill of one end of an edge opens. end is first or second; edge is the name of the edge type, such as “Knows”.',
  },
  connectedOn: {
    id: 'protocolBuilder.labelPopover.connectedOn',
    defaultMessage:
      '{count, plural, one {Connected by {edge} edges on the stage {stages}} other {Connected by {edge} edges on the stages {stages}}}',
    description:
      'Second line of a node type in the choice of which node type’s label to edit, saying where the protocol connects nodes of that type with the edge type. edge is the name of the edge type, such as “Knows”; stages is the names of the stages, each in quotation marks, such as “Who knows whom” and “Family and friends”; count is how many stages there are.',
  },
  quotedStage: {
    id: 'protocolBuilder.labelPopover.quotedStage',
    defaultMessage: '“{name}”',
    description:
      'The name of a stage in quotation marks, in the list of stages that connect nodes of a type with an edge type. Use the quotation marks of your language.',
  },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The definition of the node type `type`, if the codebook has it. */
export const nodeTypeOf = (
  codebook: Readonly<Codebook> | undefined,
  type: string,
): Readonly<Record<string, unknown>> | undefined => {
  const definition: unknown = codebook?.node?.[type];
  return isRecord(definition) ? definition : undefined;
};

/** A node type's colour as a CSS colour, for the dot beside its name. */
export const colorOf = (
  codebook: Readonly<Codebook> | undefined,
  type: string,
) => {
  const color = codebook?.node?.[type]?.color;
  return color === undefined ? undefined : protocolColor(color);
};

export function TypeDot({ color }: Readonly<{ color: string | undefined }>) {
  return (
    <span
      aria-hidden
      className="bg-outline inline-block size-5 shrink-0 rounded-full"
      style={color === undefined ? undefined : { backgroundColor: color }}
    />
  );
}

/**
 * What the choice of a node type reads: the codebook, the protocol's stages
 * in the order of the interview, and the name of a stage, by its id.
 */
export type NodeTypeChoiceSource = Readonly<{
  codebook: Readonly<Codebook> | undefined;
  stages: readonly unknown[];
  stageName: (stageId: string) => string;
}>;

/**
 * The first step of a Label pill for an end of an edge, whose node can be of
 * any type: the node types whose Label can be edited, each with the stages
 * that connect its nodes with the edge type at that end
 * (`edgeEndNodeTypes`), or every node type where no stage does. The stage editor's Label popover and the
 * translation table's wording popover both ask it.
 */
export function NodeTypeChoice({
  end,
  edgeType,
  source,
  onChoose,
  onRemove,
}: Readonly<{
  end: 'first' | 'second';
  edgeType: string | undefined;
  source: NodeTypeChoiceSource;
  onChoose: (type: string) => void;
  onRemove?: () => void;
}>) {
  const intl = useAppIntl();
  const { codebook, stages: orderedStages, stageName } = source;
  const edgeDefinition: unknown =
    edgeType === undefined ? undefined : codebook?.edge?.[edgeType];
  const edgeName =
    isRecord(edgeDefinition) && typeof edgeDefinition.name === 'string'
      ? edgeDefinition.name
      : '';
  const connected =
    edgeType === undefined || codebook === undefined
      ? []
      : edgeEndNodeTypes(orderedStages, edgeType, end, codebook);
  // Every node type, where no stage connects nodes with the edge type.
  const choices =
    connected.length > 0
      ? connected
      : Object.keys(codebook?.node ?? {}).map((nodeType) => ({
          nodeType,
          stages: [],
        }));
  return (
    <div data-label-type-choice="">
      <PillPopoverHeading>
        <Heading level="h4" margin="none">
          {intl.formatMessage(messages.chooseTitle)}
        </Heading>
      </PillPopoverHeading>
      <Paragraph emphasis="muted">
        {intl.formatMessage(messages.chooseDescription, {
          end,
          edge: edgeName,
        })}
      </Paragraph>
      <ul className="mb-4">
        {choices.map(({ nodeType, stages }) => {
          const definition = nodeTypeOf(codebook, nodeType);
          const name =
            typeof definition?.name === 'string' ? definition.name : nodeType;
          return (
            <li key={nodeType} className="mb-2 last:mb-0">
              <button
                type="button"
                className="focusable hover:bg-surface-2 border-outline flex w-full cursor-pointer items-center gap-4 rounded border px-4 py-3 text-start"
                onClick={() => onChoose(nodeType)}
              >
                <TypeDot color={colorOf(codebook, nodeType)} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{name}</span>
                  {stages.length > 0 && (
                    <span className="block text-sm text-current/70">
                      {intl.formatMessage(messages.connectedOn, {
                        count: stages.length,
                        edge: edgeName,
                        stages: intl.formatList(
                          stages.map((stageId) =>
                            intl.formatMessage(messages.quotedStage, {
                              name: stageName(stageId),
                            }),
                          ),
                          { type: 'conjunction' },
                        ),
                      })}
                    </span>
                  )}
                </span>
                <ArrowRight
                  aria-hidden
                  className="size-5 shrink-0 rtl:-scale-x-100"
                />
              </button>
            </li>
          );
        })}
      </ul>
      {onRemove !== undefined && (
        <div className="border-outline flex justify-end border-t pt-3">
          <RemoveFromWordingButton onRemove={onRemove} />
        </div>
      )}
    </div>
  );
}
