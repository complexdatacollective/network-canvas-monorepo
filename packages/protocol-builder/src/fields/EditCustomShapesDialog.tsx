import { Trash2 } from 'lucide-react';
import { createContext, useContext, useId, useMemo, useState } from 'react';

import { defineMessages, formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import Dialog, { type DialogProps } from '@codaco/fresco-ui/dialogs/Dialog';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import ArrayField, {
  type ArrayFieldEditorProps,
  type ArrayFieldItemProps,
} from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import Node, {
  isNodeColorSequence,
  type NodeColorSequence,
} from '@codaco/fresco-ui/Node';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import {
  type CustomNodeShape,
  resolveNodeShapeReference,
} from '@codaco/protocol-validation';

import {
  customShapeReference,
  type CustomShapes,
  type CustomShapeUsage,
  newCustomShapeId,
  shapeAssetIds,
  shapeNameIssue,
} from '../codebook/customShapes.ts';
import { renderCustomShapesDocsLink } from '../codebook/customShapesDocsLink.tsx';
import { useNodeShapeSvgs } from '../codebook/useNodeShapeSvgs.ts';
import AddCustomShapeDialog from './AddCustomShapeDialog.tsx';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.editCustomShapes.title',
    defaultMessage: 'Edit custom shapes',
    description:
      'Title of the dialog that lists the custom node shapes of one node type, where they can be renamed, deleted or added. A custom shape is an SVG image the researcher added to draw nodes of one node type.',
  },
  description: {
    id: 'protocolBuilder.editCustomShapes.description',
    defaultMessage:
      'Rename or delete the custom shapes for this node type. To learn how to design an SVG file for a custom shape, see <link>Using Custom Node Shapes</link> in the documentation.',
    description:
      'Description under the title of the dialog that lists the custom node shapes of one node type. The text inside the link tags is the title of a documentation page and opens it. SVG is a file format name and is not translated.',
  },
  add: {
    id: 'protocolBuilder.editCustomShapes.add',
    defaultMessage: 'Add custom shape',
    description:
      'Button below the list of custom node shapes that opens the dialog for adding another one.',
  },
  empty: {
    id: 'protocolBuilder.editCustomShapes.empty',
    defaultMessage: 'This node type has no custom shapes.',
    description:
      'Shown in place of the list of custom node shapes when the researcher has deleted all of them.',
  },
  done: {
    id: 'protocolBuilder.editCustomShapes.done',
    defaultMessage: 'Done',
    description:
      'Button that closes the dialog listing the custom node shapes. The changes are part of the node type, and are saved with it.',
  },
  inUse: {
    id: 'protocolBuilder.editCustomShapes.inUse',
    defaultMessage:
      '{usage, select, default {This shape is the default shape. To delete it, choose another default shape.} mapping {This shape is used in the shape mapping. To delete it, choose other shapes there.} other {This shape is the default shape and is used in the shape mapping. To delete it, choose other shapes in both places.}}',
    description:
      'Tooltip on the disabled delete button of a custom node shape that cannot be deleted because the node type uses it. usage says where: as the default shape, in the mapping from an attribute to shapes, or both.',
  },
  confirmTitle: {
    id: 'protocolBuilder.editCustomShapes.confirmTitle',
    defaultMessage: 'Delete this shape?',
    description:
      'Title of the confirmation shown before a custom node shape is deleted.',
  },
  confirmDescription: {
    id: 'protocolBuilder.editCustomShapes.confirmDescription',
    defaultMessage:
      'The shape ‘{name}’ will be deleted. The SVG image will also be deleted from the resources of this protocol, unless it is used elsewhere.',
    description:
      'Body of the confirmation shown before a custom node shape is deleted. name is the shape’s name. SVG is a file format name and is not translated.',
  },
  confirmAction: {
    id: 'protocolBuilder.editCustomShapes.confirmAction',
    defaultMessage: 'Delete shape',
    description:
      'Confirm button of the confirmation shown before a custom node shape is deleted.',
  },
});

type ShapeItem = { id: string; name: string; asset: string };

type ShapeListContextValue = Readonly<{
  shapes: CustomShapes;
  color: NodeColorSequence;
  shapeSvgs: Readonly<Record<string, string>>;
  usage: Readonly<Record<string, CustomShapeUsage>>;
  onAdded: (shape: CustomNodeShape, imported: boolean) => void;
  onExisting: (shapeId: string) => void;
}>;

