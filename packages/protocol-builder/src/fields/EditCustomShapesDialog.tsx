import { Check, Pencil, Trash2 } from 'lucide-react';
import {
  createContext,
  type KeyboardEvent,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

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
      '{usage, select, default {Used as the default shape. To delete this shape, choose another default shape.} mapping {Used in the shape mapping. To delete this shape, choose other shapes there.} other {Used as the default shape and in the shape mapping. To delete this shape, choose other shapes in both places.}}',
    description:
      'Shown under a custom node shape that cannot be deleted because the node type uses it. usage says where: as the default shape, in the mapping from an attribute to shapes, or both.',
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
      'The shape {name} will be deleted. When you save this node type, its SVG image will also be deleted from the resources of this protocol, unless another part of the protocol uses it.',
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

type ShapeNameEditorProps = Readonly<{
  id: string;
  name: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}>;

/** The name field of a shape being renamed, mounted only while renaming. */
function ShapeNameEditor({ id, name, onSave, onCancel }: ShapeNameEditorProps) {
  const intl = useAppIntl();
  const { shapes } = useShapeList();
  const issueId = useId();
  const [draftName, setDraftName] = useState(name);
  const [issue, setIssue] = useState<string | undefined>(undefined);
  const nameInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameInput.current?.select();
  }, []);

  const save = () => {
    const nextIssue = shapeNameIssue(draftName, shapes, id);
    if (nextIssue !== undefined) {
      setIssue(nextIssue);
      nameInput.current?.focus();
      return;
    }
    onSave(draftName.trim());
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      // Keeps Enter from submitting the node type editor behind the dialog.
      event.preventDefault();
      save();
    } else if (event.key === 'Escape') {
      // Cancels the rename rather than closing the dialog.
      event.stopPropagation();
      onCancel();
    }
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <div className="flex items-center gap-2">
        <InputField
          ref={nameInput}
          className="min-w-0 flex-1"
          value={draftName}
          onChange={(next) => {
            setDraftName(next ?? '');
            setIssue(undefined);
          }}
          onKeyDown={handleKeyDown}
          aria-label="Shape name"
          aria-invalid={issue !== undefined}
          aria-describedby={issue === undefined ? undefined : issueId}
          required
        />
        <IconButton
          icon={<Check aria-hidden="true" />}
          color="primary"
          onClick={save}
          aria-label="Save shape name"
          lang="en"
        />
      </div>
      {issue !== undefined && (
        <p id={issueId} className="text-destructive-ink text-sm">
          {formatMessageError(issue, intl) ?? issue}
        </p>
      )}
    </div>
  );
}

/** One shape: its picture, its name (renamed in place), and delete. */
function ShapeRow({
  item,
  isBeingEdited,
  onChange,
  onCancel,
  onDelete,
  onEdit,
  editTriggerRef,
  deleteTriggerRef,
  getAddTrigger,
}: ArrayFieldItemProps<ShapeItem>) {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  const { shapes, color, shapeSvgs, usage } = useShapeList();
  const usageId = useId();

  const { id, name, asset } = item;
  if (id === undefined || name === undefined || asset === undefined) {
    return null;
  }
  const shapeUsage = usage[id];

  const requestDelete = () => {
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

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-3">
        <Node
          presentational
          shape={resolveNodeShapeReference(
            customShapeReference(id),
            shapes,
            shapeSvgs,
          )}
          color={color}
          label=""
          size="xxs"
          className="size-11 shrink-0"
        />
        {isBeingEdited ? (
          <ShapeNameEditor
            id={id}
            name={name}
            onSave={(nextName) => onChange?.({ id, asset, name: nextName })}
            onCancel={onCancel}
          />
        ) : (
          <>
            <span
              dir="auto"
              className="text-match-parent min-w-0 flex-1 wrap-anywhere"
            >
              {name}
            </span>
            {onEdit !== undefined && (
              <IconButton
                ref={editTriggerRef}
                icon={<Pencil aria-hidden="true" />}
                variant="text"
                onClick={onEdit}
                aria-label={`Rename shape ${name.trim()}`}
              />
            )}
            {onDelete !== undefined && (
              <IconButton
                ref={deleteTriggerRef}
                icon={<Trash2 aria-hidden="true" />}
                color="destructive"
                variant="text"
                disabled={shapeUsage !== undefined}
                onClick={requestDelete}
                aria-label={`Delete shape ${name.trim()}`}
                aria-describedby={
                  shapeUsage === undefined ? undefined : usageId
                }
              />
            )}
          </>
        )}
      </div>
      {!isBeingEdited && shapeUsage !== undefined && (
        <p id={usageId} className="ms-14 text-sm text-current/70">
          {intl.formatMessage(messages.inUse, { usage: shapeUsage })}
        </p>
      )}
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
