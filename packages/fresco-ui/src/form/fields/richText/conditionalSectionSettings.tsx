'use client';

import {
  Component,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useContext,
  useId,
} from 'react';

import { ContainerButtonSize } from '../../../ContainerButtonSize';
import { useInterfaceLanguage } from '../../../interfaceLanguage';
import Surface, { SurfaceDepthReset } from '../../../layout/Surface';
import { cx } from '../../../utils/cva';
import {
  type BlockChrome,
  BlockChromeContext,
  selectBlock,
} from './blockFrames';
import { isEscapeIn } from './blockShelf';
import { pressedOnIn } from './conditionalSectionOpen';
import { scrollByDifference, topOf } from './holdStill';

/**
 * A press between the controls of a row leaves the caret and the focus where
 * they are.
 */
const keepFocus = (event: ReactMouseEvent<HTMLDivElement>) => {
  if (
    event.target instanceof Element &&
    event.currentTarget.contains(event.target) &&
    event.target.closest(
      'button, input, select, textarea, a, label, [role="combobox"]',
    ) === null
  ) {
    event.preventDefault();
  }
};

/**
 * A row of a conditional section's settings, drawn in place while the block is
 * selected or the caret is in it: above its cases (`start`), in the place
 * of a case's label (`case`), or below its cases (`end`). It is on the
 * surface that a block's shelf (`BlockShelf`) is on, as wide as the block's
 * frame; for a case, it is a tinted band of that width, stronger while the
 * caret is in the case. Its controls start where the text does. It is not
 * part of the document: its keys and presses are not the text's.
 *
 * Escape in it selects the block and gives the text the keyboard, unless
 * `onEscape` says otherwise.
 */
export function ConditionalSectionSettingsRow({
  place,
  name,
  onEscape,
  children,
}: Readonly<{
  place: 'start' | 'case' | 'end';
  /** What the row is called. Read only by a screen reader, so English. */
  name: string;
  onEscape?: () => void;
  children: ReactNode;
}>) {
  const chrome = useContext(BlockChromeContext);
  const interfaceLanguage = useInterfaceLanguage();
  const nameId = useId();

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!isEscapeIn(event)) return;
    // Spent here: a dialog around the text must not also close.
    event.preventDefault();
    event.stopPropagation();
    if (onEscape !== undefined) onEscape();
    else if (chrome !== null) selectBlock(chrome.editor, chrome.getPos);
  };

  const row = {
    'role': 'group',
    'aria-labelledby': nameId,
    'contentEditable': false,
    'data-logic-settings': place,
    onKeyDown,
    'onMouseDown': keepFocus,
  } as const;
  // As wide as the frame in the direction of the text, whatever the direction
  // of the interface's language, which its contents have. The editor's own
  // text styles do not reach the settings.
  const rowClasses =
    'relative flow-root ps-4.5 pe-3.5 font-body cursor-auto text-base whitespace-normal select-none';
  const contents = (
    <div {...interfaceLanguage} className="@container">
      <span id={nameId} className="sr-only" lang="en">
        {name}
      </span>
      <ContainerButtonSize size="sm">{children}</ContainerButtonSize>
    </div>
  );

  if (place === 'case') {
    return (
      <div
        {...row}
        className={cx(
          rowClasses,
          'bg-info/10 group-data-active-case/case:bg-info/25 py-1.5',
        )}
      >
        {contents}
      </div>
    );
  }
  return (
    // The first surface above the text, as a block's shelf is.
    <SurfaceDepthReset>
      <Surface
        {...row}
        noContainer
        spacing="none"
        shadow="none"
        className={cx(
          rowClasses,
          'border-outline -ms-4.5 -me-3.5 overflow-visible rounded-none py-3',
          // To the inside of the frame, above and below the block too. With the
          // cases hidden, it is the whole of what the frame is round.
          place === 'start'
            ? '-mt-2 mb-2 border-b has-[+[hidden]]:-mb-2 has-[+[hidden]]:border-b-0'
            : 'mt-2 -mb-2 border-t',
        )}
      >
        {contents}
      </Surface>
    </SurfaceDepthReset>
  );
}

type HoldStillProps = Readonly<{ chrome: BlockChrome; open: boolean }>;

type Held = Readonly<{ top: () => number | null; before: number }> | null;

/**
 * Holds the page still as a conditional section's settings show and go: what was
 * pressed, or else the selection, stays where it was in the window, and the
 * page is scrolled by as much as the settings above it take. A class, as only
 * a class can measure the page just before React changes it.
 */
export class HoldStill extends Component<HoldStillProps> {
  override getSnapshotBeforeUpdate(previous: HoldStillProps): Held {
    const { chrome, open } = this.props;
    if (previous.open === open || chrome.editor.isDestroyed) return null;
    const { editor } = chrome;
    const target = pressedOnIn(editor);
    const pressed = target?.closest('[data-logic-caption]') ?? target;
    const top = () =>
      pressed?.isConnected === true
        ? pressed.getBoundingClientRect().top
        : topOf(editor);
    const before = top();
    return before === null ? null : { top, before };
  }

  override componentDidUpdate(
    _props: HoldStillProps,
    _state: unknown,
    held?: Held,
  ): void {
    if (held === null || held === undefined) return;
    scrollByDifference(this.props.chrome.editor, held.before, held.top());
  }

  override render() {
    return null;
  }
}