const ShapeListContext = createContext<ShapeListContextValue | undefined>(
  undefined,
);

function useShapeList(): ShapeListContextValue {
  const context = useContext(ShapeListContext);
  if (context === undefined) {
    throw new Error('a custom shape row was rendered outside its list');
  }
  return context;
}

const toItems = (shapes: CustomShapes): ShapeItem[] =>
  Object.entries(shapes).map(([id, shape]) => ({ id, ...shape }));

const toShapes = (items: readonly ShapeItem[]): CustomShapes =>
  Object.fromEntries(
    items.map(({ id, name, asset }): [string, CustomNodeShape] => [
      id,
      { name, asset },
    ]),
  );

/** Read only by a screen reader, so English in every language. */
const deleteUnavailable: Record<CustomShapeUsage, string> = {
  default:
    'This shape is the default shape, so it cannot be deleted. Choose another default shape first.',
  mapping:
    'This shape is used in the shape mapping, so it cannot be deleted. Choose other shapes there first.',
  defaultAndMapping:
    'This shape is the default shape and is used in the shape mapping, so it cannot be deleted. Choose other shapes in both places first.',
};

/**
 * One shape: its picture, its name in a field that saves each valid change at
 * once, and delete.
 */
function ShapeRow({
  item,
  onUpdate,
  onDelete,
  deleteTriggerRef,
  getAddTrigger,
}: ArrayFieldItemProps<ShapeItem>) {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  const { shapes, color, shapeSvgs, usage } = useShapeList();
  const issueId = useId();
  const reasonId = useId();
  const [draftName, setDraftName] = useState(item.name ?? '');
  const [nameBeforeEdit, setNameBeforeEdit] = useState(item.name ?? '');
  const [issue, setIssue] = useState<string | undefined>(undefined);

  const { id, name, asset } = item;
  if (id === undefined || name === undefined || asset === undefined) {
    return null;
  }
  const shapeUsage = usage[id];

  // Each valid name is saved as it is typed, so a rename that ends on an
  // invalid name would otherwise leave its last valid prefix saved.
  const handleNameChange = (next: string | undefined) => {
    const nextName = next ?? '';
    setDraftName(nextName);
    const nextIssue = shapeNameIssue(nextName, shapes, id);
    setIssue(nextIssue);
    if (nextIssue === undefined) {
      onUpdate?.({ name: nextName.trim() });
    } else if (name !== nameBeforeEdit) {
      onUpdate?.({ name: nameBeforeEdit });
    }
  };

  const handleNameBlur = () => {
    if (issue === undefined) return;
    setDraftName(nameBeforeEdit);
    setIssue(undefined);
  };

  const requestDelete = () => {
    if (shapeUsage !== undefined) return;
    void confirm({
      title: intl.formatMessage(messages.confirmTitle),
      description: intl.formatMessage(messages.confirmDescription, {
        name: name.trim(),
      }),
      confirmLabel: intl.formatMessage(messages.confirmAction),
      intent: 'destructive',
      onConfirm: () => onDelete?.(),
      finalFocus: getAddTrigger,
    });
  };

  const deleteButton = (
    <IconButton
      ref={deleteTriggerRef}
      icon={<Trash2 aria-hidden="true" />}
      color="destructive"
      aria-disabled={shapeUsage === undefined ? undefined : 'true'}
      onClick={requestDelete}
      aria-label={`Delete shape ${name.trim()}`}
      aria-describedby={shapeUsage === undefined ? undefined : reasonId}
    />
  );

  return (
    <div className="flex items-center gap-4">
      <Node
        presentational
        shape={resolveNodeShapeReference(
          customShapeReference(id),
          shapes,
          shapeSvgs,
        )}
        color={color}
        label=""
        size="xs"
        className="shrink-0"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <InputField
          className="min-w-0"
          value={draftName}
          onChange={handleNameChange}
          onFocus={() => setNameBeforeEdit(name)}
          onBlur={handleNameBlur}
          onKeyDown={(event) => {
            // Keeps Enter from submitting the node type editor behind the dialog.
            if (event.key === 'Enter') event.preventDefault();
          }}
          aria-label="Shape name"
          aria-invalid={issue !== undefined}
          aria-describedby={issue === undefined ? undefined : issueId}
          disabled={onUpdate === undefined}
          required
        />
        {issue !== undefined && (
          <p id={issueId} className="text-destructive-ink text-sm">
            {formatMessageError(issue, intl) ?? issue}
          </p>
        )}
      </div>
      {onDelete !== undefined &&
        (shapeUsage === undefined ? (
          deleteButton
        ) : (
          <>
            <Tooltip>
              <TooltipTrigger render={deleteButton} />
              <TooltipContent>
                {intl.formatMessage(messages.inUse, { usage: shapeUsage })}
              </TooltipContent>
            </Tooltip>
            <span id={reasonId} className="sr-only" lang="en">
              {deleteUnavailable[shapeUsage]}
            </span>
          </>
        ))}
    </div>
  );
}

