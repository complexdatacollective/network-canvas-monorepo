---
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
'@codaco/fresco-ui': minor
---

When the drawer of people still to place (on bin stages and the sociogram) is
closed, it becomes a button at the start of the navigation toolbar. The button
shows the first few people in the drawer in the colour and shape of their
node type, the number of people left and an upward chevron. When the drawer is
open, it is in the centre of the bottom row and has a close button in its
top-right corner. When the last person is placed, the drawer is no longer
shown. It comes back when the participant drags a placed person towards it,
or returns one with Delete or Backspace. Screen readers still hear how many
people are left. On bin stages where people are placed by tapping, the drawer
stays open and has no close button, so the person being placed is always in
view.

`@codaco/fresco-ui` adds `NodeDropAnimation`, a decorative loop of a pointer
bringing a node down into a drop zone, for empty drop targets.
