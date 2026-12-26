'use client';

import { Component, type ReactNode, type RefObject, useRef } from 'react';

import { useShouldSkipAnimations } from '../../../hooks/useSafeAnimate';
import useSmoothHeight from '../../../hooks/useSmoothHeight';

const FADE_IN_MS = 200;
const FADE_OUT_MS = 130;

/**
 * A copy of what a row shows, to look at only. What identifies its elements
 * goes, so that the copy is not found in place of the row, and its radio
 * buttons are not in a group with the row's.
 */
const pictureOf = (content: HTMLElement): HTMLElement | null => {
  const picture = content.cloneNode(true);
  if (!(picture instanceof HTMLElement)) return null;
  for (const element of [picture, ...picture.querySelectorAll('*')]) {
    for (const name of ['id', 'name', 'for']) element.removeAttribute(name);
  }
  // A copy of a select shows its first choice.
  const copies = picture.querySelectorAll('select');
  for (const [index, select] of content.querySelectorAll('select').entries()) {
    const copy = copies[index];
    if (copy) copy.selectedIndex = select.selectedIndex;
  }
  picture.setAttribute('aria-hidden', 'true');
  picture.inert = true;
  return picture;
};

const crossFade = (content: HTMLElement, picture: HTMLElement) => {
  const row = content.parentElement;
  if (row === null) return;
  Object.assign(picture.style, {
    position: 'absolute',
    top: `${content.offsetTop}px`,
    left: `${content.offsetLeft}px`,
    width: `${content.offsetWidth}px`,
    pointerEvents: 'none',
  });
  row.append(picture);
  const fadeOut = picture.animate(
    { opacity: [1, 0] },
    { duration: FADE_OUT_MS, easing: 'ease-out', fill: 'forwards' },
  );
  const remove = () => picture.remove();
  fadeOut.addEventListener('finish', remove);
  fadeOut.addEventListener('cancel', remove);
  content.animate(
    { opacity: [0, 1] },
    { duration: FADE_IN_MS, easing: 'ease-out' },
  );
};

type CrossFadeProps = {
  contentRef: RefObject<HTMLDivElement | null>;
  isBeingEdited: boolean;
  enabled: boolean;
  children: ReactNode;
};

/**
 * Fades a row's line out as its fields fade in, and the other way. A class,
 * because only a class is told of a change before the document has it, while
 * what is about to go can still be copied.
 */
class CrossFade extends Component<CrossFadeProps> {
  private drawn = false;
  private frame: number | undefined;

  override componentDidMount() {
    // A new row that opens at once was never seen closed.
    this.frame = requestAnimationFrame(() => {
      this.drawn = true;
    });
  }

  override getSnapshotBeforeUpdate(previous: CrossFadeProps) {
    const { contentRef, enabled, isBeingEdited } = this.props;
    const content = contentRef.current;
    return this.drawn &&
      enabled &&
      content !== null &&
      previous.isBeingEdited !== isBeingEdited
      ? pictureOf(content)
      : null;
  }

  override componentDidUpdate(
    _props: CrossFadeProps,
    _state: unknown,
    picture: HTMLElement | null,
  ) {
    const content = this.props.contentRef.current;
    if (picture !== null && content !== null) crossFade(content, picture);
  }

  override componentWillUnmount() {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
  }

  override render() {
    return this.props.children;
  }
}

/**
 * What a row of an `ArrayField` shows, in a box that grows and shrinks by its
 * real height when the content does, and cross-fades between the row's line
 * and its fields.
 *
 * A row that is edited in a dialog does neither: it morphs into the dialog,
 * and has to be at its full size to be measured on the way back.
 */
export function ArrayFieldRowContent({
  isBeingEdited,
  opens,
  hasEditor,
  children,
}: Readonly<{
  isBeingEdited: boolean;
  /** The row is one that is being added, and opens from nothing. */
  opens: boolean;
  hasEditor: boolean;
  children: ReactNode;
}>) {
  const contentRef = useRef<HTMLDivElement>(null);
  const skipAnimations = useShouldSkipAnimations();
  useSmoothHeight(contentRef, {
    enabled: !hasEditor,
    opens,
    revealsFocus: true,
  });
  return (
    <CrossFade
      contentRef={contentRef}
      isBeingEdited={isBeingEdited}
      enabled={!hasEditor && !skipAnimations}
    >
      <div ref={contentRef} className="w-full min-w-0">
        {children}
      </div>
    </CrossFade>
  );
}
