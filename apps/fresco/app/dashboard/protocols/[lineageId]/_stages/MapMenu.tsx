import {
  CopyPlus,
  CornerDownRight,
  Eye,
  FileSearch,
  Move,
  Pencil,
  SquareArrowDown,
  SquareArrowUp,
  SquarePlus,
  Trash2,
} from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { ContextMenuContent } from '@codaco/fresco-ui/ContextMenu';
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@codaco/fresco-ui/DropdownMenu';
import type {
  MapDecision,
  MapStage,
} from '~/lib/protocol-editing/map/mapItems';

import type { StageActions } from './useStageActions';

const messages = defineMessages({
  edit: {
    id: 'fresco.MapMenu.edit',
    defaultMessage: 'Edit stage',
    description:
      'Command in the menu of a stage on the map. It opens the stage so that it can be changed.',
  },
  view: {
    id: 'fresco.MapMenu.view',
    defaultMessage: 'View stage',
    description:
      'Command in the menu of a stage on the map when the protocol cannot be changed. It opens the stage.',
  },
  preview: {
    id: 'fresco.MapMenu.preview',
    defaultMessage: 'Preview from this stage',
    description:
      'Command in the menu of a stage on the map. It opens a preview of the interview that begins at this stage.',
  },
  duplicate: {
    id: 'fresco.MapMenu.duplicate',
    defaultMessage: 'Duplicate',
    description:
      'Command in the menu of a stage on the map. It adds a copy of the stage after it.',
  },
  move: {
    id: 'fresco.MapMenu.move',
    defaultMessage: 'Move…',
    description:
      'Command in the menu of a stage on the map. The person then chooses a new place for the stage with the keyboard or the pointer.',
  },
  addSkipLogic: {
    id: 'fresco.MapMenu.addSkipLogic',
    defaultMessage: 'Skip this stage when…',
    description:
      'Command in the menu of a stage without skip logic. It opens the part of the stage editor in which skip logic is added.',
  },
  editSkipLogic: {
    id: 'fresco.MapMenu.editSkipLogic',
    defaultMessage: 'Edit skip logic',
    description:
      'Command in the menu of a stage with skip logic, and in the menu of the skip logic itself. It opens the part of the stage editor with the skip logic.',
  },
  viewSkipLogic: {
    id: 'fresco.MapMenu.viewSkipLogic',
    defaultMessage: 'View skip logic',
    description:
      'Command in the menu of the skip logic of a stage when the protocol cannot be changed. It opens the part of the stage editor with the skip logic.',
  },
  removeSkipLogic: {
    id: 'fresco.MapMenu.removeSkipLogic',
    defaultMessage: 'Remove skip logic',
    description:
      'Command in the menu of the skip logic of a stage on the map. The stage is then always shown.',
  },
  insertBefore: {
    id: 'fresco.MapMenu.insertBefore',
    defaultMessage: 'Insert before',
    description:
      'Command in the menu of a stage on the map. It adds a stage before this one.',
  },
  insertAfter: {
    id: 'fresco.MapMenu.insertAfter',
    defaultMessage: 'Insert after',
    description:
      'Command in the menu of a stage on the map. It adds a stage after this one.',
  },
  remove: {
    id: 'fresco.MapMenu.remove',
    defaultMessage: 'Delete stage',
    description:
      'Command in the menu of a stage on the map. It asks for confirmation first.',
  },
  add: {
    id: 'fresco.MapMenu.add',
    defaultMessage: 'Add stage here',
    description:
      'Command in the menu of the map, where there is no stage. It adds a stage at the nearest place on the path.',
  },
  map: {
    id: 'fresco.MapMenu.map',
    defaultMessage: 'Stages',
    description:
      'Accessible name of the menu that opens on the map where there is no stage.',
  },
});

/** What a menu belongs to. */
export type MenuTarget =
  | Readonly<{ item: MapStage | MapDecision; label: string }>
  /** A place where a stage can be added. */
  | Readonly<{ position: number }>;

type MapMenuProps = Readonly<{
  target: MenuTarget | null;
  isReadOnly: boolean;
  /** The ids of the stages that have skip logic. */
  skipped: ReadonlySet<string>;
  actions: StageActions;
  onMove: (stageId: string) => void;
}>;

/** What can be done with the item of the map that the menu was opened on. */
export default function MapMenu({
  target,
  isReadOnly,
  skipped,
  actions,
  onMove,
}: MapMenuProps) {
  const intl = useAppIntl();
  if (target === null) return null;
  if ('position' in target) {
    return (
      <ContextMenuContent aria-label={intl.formatMessage(messages.map)}>
        <DropdownMenuItem
          icon={<SquarePlus />}
          onClick={() => actions.add(target.position)}
        >
          {intl.formatMessage(messages.add)}
        </DropdownMenuItem>
      </ContextMenuContent>
    );
  }

  const { item, label } = target;
  if (item.kind === 'decision') {
    const stageId = item.guards ?? '';
    return (
      <ContextMenuContent aria-label={label}>
        <DropdownMenuItem
          icon={isReadOnly ? <FileSearch /> : <Pencil />}
          onClick={() => actions.openSkipLogic(stageId)}
        >
          {intl.formatMessage(
            isReadOnly ? messages.viewSkipLogic : messages.editSkipLogic,
          )}
        </DropdownMenuItem>
        {!isReadOnly && (
          <DropdownMenuItem
            icon={<Trash2 />}
            className="text-destructive"
            onClick={() => actions.removeSkipLogic(stageId)}
          >
            {intl.formatMessage(messages.removeSkipLogic)}
          </DropdownMenuItem>
        )}
      </ContextMenuContent>
    );
  }

  const { id, finish } = item;
  return (
    <ContextMenuContent aria-label={label}>
      <DropdownMenuItem
        icon={isReadOnly ? <FileSearch /> : <Pencil />}
        onClick={() => actions.open(id)}
      >
        {intl.formatMessage(isReadOnly ? messages.view : messages.edit)}
      </DropdownMenuItem>
      <DropdownMenuItem icon={<Eye />} onClick={() => actions.preview(id)}>
        {intl.formatMessage(messages.preview)}
      </DropdownMenuItem>
      {!isReadOnly && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            icon={<CopyPlus />}
            onClick={() => actions.duplicate(id)}
          >
            {intl.formatMessage(messages.duplicate)}
          </DropdownMenuItem>
          <DropdownMenuItem icon={<Move />} onClick={() => onMove(id)}>
            {intl.formatMessage(messages.move)}
          </DropdownMenuItem>
          {/* A stage that ends the interview has no skip logic, and nothing
              comes after it. */}
          {finish === undefined && (
            <DropdownMenuItem
              icon={<CornerDownRight className="rtl:-scale-x-100" />}
              onClick={() => actions.openSkipLogic(id)}
            >
              {intl.formatMessage(
                skipped.has(id)
                  ? messages.editSkipLogic
                  : messages.addSkipLogic,
              )}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            icon={<SquareArrowUp />}
            onClick={() => actions.insert(id, 'before')}
          >
            {intl.formatMessage(messages.insertBefore)}
          </DropdownMenuItem>
          {finish === undefined && (
            <DropdownMenuItem
              icon={<SquareArrowDown />}
              onClick={() => actions.insert(id, 'after')}
            >
              {intl.formatMessage(messages.insertAfter)}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            icon={<Trash2 />}
            className="text-destructive"
            onClick={() => actions.remove(id)}
          >
            {intl.formatMessage(messages.remove)}
          </DropdownMenuItem>
        </>
      )}
    </ContextMenuContent>
  );
}
