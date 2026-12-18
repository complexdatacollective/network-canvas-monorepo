---
'@codaco/fresco-ui': minor
---

`Collection` has a new `movingInKeys` prop. It lists the keys of items that move into the collection from another element on screen, using a layout animation that both elements share through `layoutId`. These items are added without the collection's enter animation, so they keep their size and opacity as they move. A collection clips its items to its scroll area, so the element that each item moves from stays fully visible, on top of the item, until the item arrives. Other items are added with the enter animation, as before.
