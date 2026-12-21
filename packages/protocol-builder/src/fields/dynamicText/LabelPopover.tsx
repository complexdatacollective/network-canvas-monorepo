import {
  type RefObject,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import { formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Popover } from '@codaco/fresco-ui/Popover';
import Heading from '@codaco/fresco-ui/typography/Heading';
import {
  codebookTextOf,
  LABEL_DEFINITION_KEY,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import { codebookDefinitionProblems } from '../../localization/dynamicAttributeProblems.ts';
import { useCodebookDynamicAttributes } from '../../localization/useCodebookDynamicAttributes.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import type { ValuePopoverProps } from './codebookDefinitionSlot.ts';
import { CodebookTextField } from './CodebookTextField.tsx';
import { definitionPopoverMessages } from './definitionPopoverMessages.ts';
import { withTextDefinitions } from './DynamicAttributeDialog.tsx';
import { SavedNote } from './DynamicAttributePopover.tsx';
import {
  type TextDefinitions,
  useDynamicTextEnvironment,
} from './editorEnvironment.ts';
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

type EntityDefinition = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The popover that a node's Label pill in a stage's text opens: the Label
 * of the node's type, edited as the node type editor's Dynamic attributes
 * section edits it, with a note that it is the label of every node of the
 * type, and “Remove from this wording”. For an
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
  const choiceSource: NodeTypeChoiceSource = {
    codebook,
    stages: orderedStages,
    stageName: (stageId) => {
      const stage = orderedStages.find((candidate) => candidate.id === stageId);
      return stage === undefined ? '' : stage.label;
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
 * Dynamic attributes section edits it. Its changes are written when the
 * popover closes.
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
  const text = codebookTextOf(entityDefinition.label);
  const typeName = typeof stored.name === 'string' ? stored.name : nodeType;
  const subject = useMemo(
    () => ({ entity: 'node', type: nodeType }) as const,
    [nodeType],
  );

  const commit = async (): Promise<boolean> => {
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
    const outcome = await saveLabel(nodeType, text, {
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
          </div>
        </PillPopoverHeading>
        <Alert variant="info" className="mb-4">
          <AlertDescription>
            {intl.formatMessage(definitionPopoverMessages.everyNode, {
              type: typeName,
            })}
          </AlertDescription>
        </Alert>
        <CodebookTextField
          id={editorId}
          name="label"
          ariaLabelledBy={headingId}
          placeholder={intl.formatMessage(
            definitionPopoverMessages.labelPlaceholder,
          )}
          disabled={!editable}
          subject={subject}
          definitionKey={LABEL_DEFINITION_KEY}
          entityDefinition={entityDefinition}
          codebook={codebook}
          text={text}
          onTextChange={(next) =>
            setEntityDefinition((current) => ({ ...current, label: next }))
          }
          onDefinitionsChange={(
            update: (current: TextDefinitions) => TextDefinitions,
          ) =>
            setEntityDefinition((current) =>
              withTextDefinitions(current, update),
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
          <Alert variant="destructive">
            <AlertDescription>
              {formatMessageError(refusal, intl) ?? refusal}
            </AlertDescription>
          </Alert>
        )}
        {onRemove !== undefined && (
          <div className="border-outline mt-4 flex flex-wrap items-center justify-end gap-3 border-t pt-3">
            <RemoveFromWordingButton onRemove={onRemove} />
          </div>
        )}
      </div>
    </>
  );
}
