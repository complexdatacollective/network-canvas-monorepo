import {
  createContext,
  type ReactNode,
  useContext,
  useId,
  useMemo,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Popover } from '@codaco/fresco-ui/Popover';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { parseDynamicValueName } from '@codaco/protocol-validation';

import {
  type CodebookDefinitionSlot,
  CodebookDefinitionSlotContext,
  type ValuePopoverProps,
} from './codebookDefinitionSlot.ts';
import { definitionPopoverMessages } from './definitionPopoverMessages.ts';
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
 * The wording that a dynamic attribute's or a node type's Label pill opens
 * where only wording is edited (a cell of the translation table): what it
 * belongs to, and the editor of its text in the language being edited,
 * which the host draws and writes (`editor`, given the id of the popover's
 * heading, which names it).
 */
type WordingTarget = Readonly<
  (
    | Readonly<{
        kind: 'dynamicAttribute';
        /** The dynamic attribute's name. */
        name: string;
        entity: 'node' | 'edge' | 'ego';
      }>
    | Readonly<{ kind: 'label' }>
  ) & {
    /** The name of the node or edge type; empty for the participant. */
    typeName: string;
    editor: (labelledBy: string) => ReactNode;
  }
>;

/**
 * The wording that the pill of the value named `valueName` opens, if any,
 * given the entities in context where the text is shown (which say the type
 * of the node whose Label a pill names).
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
 * The popover of a dynamic attribute's or a Label's pill where only its
 * wording is edited: its name and what it belongs to, a note that a change
 * applies wherever it is shown, the editor of its wording, and “Remove from
 * this wording”. The host writes each change as it is made. A Label pill
 * for an end of an edge, whose node can be of any type, first asks which
 * node type's Label to edit (`NodeTypeChoice`), as in the stage editor.
 */
function WordingPopover({
  anchor,
  open,
  onOpenChange,
  valueName,
  onRemove,
}: ValuePopoverProps) {
  const intl = useAppIntl();
  const headingId = useId();
  const { entities } = useDynamicTextEnvironment();
  const { source, nodeTypes } = useContext(WordingSourceContext);
  const [chosenType, setChosenType] = useState<string>();
  const parsed = parseDynamicValueName(valueName);
  const role = parsed?.kind === 'label' ? parsed.role : undefined;
  // The node of a Label pill, whose type is chosen where it is not known.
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
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PillPopoverContent
        anchor={anchor}
        aria-labelledby={headingId}
        className="w-[min(32rem,90vw)]"
      >
        <div data-wording-popover={target.kind}>
          <PillPopoverHeading>
            {target.kind === 'dynamicAttribute' ? (
              <>
                <Heading id={headingId} level="h4" margin="none">
                  {target.name}
                </Heading>
                <Paragraph intent="smallText" emphasis="muted" margin="none">
                  {intl.formatMessage(
                    definitionPopoverMessages.dynamicAttributeOf,
                    { entity: target.entity, type: target.typeName },
                  )}
                </Paragraph>
              </>
            ) : (
              <Heading id={headingId} level="h4" margin="none">
                {intl.formatMessage(definitionPopoverMessages.labelTitle, {
                  type: target.typeName,
                })}
              </Heading>
            )}
          </PillPopoverHeading>
          <Alert
            variant="info"
            appearance="soft"
            density="compact"
            className="mb-4"
          >
            <AlertDescription>
              {target.kind === 'dynamicAttribute'
                ? intl.formatMessage(
                    definitionPopoverMessages.appliesEverywhere,
                  )
                : intl.formatMessage(definitionPopoverMessages.everyNode, {
                    type: target.typeName,
                  })}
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
  LabelPopover: WordingPopover,
  DynamicAttributePopover: WordingPopover,
});

/**
 * Text beneath it whose Label and dynamic attribute pills open their
 * wording (`WordingPopover`), as `source` finds it, rather than the
 * codebook's editors. `nodeTypes` is what the choice of a node type reads,
 * for the Label of an end of an edge. Nothing beneath it creates a dynamic
 * attribute.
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
