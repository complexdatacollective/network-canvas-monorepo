import { ArrowRight } from 'lucide-react';
import { type RefObject, useEffect, useId, useRef, useState } from 'react';

import { defineMessages, formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Popover, PopoverContent } from '@codaco/fresco-ui/Popover';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  type Codebook,
  isDefaultNodeLabel,
  type Label,
  LABEL_DEFINITION_KEY,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import {
  labelEditing,
  useDefaultNodeLabelWording,
  withDefaultLabel,
} from '../../codebook/labelDraft.ts';
import {
  NodeLabelTextField,
  UseDefaultLabelButton,
} from '../../codebook/LabelSection.tsx';
import { codebookDefinitionProblems } from '../../localization/dynamicAttributeProblems.ts';
import { useLocalizedText } from '../../localization/ProtocolLocalization.tsx';
import { useCodebookDynamicAttributes } from '../../localization/useCodebookDynamicAttributes.ts';
import { protocolColor } from '../../protocolColor.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import type { ValuePopoverProps } from './codebookDefinitionSlot.ts';
import { SavedNote } from './DynamicAttributePopover.tsx';
import { edgeEndNodeTypes } from './edgeEndNodeTypes.ts';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';
import { RemoveFromWordingButton } from './RemoveFromWordingButton.tsx';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.labelPopover.title',
    defaultMessage: 'Label of {type} nodes',
    description:
      'Heading of the settings of a node type’s label, opened from a Label pill in the text of a stage. type is the name of the node type, such as “Person”.',
  },
  defaultBadge: {
    id: 'protocolBuilder.labelPopover.defaultBadge',
    defaultMessage: 'Default label',
    description:
      'Badge beside the heading of the settings of a node type’s label while the node type uses the label that Network Canvas provides.',
  },
  everyNode: {
    id: 'protocolBuilder.labelPopover.everyNode',
    defaultMessage:
      'This is the label of every {type} node. Changes apply everywhere that a {type} node is labeled: on the node, in lists of nodes, and in every stage.',
    description:
      'Note in the settings of a node type’s label, opened from a Label pill in the text of a stage. type is the name of the node type, such as “Person”.',
  },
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

type EntityDefinition = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const nodeTypeOf = (
  codebook: Readonly<Codebook> | undefined,
  type: string,
): EntityDefinition | undefined => {
  const definition: unknown = codebook?.node?.[type];
  return isRecord(definition) ? definition : undefined;
};

/** A node type's colour as a CSS colour, for the dot beside its name. */
const colorOf = (codebook: Readonly<Codebook> | undefined, type: string) => {
  const color = codebook?.node?.[type]?.color;
  return color === undefined ? undefined : protocolColor(color);
};

function TypeDot({ color }: Readonly<{ color: string | undefined }>) {
  return (
    <span
      aria-hidden
      className="bg-outline inline-block size-5 shrink-0 rounded-full"
      style={color === undefined ? undefined : { backgroundColor: color }}
    />
  );
}

/**
 * The popover that a node's Label pill in a stage's text opens: the Label
 * of the node's type, edited as the node type editor edits it
 * (`NodeLabelTextField`), with a note that it is the label of every node of
 * the type, “Use the default label” and “Remove from this wording”. For an
 * end of an edge, whose node can be of any type, it first asks which node
 * type's Label to edit: the types that the protocol's stages connect with
 * the edge type (`edgeEndNodeTypes`), or every node type where none does.
 * Changes are kept with the stage, or written to the codebook outside one,
 * when the popover closes (`useCodebookDynamicAttributes`).
 */
