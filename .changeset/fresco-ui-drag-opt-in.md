---
'@codaco/fresco-ui': minor
---

In `useDragAndDrop`, `getItems` and `announcedName` are now optional. A collection's items are drag sources only when `getItems` is given, and the collection is a drop target only when `onDrop` is given. Before, every item of a collection that was given drag and drop hooks could be dragged, so a collection that only accepted drops still needed a `getItems` function. A collection that is not a drop target no longer sets `data-drop-target-over`, `data-drop-target-valid` and `data-dragging` to `false` on the element around its items: the attributes are absent. `announcedName` is used only for drops. It is also optional in `useDropTarget`. A drop target without it has no `aria-label` of its own, and a keyboard drag describes it by its position alone.

Pressing Enter on a drag source from `useDragSource` now activates it once. Before, a native control such as a `<button>` was clicked twice, once by the drag source and once by the browser. An element that is not a native control, such as a `div` with `role="button"`, is still clicked by the drag source, and the key press is then marked as handled. As a result, pressing Enter on a draggable `Collection` item now selects it, where before the item was selected and then deselected by the same key press.
