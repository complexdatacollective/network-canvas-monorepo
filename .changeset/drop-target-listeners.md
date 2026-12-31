---
'@codaco/fresco-ui': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

Areas that accept dragged items now remove their event listeners when they are disabled or removed from the page. Previously, some of these listeners stayed behind, and more were added each time that an area was enabled again or renamed, so the position of the area was measured more often than necessary during a drag. In `@codaco/fresco-ui`, the position that is stored for a drop target is now also updated after scrolling or resizing when the target was disabled at first.
