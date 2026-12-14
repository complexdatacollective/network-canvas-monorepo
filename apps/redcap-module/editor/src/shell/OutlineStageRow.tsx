import { ArrowDown, ArrowUp } from 'lucide-react';
import { useEffect, useRef, type MouseEvent } from 'react';

import {
  focusWasLost,
  useKeyboardReorder,
} from '@codaco/fresco-ui/dnd/useKeyboardReorder';

type OutlineStageRowProps = {
  stageId: string;
  name: string;
  typeLabel: string;
  index: number;
  stageCount: number;
  selected: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onSelect: () => void;
  onMove: (stageId: string, targetIndex: number) => false | Promise<boolean>;
};

export default function OutlineStageRow({
  stageId,
  name,
  typeLabel,
  index,
  stageCount,
  selected,
  canMoveUp,
  canMoveDown,
  onSelect,
  onMove,
}: OutlineStageRowProps) {
  const { ref: selectRef, ...reorder } = useKeyboardReorder({
    index,
    itemCount: stageCount,
    onMove: (targetIndex) => onMove(stageId, targetIndex),
  });

  // Button moves refocus their own button; the hook only refocuses the name after a key move.
  const buttonMove = useRef<{
    control: HTMLButtonElement;
    fromIndex: number;
  } | null>(null);
  useEffect(() => {
    const pending = buttonMove.current;
    if (pending === null || pending.fromIndex === index) return undefined;
    buttonMove.current = null;
    const frame = requestAnimationFrame(() => {
      if (focusWasLost(pending.control)) pending.control.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [index]);

  const moveWithButton = (
    event: MouseEvent<HTMLButtonElement>,
    targetIndex: number,
    available: boolean,
  ) => {
    // `aria-disabled` keeps the button in the tab order but does not stop a click.
    if (!available) return;
    const claim = { control: event.currentTarget, fromIndex: index };
    buttonMove.current = claim;
    // Withdrawn only if it is still this press's: a later press owns its own.
    const withdraw = () => {
      if (buttonMove.current === claim) buttonMove.current = null;
    };
    const answer = onMove(stageId, targetIndex);
    if (answer === false) withdraw();
    else
      void answer.then((moved) => (moved ? undefined : withdraw()), withdraw);
  };

  return (
    <li className="flex min-w-0 items-center gap-1">
      <button
        type="button"
        ref={selectRef}
        className="focusable aria-current:bg-selected aria-current:text-selected-contrast min-w-0 flex-1 rounded px-3 py-2 text-start"
        aria-current={selected ? 'page' : undefined}
        aria-keyshortcuts={reorder['aria-keyshortcuts']}
        onKeyDown={reorder.onKeyDown}
        onClick={onSelect}
      >
        <span dir="auto" className="text-match-parent block truncate">
          {name}
        </span>
        <span className="block truncate text-xs opacity-70">{typeLabel}</span>
      </button>
      <div className="flex shrink-0 flex-col">
        <button
          type="button"
          className="focusable rounded p-1 aria-disabled:opacity-30"
          aria-label={`Move ${name} up`}
          aria-disabled={!canMoveUp}
          onClick={(event) => moveWithButton(event, index - 1, canMoveUp)}
        >
          <ArrowUp aria-hidden="true" size={16} />
        </button>
        <button
          type="button"
          className="focusable rounded p-1 aria-disabled:opacity-30"
          aria-label={`Move ${name} down`}
          aria-disabled={!canMoveDown}
          onClick={(event) => moveWithButton(event, index + 1, canMoveDown)}
        >
          <ArrowDown aria-hidden="true" size={16} />
        </button>
      </div>
    </li>
  );
}
