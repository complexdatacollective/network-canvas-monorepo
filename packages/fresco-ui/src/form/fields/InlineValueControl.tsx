'use client';

import { useLayoutEffect, useRef } from 'react';

import type { RichTextInlineValueSlots } from './richText/inlineValueSlots';
import { createSlotControls, type SlotControls } from './richText/slotControls';

type InlineValueControlProps = Readonly<{
  /** The value's id, as its consumer knows it. */
  valueId: string;
  /** The value's data: the consumer's, as in the text of an editor. */
  data: unknown;
  /** Its parameters, each drawn as a slot inside it. */
  slots: RichTextInlineValueSlots;
  onChange: (data: unknown) => void;
  /**
   * Its first slot takes the keyboard as it appears, and opens its menu if it
   * is chosen from one: for a value that has just been chosen.
   */
  entersOnMount?: boolean;
}>;

/**
 * A value whose parameters are slots inside it, on its own in a form: the
 * same pill, slots and menus as a value in the text of a `RichTextEditor`
 * (`RichTextInlineValueSlots`), without the text round it. Tab moves through
 * the slots as through any other controls. The consumer draws the menus
 * (`slots.openMenu`), and keeps the data in the form whether or not it is
 * complete: `slots.leaving` and `slots.pasted` are for text alone.
 */
export default function InlineValueControl({
  valueId,
  data,
  slots,
  onChange,
  entersOnMount = false,
}: InlineValueControlProps) {
  const frame = useRef<HTMLSpanElement>(null);
  const controls = useRef<SlotControls | null>(null);
  const entersFirst = useRef(entersOnMount);
  // What the slots read as they are used: the newest props, and each change
  // at once, before the form has given it back.
  const current = useRef({ valueId, data, slots, onChange });

  useLayoutEffect(() => {
    current.current = { valueId, data, slots, onChange };
    controls.current?.draw();
  });

  useLayoutEffect(() => {
    const element = frame.current;
    if (element === null) return undefined;
    const made = createSlotControls({
      frame: element,
      slots: () => current.current.slots,
      id: () => current.current.valueId,
      data: () => current.current.data,
      change: (next) => {
        current.current = { ...current.current, data: next };
        made.draw();
        current.current.onChange(next);
      },
      leave: () => made.left(),
    });
    controls.current = made;
    made.draw();
    // After the list that the value was chosen from has let the keyboard go.
    const entering = entersFirst.current
      ? requestAnimationFrame(() => {
          entersFirst.current = false;
          made.enter('first', { opensEmptyMenu: true });
        })
      : undefined;
    return () => {
      if (entering !== undefined) cancelAnimationFrame(entering);
      made.destroy();
      controls.current = null;
    };
  }, []);

  // No wider than the place it is in, so that a long value wraps inside it.
  return (
    <span
      ref={frame}
      data-inline-value={valueId}
      className="max-w-full min-w-0"
    />
  );
}
