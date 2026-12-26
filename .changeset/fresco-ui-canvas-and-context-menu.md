---
'@codaco/fresco-ui': minor
---

Add the parts of an editor that shows its content on a canvas:

- `canvas/CanvasViewport`, `canvas/usePanZoom`, `canvas/useCanvasZoomButtons` and `canvas/spatialNavigation` make a canvas that a person can pan and zoom with a mouse, a trackpad, touch or the keyboard. They were part of the Family Pedigree interface of `@codaco/interview`.
- `ContextMenu` is a menu that opens with a right click or a long press, and takes the items of `DropdownMenu`. `openContextMenuAt` opens it from a button or a key.
- `utils/scrollParent` finds the element that scrolls to show another element.
- `stages/StageBadge` shows the icon of a stage type on a disc in the color of that type.

Changes to existing components:

- `Collection` has an `itemsContainControls` property, for items that contain controls such as a menu button. The collection is then a grid for assistive technology, because an option of a list box cannot contain a control.
- `useDragSource` has an `announcements` option, which replaces the English messages of a keyboard drag, and a `touch` option. With `touch: false`, a finger does not drag the element, and a mouse or a pen still does. Escape now also cancels a drag that was started with a pointer.
- `PageHeader` has `actions` and `status` properties, and `subHeaderText` accepts any React node. Its heading is now the element that receives focus after a change of route.
- `navigation/RouteFocus` ignores headings on pages that a router keeps in the document but hides. It also exports `findRouteFocusTarget` and `isShown`.
- `EnclosingHeadingLevel` accepts `h1`, for sections directly under the title of a page.
- In a dialog, a long error message no longer pushes the buttons out of shape.
- The language menu of `LocaleSwitcher` is never taller than the space on the screen.
- `downloadBlob`, from `utils/saveBlob`, downloads a file without a dialog that asks where to save it.
- An `acknowledge` dialog no longer needs `actions`. Without them, its button says "OK".
