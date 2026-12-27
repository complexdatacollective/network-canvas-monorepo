/** What the items of the map report. It stays the same between two renders, so
 * that an item is drawn again only when it looks different. */
export type ItemHandlers = Readonly<{
  open: (itemId: string) => void;
  openMenu: (itemId: string) => void;
  /** Every movement of a drag, and the one that starts it. A map that cannot be
   * changed has no drag. */
  drag?: (stageId: string, event: PointerEvent) => void;
  endDrag?: (stageId: string, cancelled: boolean) => void;
}>;
