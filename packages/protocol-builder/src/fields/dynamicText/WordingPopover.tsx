import {
  createContext,
  type ReactNode,
  useContext,
  useId,
  useMemo,
  useState,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Popover } from '@codaco/fresco-ui/Popover';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { parseDynamicValueName } from '@codaco/protocol-validation';

import {
  type CodebookDefinitionSlot,
  CodebookDefinitionSlotContext,
  type ValueEditorProps,
} from './codebookDefinitionSlot.ts';
import {
  type EditorEntity,
  useDynamicTextEnvironment,
} from './editorEnvironment.ts';
import {
  NodeTypeChoice,
  type NodeTypeChoiceSource,
} from './NodeTypeChoice.tsx';
import {
  PillPopoverContent,
  PillPopoverHeading,
} from './PillPopoverContent.tsx';
import { RemoveFromWordingButton } from './RemoveFromWordingButton.tsx';

/**
 * What the editors that a node's Label pill opens say about the Label: this
 * popover, in the translation table, and `LabelDialog` everywhere else.
 */
export const labelWordingMessages = defineMessages({
  labelTitle: {
    id: 'protocolBuilder.labelPopover.title',
    defaultMessage: 'Label of {type} nodes',
    description:
      'Heading of the settings of a node type’s label, which open when the researcher selects a label pill in a text editor. type is the name of the node type, such as “Person”.',
  },
  everyNode: {
    id: 'protocolBuilder.labelPopover.everyNode',
    defaultMessage:
      'This is the label of every {type} node. Changes apply everywhere that a {type} node is labeled: on the node, in lists of nodes, and in every stage.',
    description:
      'Note in the settings of a node type’s label, which open when the researcher selects a label pill in a text editor. type is the name of the node type, such as “Person”.',
  },
});

/**
 * The wording that a node's Label pill opens where only wording is edited (a
 * cell of the translation table): the name of the node type, and the editor of
 * its Label in the language being edited, which the host draws and writes
 * (`editor`, given the id of the popover's heading, which names it).
 */
type WordingTarget = Readonly<{
  typeName: string;
  editor: (labelledBy: string) => ReactNode;
}>;

/**
 * The wording that the pill of the Label named `valueName` opens, if any,
 * given the entities in context where the text is shown (which say the type
 * of the node whose Label the pill names).
 */
export type WordingSource = (
  valueName: string,
  entities: readonly EditorEntity[],
) => WordingTarget | undefined;

type WordingSlotValue = Readonly<{
  source: WordingSource;
  /** What the choice of a node type reads, for a Label of an edge's end. */
  nodeTypes: NodeTypeChoiceSource;
}>;

const WordingSourceContext = createContext<WordingSlotValue>({
  source: () => undefined,
  nodeTypes: { codebook: undefined, stages: [], stageName: () => '' },
});

/**
 * The popover of a Label's pill where only its wording is edited: the node
 * type that it belongs to, a note that a change applies wherever it is shown,
 * the editor of its wording, and “Remove from this wording”. The host writes
 * each change as it is made. A pill for an end of an edge, whose node can be
 * of any type, first asks which node type's Label to edit (`NodeTypeChoice`),
 * as `LabelDialog` does.
 */
function WordingPopover({
  anchor,
  open,
  onOpenChange,
  valueName,
  onRemove,
}: ValueEditorProps) {
  const intl = useAppIntl();
  const headingId = useId();
  const { entities } = useDynamicTextEnvironment();
  const { source, nodeTypes } = useContext(WordingSourceContext);
  const [chosenType, setChosenType] = useState<string>();
  const parsed = parseDynamicValueName(valueName);
  const role = parsed?.kind === 'label' ? parsed.role : undefined;
  // The node of the pill, whose type is chosen where it is not known.
  const node = entities.find((entity) => entity.role === role);
  const choosing =
    node !== undefined && node.type === undefined && chosenType === undefined;
  const known =
    chosenType === undefined
      ? entities
      : entities.map((entity) =>
          entity.role === role ? { ...entity, type: chosenType } : entity,
        );
  const target = choosing ? undefined : source(valueName, known);
  const remove =
    onRemove === undefined
      ? undefined
      : () => {
          onRemove();
          onOpenChange(false);
        };
  if (choosing) {
    return (
      <Popover open={open} onOpenChange={onOpenChange}>
        <PillPopoverContent
          anchor={anchor}
          // Read only by a screen reader, so English (see `@codaco/app-i18n`);
          // the heading inside asks the question in the interface's language.
          aria-label="Choose a node type"
          className="w-[min(32rem,90vw)]"
        >
          <NodeTypeChoice
            end={role === 'edgeFrom' ? 'first' : 'second'}
            edgeType={entities.find((entity) => entity.role === 'edge')?.type}
            source={nodeTypes}
            onChoose={setChosenType}
            {...(remove !== undefined && { onRemove: remove })}
          />
        </PillPopoverContent>
      </Popover>
    );
  }
  if (target === undefined) return null;
  const type = target.typeName;
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PillPopoverContent
        anchor={anchor}
        aria-labelledby={headingId}
        className="w-[min(32rem,90vw)]"
      >
        <div data-wording-popover="label">
          <PillPopoverHeading>
            <Heading id={headingId} level="h4" margin="none">
              {intl.formatMessage(labelWordingMessages.labelTitle, { type })}
            </Heading>
          </PillPopoverHeading>
          <Alert variant="info" className="mb-4">
            <AlertDescription>
              {intl.formatMessage(labelWordingMessages.everyNode, { type })}
            </AlertDescription>
          </Alert>
          {target.editor(headingId)}
          {remove !== undefined && (
            <div className="border-outline mt-4 flex justify-end border-t pt-3">
              <RemoveFromWordingButton onRemove={remove} />
            </div>
          )}
        </div>
      </PillPopoverContent>
    </Popover>
  );
}

const WORDING_SLOT: CodebookDefinitionSlot = Object.freeze({
  LabelEditor: WordingPopover,
});

/**
 * Text beneath it whose Label pills open the wording of the Label
 * (`WordingPopover`), as `source` finds it, rather than the codebook's editor.
 * `nodeTypes` is what the choice of a node type reads, for the Label of an end
 * of an edge. The pill of a dynamic attribute opens nothing beneath it, and
 * nothing beneath it creates one.
 */
export function WordingSlot({
  source,
  nodeTypes,
  children,
}: Readonly<{
  source: WordingSource;
  nodeTypes: NodeTypeChoiceSource;
  children?: ReactNode;
}>) {
  const value = useMemo(() => ({ source, nodeTypes }), [source, nodeTypes]);
  return (
    <WordingSourceContext value={value}>
      <CodebookDefinitionSlotContext value={WORDING_SLOT}>
        {children}
      </CodebookDefinitionSlotContext>
    </WordingSourceContext>
  );
}
