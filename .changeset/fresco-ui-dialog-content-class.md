---
'@codaco/fresco-ui': minor
---

`Dialog` and the dialogs opened with `useDialog` take a new `contentClassName`,
which adds classes to the scrolling element that contains the description and the
children. A dialog that contains a scrolling region of its own can pass
`flex flex-col`, so that the region shrinks and the rest of the content stays in
view.