/** The add dialog, as the list's editor for a new row. */
function AddShapeEditor({
  isNewItem,
  item,
  onSave,
  onCancel,
  getEditorTrigger,
}: ArrayFieldEditorProps<ShapeItem>) {
  const { shapes, color, onAdded, onExisting } = useShapeList();

  return (
    <AddCustomShapeDialog
      open={isNewItem && item !== undefined}
      shapes={shapes}
      nodeColor={color}
      disabled={onSave === undefined}
      onAdd={(shape, imported) => {
        onAdded(shape, imported);
        onSave?.({ id: newCustomShapeId(shapes), ...shape });
      }}
      onExisting={(shapeId) => {
        onExisting(shapeId);
        onCancel();
      }}
      onClose={onCancel}
      finalFocus={getEditorTrigger}
    />
  );
}

export type EditCustomShapesDialogProps = Readonly<{
  open: boolean;
  shapes: CustomShapes;
  nodeColor?: string;
  /** Where each shape is used; a shape in use cannot be deleted. */
  usage: Readonly<Record<string, CustomShapeUsage>>;
  disabled?: boolean;
  onChange: (shapes: CustomShapes) => void;
  /** Called with the image of each deleted shape that no other shape uses. */
  onImageReleased: (asset: string) => void;
  /** Called when a shape is added, with whether its image was imported. */
  onAdded: (shape: CustomNodeShape, imported: boolean) => void;
  /** Called when the image chosen to add already draws one of the shapes. */
  onExisting: (shapeId: string) => void;
  onClose: () => void;
  finalFocus?: DialogProps['finalFocus'];
}>;

/**
 * Lists a node type's custom shapes, to rename or delete them or add another.
 * Every change goes straight into the node type's draft, so it is kept or
 * discarded with the rest of the node type.
 */
export default function EditCustomShapesDialog({
  open,
  shapes,
  nodeColor = 'node-color-seq-1',
  usage,
  disabled = false,
  onChange,
  onImageReleased,
  onAdded,
  onExisting,
  onClose,
  finalFocus,
}: EditCustomShapesDialogProps) {
  const intl = useAppIntl();
  const shapeSvgs = useNodeShapeSvgs(shapeAssetIds(shapes));
  const color = isNodeColorSequence(nodeColor) ? nodeColor : 'node-color-seq-1';
  const items = useMemo(() => toItems(shapes), [shapes]);

  const context = useMemo<ShapeListContextValue>(
    () => ({ shapes, color, shapeSvgs, usage, onAdded, onExisting }),
    [shapes, color, shapeSvgs, usage, onAdded, onExisting],
  );

  const handleChange = (next: ShapeItem[] | undefined) => {
    const nextItems = next ?? [];
    const kept = new Set(nextItems.map(({ asset }) => asset));
    for (const { asset } of items) {
      if (!kept.has(asset)) onImageReleased(asset);
    }
    onChange(toShapes(nextItems));
  };

  return (
    <Dialog
      open={open}
      closeDialog={onClose}
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(messages.description, {
        link: renderCustomShapesDocsLink,
      })}
      size="readable"
      {...(finalFocus === undefined ? {} : { finalFocus })}
      footer={
        <Button type="button" color="primary" onClick={onClose}>
          {intl.formatMessage(messages.done)}
        </Button>
      }
    >
      <ShapeListContext.Provider value={context}>
        <ArrayField<ShapeItem>
          aria-label="Custom shapes"
          value={items}
          onChange={handleChange}
          getId={(item) => item.id}
          itemComponent={ShapeRow}
          editorComponent={AddShapeEditor}
          addButtonLabel={intl.formatMessage(messages.add)}
          emptyStateMessage={intl.formatMessage(messages.empty)}
          confirmDelete={false}
          disabled={disabled}
        />
      </ShapeListContext.Provider>
    </Dialog>
  );
}
