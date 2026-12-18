import { Pencil, Plus } from 'lucide-react';
import { useRef, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type {
  CustomNodeShape,
  NodeShapeReference,
} from '@codaco/protocol-validation';

import {
  customShapeReference,
  type CustomShapes,
  type CustomShapeUsage,
  newCustomShapeId,
} from '../codebook/customShapes.ts';
import { useResourceClient, useStagedResources } from '../resources/client.tsx';
import AddCustomShapeDialog from './AddCustomShapeDialog.tsx';
import EditCustomShapesDialog from './EditCustomShapesDialog.tsx';
import ShapePickerField, {
  type ShapePickerFieldProps,
} from './ShapePickerField.tsx';

const messages = defineMessages({
  addShape: {
    id: 'protocolBuilder.nodeShape.addShape',
    defaultMessage: 'Add custom shape',
    description:
      'Button drawn after the shapes in the node shape picker, which opens the dialog for adding a custom shape from an SVG image. A custom shape is an SVG image the researcher added to draw nodes of one node type.',
  },
  editShapes: {
    id: 'protocolBuilder.nodeShape.editShapes',
    defaultMessage: 'Edit custom shapes',
    description:
      'Button below the node shape picker, shown once the node type has custom shapes, which opens the dialog for renaming and deleting them.',
  },
});

/** Read only by a screen reader, so English in every language. */
const announcements = {
  added: (name: string) =>
    `Added the shape ${name}, and chose it as the default shape.`,
  addedToList: (name: string) => `Added the shape ${name}.`,
  alreadyChosen: (name: string) =>
    `This image is already used by the shape ${name}, so no shape was added. ${name} is now the default shape.`,
  alreadyListed: (name: string) =>
    `This image is already used by the shape ${name}, so no shape was added.`,
};

export type NodeShapeFieldProps = ShapePickerFieldProps &
  Readonly<{
    /** Where each custom shape is used; a shape in use cannot be deleted. */
    usage: Readonly<Record<string, CustomShapeUsage>>;
    /**
     * Replaces the type's custom shapes, and with `selected`, its default
     * shape in the same change.
     */
    onCustomShapesChange: (
      shapes: CustomShapes | undefined,
      selected?: NodeShapeReference,
    ) => void;
  }>;

/**
 * The default shape of a node type, with the controls for its own custom
 * shapes: a tile that adds one, and, once there are any, a button that opens
 * the list where they are renamed and deleted.
 *
 * An image imported while this editor is open is discarded again when its
 * shape is deleted before the node type is saved. An image imported earlier in
 * the same stage edit is left to the stage's save, which commits only the
 * images that the saved stage uses. Saving deletes from the protocol the image
 * of every shape that was saved before and is now deleted, unless another
 * part of the protocol uses it.
 */
export default function NodeShapeField({
  customShapes,
  usage,
  onCustomShapesChange,
  onChange,
  nodeColor,
  disabled = false,
  readOnly = false,
  ...rest
}: NodeShapeFieldProps) {
  const intl = useAppIntl();
  const resources = useResourceClient();
  const { staged } = useStagedResources();
  // The field mounts when its node type editor opens. An image staged before
  // then belongs to a draft that cancelling this editor keeps, so only the
  // images imported since may be discarded here.
  const [stagedBefore] = useState(
    () => new Set(staged.map((descriptor) => descriptor.id)),
  );
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const picker = useRef<HTMLDivElement>(null);
  const addTile = useRef<HTMLButtonElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);

  const shapes = customShapes ?? {};
  const locked = disabled || readOnly;
  const hasShapes = Object.keys(shapes).length > 0;

  const nameOf = (shapeId: string) => shapes[shapeId]?.name.trim() ?? '';

  const releaseImage = (asset: string) => {
    if (stagedBefore.has(asset)) return;
    if (!staged.some((descriptor) => descriptor.id === asset)) return;
    void resources.discardStaged(asset);
  };

  const replaceShapes = (next: CustomShapes) => {
    onCustomShapesChange(Object.keys(next).length === 0 ? undefined : next);
  };

  const selectedTile = () =>
    picker.current?.querySelector<HTMLElement>(
      '[role="radio"][data-checked]',
    ) ?? addTile.current;

  const handleExistingFromPicker = (shapeId: string) => {
    setAdding(false);
    onChange?.(customShapeReference(shapeId));
    setAnnouncement(announcements.alreadyChosen(nameOf(shapeId)));
  };

  const handleExistingFromList = (shapeId: string) => {
    setAnnouncement(announcements.alreadyListed(nameOf(shapeId)));
  };

  const handleAddedToList = (shape: CustomNodeShape) => {
    setAnnouncement(announcements.addedToList(shape.name));
  };

  return (
    <div ref={picker}>
      <ShapePickerField
        {...rest}
        nodeColor={nodeColor}
        customShapes={customShapes}
        onChange={onChange}
        disabled={disabled}
        readOnly={readOnly}
        afterOptions={
          <button
            ref={addTile}
            type="button"
            disabled={locked}
            onClick={() => setAdding(true)}
            className={cx(
              'focusable flex w-24 flex-col items-center gap-1 rounded-sm border-2 border-transparent p-1.5',
              'transition-colors duration-200',
              locked
                ? 'cursor-not-allowed opacity-50'
                : 'hover:bg-input-contrast/5 cursor-pointer',
            )}
          >
            <span
              aria-hidden="true"
              className="border-input-contrast/40 flex size-11 items-center justify-center rounded-full border-2 border-dashed"
            >
              <Plus className="size-5" />
            </span>
            <span className="w-full text-center text-xs leading-4 wrap-break-word">
              {intl.formatMessage(messages.addShape)}
            </span>
          </button>
        }
        {...(hasShapes
          ? {
              footer: (
                <Button
                  ref={editButton}
                  type="button"
                  size="sm"
                  icon={<Pencil aria-hidden="true" />}
                  disabled={locked}
                  onClick={() => setEditing(true)}
                >
                  {intl.formatMessage(messages.editShapes)}
                </Button>
              ),
            }
          : {})}
      />

      <AddCustomShapeDialog
        open={adding}
        shapes={shapes}
        {...(nodeColor === undefined ? {} : { nodeColor })}
        disabled={locked}
        onAdd={(shape) => {
          setAdding(false);
          const shapeId = newCustomShapeId(shapes);
          onCustomShapesChange(
            { ...shapes, [shapeId]: shape },
            customShapeReference(shapeId),
          );
          setAnnouncement(announcements.added(shape.name));
        }}
        onExisting={handleExistingFromPicker}
        onClose={() => setAdding(false)}
        finalFocus={selectedTile}
      />

      <EditCustomShapesDialog
        open={editing}
        shapes={shapes}
        {...(nodeColor === undefined ? {} : { nodeColor })}
        usage={usage}
        disabled={locked}
        onChange={replaceShapes}
        onImageReleased={releaseImage}
        onAdded={handleAddedToList}
        onExisting={handleExistingFromList}
        onClose={() => setEditing(false)}
        finalFocus={() => editButton.current ?? addTile.current}
      />

      <span className="sr-only" aria-live="polite" aria-atomic="true" lang="en">
        {announcement}
      </span>
    </div>
  );
}
