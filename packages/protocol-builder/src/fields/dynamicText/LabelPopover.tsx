import { type RefObject, useEffect, useId, useRef, useState } from 'react';

import { defineMessages, formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Popover } from '@codaco/fresco-ui/Popover';
import Heading from '@codaco/fresco-ui/typography/Heading';
import {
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
import { useProtocolContext } from '../../state/protocolContext.ts';
import type { ValuePopoverProps } from './codebookDefinitionSlot.ts';
import { definitionPopoverMessages } from './definitionPopoverMessages.ts';
import { SavedNote } from './DynamicAttributePopover.tsx';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';
import {
  colorOf,
  NodeTypeChoice,
  type NodeTypeChoiceSource,
  nodeTypeOf,
  TypeDot,
} from './NodeTypeChoice.tsx';
import {
  PillPopoverContent,
  PillPopoverHeading,
} from './PillPopoverContent.tsx';
import { RemoveFromWordingButton } from './RemoveFromWordingButton.tsx';

const messages = defineMessages({
  defaultBadge: {
    id: 'protocolBuilder.labelPopover.defaultBadge',
    defaultMessage: 'Default label',
    description:
      'Badge beside the heading of the settings of a node type’s label while the node type uses the label that Network Canvas provides.',
  },
});

type EntityDefinition = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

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
  const { codebook, orderedStages } = useProtocolContext();
  const localizedText = useLocalizedText();
  const choiceSource: NodeTypeChoiceSource = {
    codebook,
    stages: orderedStages,
    stageName: (stageId) => {
      const stage = orderedStages.find((candidate) => candidate.id === stageId);
      return stage === undefined ? '' : localizedText(stage.label).text;
    },
  };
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
      <PillPopoverContent
        anchor={anchor}
        // Read only by a screen reader, so English (see `@codaco/app-i18n`);
        // the heading inside names it in the interface's language.
        aria-label={title}
        className="w-[min(36rem,90vw)]"
      >
        {nodeType === undefined ? (
          <NodeTypeChoice
            end={role === 'edgeFrom' ? 'first' : 'second'}
            source={choiceSource}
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
      </PillPopoverContent>
    </Popover>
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
        <PillPopoverHeading>
          <div className="flex flex-wrap items-center gap-3">
            <TypeDot color={colorOf(codebook, nodeType)} />
            <Heading id={headingId} level="h4" margin="none">
              {intl.formatMessage(definitionPopoverMessages.labelTitle, {
                type: typeName,
              })}
            </Heading>
            {editing.isDefault && (
              <Badge tone="success" appearance="outline" size="sm">
                {intl.formatMessage(messages.defaultBadge)}
              </Badge>
            )}
          </div>
        </PillPopoverHeading>
        <Alert
          variant="info"
          appearance="soft"
          density="compact"
          className="mb-4"
        >
          <AlertDescription>
            {intl.formatMessage(definitionPopoverMessages.everyNode, {
              type: typeName,
            })}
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
