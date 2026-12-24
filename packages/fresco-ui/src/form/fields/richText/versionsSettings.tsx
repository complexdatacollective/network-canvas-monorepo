'use client';

import type { Editor } from '@tiptap/core';
import {
  createContext,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';

import { cx } from '../../../utils/cva';
import { BlockChromeContext, ignoreModalMarks } from './blockFrames';
import {
  BlockShelf,
  type BlockShelfChange,
  BlockShelfRoot,
  type BlockShelfTakeOut,
} from './blockShelf';
import type { RichTextVersionsHandle } from './versionsNode';
import {
  closeVersionsSettings,
  versionsSettingsHost,
  versionsSettingsPlace,
} from './versionsSettingsPlace';

/**
 * The settings of a set of versions, open in the page
 * (`RichTextVersionsOptions.settings`), in the shelf that a block's settings
 * open in (`BlockShelf`), under the line that contains the element.
 */
export type RichTextVersionsSettings = Readonly<{
  /** The element, as `onActivate` gave it. */
  handle: RichTextVersionsHandle;
  /** What the shelf is called. Read only by a screen reader, so English. */
  name: string;
  /**
   * Called as they close: by Escape, by a press elsewhere, or because the
   * element is not selected any more (or not there). `takeOut` is how what
   * the close takes out of the text is taken out. It is never called while
   * the text is being changed or drawn.
   */
  onClose: (change: BlockShelfChange) => void;
  /**
   * Whether a press anywhere else on the page closes them too, asked as the
   * press lands.
   */
  closesOnOutsidePress?: () => boolean;
  children: ReactNode;
}>;

/**
 * The settings that are open in a field, outermost first: a Show field in
 * them (`RichTextVersionField`) draws those of an element in its own line.
 */
export const VersionsSettingsContext = createContext<
  readonly RichTextVersionsSettings[]
>([]);

/** Marks the settings of a set of versions, drawn in the page. */
export const VERSIONS_SETTINGS = 'data-versions-settings';

/** Takes out once the keyboard is where the researcher moved it. */
const takeOutWhereMoved: BlockShelfTakeOut = (remove) =>
  remove({ focus: false });

/**
 * Whether `target` is in something that opened over the page, such as the
 * settings' own menu. A dialog that contains the text is the page here.
 */
const isInPopup = (target: Element, text: Element): boolean => {
  const popup = target.closest(
    '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]',
  );
  return popup !== null && !popup.contains(text);
};

/**
 * Draws the open settings of the set of versions in `editor`'s text that
 * `settings` belongs to. In a field of one line they are inside its border,
 * under the line. In text of several lines they are after the paragraph that
 * contains the element, with what comes after it below them: as wide as the
 * editor, or as wide as the paragraph where that is inside another block.
 */
export function VersionsSettingsShelf({
  editor,
  singleLine,
  hasGutters = false,
  settings,
}: Readonly<{
  editor: Editor;
  singleLine: boolean;
  /** Whether the text has a gutter at each side for its blocks' handles. */
  hasGutters?: boolean;
  settings: RichTextVersionsSettings;
}>) {
  const { handle, name, children } = settings;
  const root = useRef<HTMLDivElement>(null);
  const latest = useRef(settings);
  useLayoutEffect(() => {
    latest.current = settings;
  });
  // Set once the consumer has been told, or is about to be.
  const told = useRef(false);

  const open = useSyncExternalStore(handle.subscribe, handle.settingsOpen);

  // The selection left the element, or the element has gone: the settings
  // have closed already. The consumer is told once the transaction that
  // closed them is over, as it can change the text in turn.
  useLayoutEffect(() => {
    const heard = () => {
      if (handle.settingsOpen()) {
        told.current = false;
        return;
      }
      if (told.current) return;
      told.current = true;
      queueMicrotask(() =>
        latest.current.onClose({
          takeOut: takeOutWhereMoved,
          reason: 'deselected',
        }),
      );
    };
    heard();
    return handle.subscribe(heard);
  }, [handle]);

  /** Closes them, before the consumer is told, which can change the text. */
  const close = (change: BlockShelfChange) => {
    told.current = true;
    closeVersionsSettings(editor);
    latest.current.onClose(change);
  };
  const closeRef = useRef(close);
  useLayoutEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    const { ownerDocument } = editor.view.dom;
    // On the click, once the press has landed, and before what was pressed
    // acts on it.
    const press = ({ target }: MouseEvent) => {
      if (
        !(target instanceof Element) ||
        root.current?.contains(target) === true ||
        handle.element()?.contains(target) === true ||
        isInPopup(target, editor.view.dom) ||
        latest.current.closesOnOutsidePress?.() !== true
      ) {
        return;
      }
      closeRef.current({ takeOut: takeOutWhereMoved, reason: 'outside-press' });
    };
    ownerDocument.addEventListener('click', press, true);
    return () => ownerDocument.removeEventListener('click', press, true);
  }, [editor, handle]);

  // A dialog that the settings open marks the page outside it. Text whose
  // blocks have frames ignores those marks already (`BlockFrameLayer`).
  useEffect(
    () =>
      singleLine || hasGutters || editor.isDestroyed
        ? undefined
        : ignoreModalMarks(editor.view),
    [editor, hasGutters, singleLine],
  );

  // Whether the paragraph is inside another block, such as a list.
  const isInBlock = useSyncExternalStore(handle.subscribe, () => {
    const position = versionsSettingsPlace(editor);
    return position !== null && editor.state.doc.resolve(position).depth > 1;
  });
  if (!open) return null;

  const shelf = (
    // The settings are not those of a block that the whole field is in.
    <BlockChromeContext value={null}>
      <div
        ref={root}
        {...{ [VERSIONS_SETTINGS]: '' }}
        // The field keeps its own line whole, which its settings do not take on.
        className={cx(
          'min-w-0 whitespace-normal',
          singleLine && 'basis-full',
          !singleLine && !isInBlock && (hasGutters ? '-ms-13 -me-14' : '-mx-6'),
        )}
      >
        <BlockShelfRoot
          open
          onOpenChange={(next, change) => {
            if (next) return;
            close(change);
            // Back to the element, which is still selected, unless the close
            // took it out of the text.
            if (change.reason === 'escape') handle.select();
          }}
        >
          <BlockShelf
            name={name}
            className={cx(
              'border-outline',
              singleLine && 'border-t',
              !singleLine && (isInBlock ? 'rounded-sm border' : 'border-y'),
            )}
            {...(!singleLine && { margins: { bottom: '1em' } })}
          >
            {children}
          </BlockShelf>
        </BlockShelfRoot>
      </div>
    </BlockChromeContext>
  );
  return singleLine ? shelf : createPortal(shelf, versionsSettingsHost(editor));
}
