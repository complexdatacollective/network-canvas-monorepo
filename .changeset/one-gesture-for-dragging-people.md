---
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

On a touch screen, a node in a list that scrolls now shows the same feedback whenever a press on it is held still for a moment. Before, the feedback appeared only when holding the press would show the node's full label. It did not appear when holding the press let the node be dragged in the direction in which the list scrolls.

On a Sociogram stage where the participant positions nodes, a node that has already been placed can now be picked up from the keyboard with Ctrl+D or Alt+Space, in the same way as a node in the drawer. The arrow keys then move between the places where the node can be dropped, and Enter or Space drops it. Dropping it on the drawer puts it back in the drawer. When the node has not been picked up, the arrow keys still move it on the canvas, and Delete or Backspace still puts it back in the drawer.