export function LabelPopover({
  anchor,
  open,
  onOpenChange,
  valueName,
  onRemove,
}: ValuePopoverProps) {
  const environment = useDynamicTextEnvironment();
  const parsed = parseDynamicValueName(valueName);
  const role = parsed?.kind === 'label' ? parsed.role : undefined;
  const entity = environment.entities.find(
    (candidate) => candidate.role === role,
  );
  const [chosenType, setChosenType] = useState<string>();
  // Keeps the changes made in the settings, and answers whether the popover
  // may close: it stays open while they cannot be kept.
  const commit = useRef<(() => Promise<boolean>) | null>(null);
  const requestClose = async () => {
    const mayClose = commit.current === null ? true : await commit.current();
    if (mayClose) onOpenChange(false);
  };
  if (role === undefined) return null;
  const nodeType = entity?.type ?? chosenType;
  const title =
    nodeType === undefined ? 'Choose a node type' : 'Label of a node type';

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else void requestClose();
      }}
    >
      <PopoverContent
        anchor={anchor}
        side="bottom"
        align="start"
        // Read only by a screen reader, so English (see `@codaco/app-i18n`);
        // the heading inside names it in the interface's language.
        aria-label={title}
        className="max-h-[80vh] w-[min(36rem,90vw)] overflow-y-auto"
      >
        {nodeType === undefined ? (
          <NodeTypeChoice
            end={role === 'edgeFrom' ? 'first' : 'second'}
            edgeType={
              environment.entities.find(
                (candidate) => candidate.role === 'edge',
              )?.type
            }
            onChoose={setChosenType}
            {...(onRemove !== undefined && {
              onRemove: () => {
                onRemove();
                onOpenChange(false);
              },
            })}
          />
        ) : (
          <LabelSettings
            key={nodeType}
            nodeType={nodeType}
            commit={commit}
            {...(onRemove !== undefined && {
              onRemove: () => {
                onRemove();
                void requestClose();
              },
            })}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

/**
 * The first step for an end of an edge: the node types whose Label can be
 * edited, each with the stages that connect its nodes with the edge type.
 */
function NodeTypeChoice({
  end,
  edgeType,
  onChoose,
  onRemove,
}: Readonly<{
  end: 'first' | 'second';
  edgeType: string | undefined;
  onChoose: (type: string) => void;
  onRemove?: () => void;
}>) {
  const intl = useAppIntl();
  const { codebook, orderedStages } = useProtocolContext();
  const localizedText = useLocalizedText();
  const edgeDefinition: unknown =
    edgeType === undefined ? undefined : codebook.edge?.[edgeType];
  const edgeName =
    isRecord(edgeDefinition) && typeof edgeDefinition.name === 'string'
      ? edgeDefinition.name
      : '';
  const connected =
    edgeType === undefined ? [] : edgeEndNodeTypes(orderedStages, edgeType);
  const stageName = (stageId: string) => {
    const stage = orderedStages.find((candidate) => candidate.id === stageId);
    return stage === undefined ? '' : localizedText(stage.label).text;
  };
  // Every node type, where no stage connects nodes with the edge type.
  const choices =
    connected.length > 0
      ? connected
      : Object.keys(codebook.node ?? {}).map((nodeType) => ({
          nodeType,
          stages: [],
        }));
  return (
    <div data-label-type-choice="">
      <Heading level="h4" margin="none">
        {intl.formatMessage(messages.chooseTitle)}
      </Heading>
      <Paragraph emphasis="muted" className="mt-2">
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

/**
 * The Label of the node type `nodeType`, edited as the node type editor's
 * Label section edits it. Its changes are written when the popover closes.
 */
function LabelSettings({
  nodeType,
  commit: commitRef,
  onRemove,
}: Readonly<{
  nodeType: string;
  /** Given what keeps the changes, for the popover to ask as it closes. */
  commit: RefObject<(() => Promise<boolean>) | null>;
  onRemove?: () => void;
}>) {
  const intl = useAppIntl();
  const headingId = useId();
  const editorId = useId();
  const { codebook } = useProtocolContext();
  const defaultWording = useDefaultNodeLabelWording();
  const { saveLabel } = useCodebookDynamicAttributes();
  // Text that cannot be edited opens the settings to read only.
  const { editable } = useDynamicTextEnvironment();
  const stored = nodeTypeOf(codebook, nodeType) ?? {};
  // The node type as it opened, so that the changes made here are all
  // written together when the popover closes. Only the researcher's own
  // changes are written: `stored` is read again on every render, and a
  // change made elsewhere meanwhile is not one of them.
  const [opened] = useState(stored);
  const [entityDefinition, setEntityDefinition] =
    useState<EntityDefinition>(stored);
  const [refusal, setRefusal] = useState<string>();
  const [valueProblem, setValueProblem] = useState<string>();
  const editing = labelEditing(entityDefinition, defaultWording);
  const typeName = typeof stored.name === 'string' ? stored.name : nodeType;
  const subject = { entity: 'node', type: nodeType } as const;

  // Whether the question of “Use the default label” is open: a press in it
  // is outside the popover, which stays open until it is answered.
  const asking = useRef(false);

  const commit = async (): Promise<boolean> => {
    if (asking.current) return false;
    if (!editable || entityDefinition === opened) return true;
    const problems = codebookDefinitionProblems(
      subject,
      entityDefinition,
    ).filter((problem) => problem.key === LABEL_DEFINITION_KEY);
    // Text with no wording, or with an “If” that has no rules, is said
    // under the editor; wording that shows itself is said by the editor,
    // in the language that has it.
    setValueProblem(
      problems.find((problem) => problem.locale === undefined)?.message,
    );
    if (problems.length > 0) return false;
    const label: Label = isDefaultNodeLabel(entityDefinition)
      ? 'default'
      : editing.text;
    const outcome = await saveLabel(nodeType, label, {
      conditions: isRecord(entityDefinition.conditions)
        ? entityDefinition.conditions
        : {},
      functions: isRecord(entityDefinition.functions)
        ? entityDefinition.functions
        : {},
    });
    if (outcome.status === 'refused') {
      setRefusal(outcome.message);
      return false;
    }
    return true;
  };

  useEffect(() => {
    commitRef.current = commit;
    return () => {
      commitRef.current = null;
    };
  });

  return (
    <>
      <div data-label-popover={nodeType}>
        <div className="flex flex-wrap items-center gap-3">
          <TypeDot color={colorOf(codebook, nodeType)} />
          <Heading id={headingId} level="h4" margin="none">
            {intl.formatMessage(messages.title, { type: typeName })}
          </Heading>
          {editing.isDefault && (
            <Badge tone="success" appearance="outline" size="sm">
              {intl.formatMessage(messages.defaultBadge)}
            </Badge>
          )}
        </div>
        <Alert
          variant="info"
          appearance="soft"
          density="compact"
          className="my-4"
        >
          <AlertDescription>
            {intl.formatMessage(messages.everyNode, { type: typeName })}
          </AlertDescription>
        </Alert>
        <NodeLabelTextField
          id={editorId}
          ariaLabelledBy={headingId}
          type={nodeType}
          codebook={codebook}
          editing={editing}
          disabled={!editable}
          onChange={(update) =>
            setEntityDefinition((current) =>
              update(labelEditing(current, defaultWording)),
            )
          }
        />
        {valueProblem !== undefined && (
          <p className="text-destructive mt-1 text-sm" role="alert">
            {formatMessageError(valueProblem, intl) ?? valueProblem}
          </p>
        )}
        {editable && <SavedNote />}
        {refusal !== undefined && (
          <Alert variant="destructive" appearance="soft" density="compact">
            <AlertDescription>
              {formatMessageError(refusal, intl) ?? refusal}
            </AlertDescription>
          </Alert>
        )}
        <div className="border-outline mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <UseDefaultLabelButton
            typeName={typeName}
            isDefault={editing.isDefault}
            disabled={!editable}
            onUseDefault={() =>
              setEntityDefinition((current) => withDefaultLabel(current))
            }
            onQuestionOpenChange={(open) => {
              asking.current = open;
            }}
          />
          {onRemove !== undefined && (
            <RemoveFromWordingButton onRemove={onRemove} />
          )}
        </div>
      </div>
    </>
  );
}
