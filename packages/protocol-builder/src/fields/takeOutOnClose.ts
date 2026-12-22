/**
 * Takes out of the text what a popup's close takes out (a block or logic just
 * put in, a function's pill left incomplete), once the keyboard has settled
 * where the press or focus that closed the popup sent it. `remove` is told
 * whether to take the keyboard back into the text (`focus`): not if the
 * popup closed because the keyboard went to something else on the page,
 * such as the stage's name or another line of the text, where what the
 * researcher types next then goes.
 */
export type TakeOut = (
  remove: (focus: Readonly<{ focus: boolean }>) => void,
) => void;

/**
 * For a close by the popup's own controls, or by Escape: what the close takes
 * out is taken out at once, with the keyboard back in the text.
 */
export const takeOutNow: TakeOut = (remove) => remove({ focus: true });

/**
 * What the keyboard is in while it is in a popup: the popup's own element,
 * or, for a popup that opens lists of its own over the page, anything that
 * says which elements are in it or in them.
 */
type PopupElements = Readonly<{ contains: (element: Element) => boolean }>;

/**
 * Whether the keyboard went to something outside `popup` (Base UI's
 * `reason` and `event` for the close): focus moved out of it to another
 * control, or a press outside it put focus in one. Read once the press has
 * landed (`pressStillToLand`).
 */
const keyboardWentElsewhere = (
  reason: string,
  event: Event | undefined,
  popup: PopupElements | null,
): boolean => {
  const target = event?.target;
  const to =
    reason === 'focus-out'
      ? event instanceof FocusEvent
        ? event.relatedTarget
        : null
      : reason === 'outside-press' && target instanceof Node
        ? (target.ownerDocument?.activeElement ?? null)
        : null;
  return (
    to instanceof Element &&
    to !== to.ownerDocument.body &&
    !(popup?.contains(to) ?? false)
  );
};

/**
 * Whether the press that closed the popup has yet to land: to move focus
 * and put the caret where it was made. Base UI closes a popup on a mouse
 * press at its `click`, after both. On a touch screen it closes at the
 * press's `mousedown` (or as a touch moves), whose default action moves
 * focus and puts the caret only after the close. Anything taken out of the
 * text before that moves what was below it into the place that was
 * pressed, so the caret would land in a different line.
 */
const pressStillToLand = (reason: string, event: Event | undefined) =>
  reason === 'outside-press' && event !== undefined && event.type !== 'click';

/**
 * How the popup's close (Base UI's `reason` and `event`) takes out what it
 * takes out of the text (`TakeOut`). A press still to land is waited for:
 * its default action, which moves focus and puts the caret, runs as its
 * event finishes. What the close takes out is taken out as the press's
 * `click` begins, before anything acts on it, as it is for a mouse press
 * (a press on Undo then undoes what it would after a mouse press). A press
 * that makes no click (a touch that moved) is waited for until the task
 * that dispatched it has finished.
 */
export const takeOutOnClose =
  (
    reason: string,
    event: Event | undefined,
    popup: PopupElements | null,
  ): TakeOut =>
  (remove) => {
    const settle = () =>
      remove({ focus: !keyboardWentElsewhere(reason, event, popup) });
    const view =
      event?.target instanceof Node
        ? event.target.ownerDocument?.defaultView
        : null;
    if (
      !pressStillToLand(reason, event) ||
      view === null ||
      view === undefined
    ) {
      settle();
      return;
    }
    let settled = false;
    const landed = () => {
      if (settled) return;
      settled = true;
      view.removeEventListener('click', landed, true);
      view.clearTimeout(finished);
      settle();
    };
    view.addEventListener('click', landed, true);
    const finished = view.setTimeout(landed, 0);
  };
