---
'@codaco/fresco-ui': minor
---

In `useDragAndDrop`, `getItems` and `announcedName` are now optional. A collection's items are drag sources only when `getItems` is given, and the collection is a drop target only when `onDrop` is given. Before, every item of a collection that was given drag and drop hooks could be dragged, so a collection that only accepted drops still needed a `getItems` function. A collection that is not a drop target no longer sets `data-drop-target-over`, `data-drop-target-valid` and `data-dragging` to `false` on the element around its items: the attributes are absent. `announcedName` is used only for drops. It is also optional in `useDropTarget`. A drop target without it has no `aria-label` of its own, and a keyboard drag describes it by its position alone.

Pressing Enter on a drag source from `useDragSource` now activates it once. Before, a native control such as a `<button>` was clicked twice, once by the drag source and once by the browser. An element that is not a native control, such as a `div` with `role="button"`, is still clicked by the drag source, and the key press is then marked as handled. As a result, pressing Enter on a draggable `Collection` item now selects it, where before the item was selected and then deselected by the same key press.

Every option of a `Collection` whose `selectionMode` is `single` or `multiple` now has an `aria-selected` attribute, which is `"false"` when the option is not selected. Before, an option that was not selected had no `aria-selected` attribute, so a screen reader could not announce it as not selected. A collection whose `selectionMode` is `none` still sets no `aria-selected` attribute.

While the label of a `Node` is revealed, pressing Escape closes the label wherever focus is on the page. The key press is then marked as handled and is not passed on to other elements, although key handlers given to the node itself still receive it first. As a result, a `Collection` around the node no longer also clears its selection. Before, if a press and hold had revealed the label while focus was on another item of the collection, the same Escape closed the label and cleared the selection.

Holding down Space or Enter on a `Collection` item now selects or deselects it once. Before, the selection changed again with each keydown event that the browser repeated while the key was held down.

In a `Collection` whose selection is controlled, a range selected with Shift now keeps its starting point once the owner has applied the new selection through `selectedKeys`. Before, the starting point was lost with each change. Reversing a range with Shift and an arrow key then left the far end of the range selected, and each tap with Shift held started a new range from the item that had focus.
