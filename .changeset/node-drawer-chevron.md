---
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
'@codaco/fresco-ui': minor
---

When the drawer of people still to place (on bin stages and the sociogram) is
closed, it is a button in the centre of the bottom row. The button shows the
first few people in the drawer in the colour and shape of their node type, the
number of people left and an upward chevron. When the participant selects the
button, it grows into the open drawer, which has a close button on its corner.
On the sociogram the open drawer is on top of the canvas, on the Ordinal Bin
it slightly overlaps the bins, and on the Categorical Bin the bins move up to
make room for it. The open drawer shows up to three and a half people, and the
participant scrolls to see the others. When a stage starts, the drawer comes on
screen closed, pauses, and then opens. When the participant leaves the stage, the drawer
fades out with it. While the participant is dragging a person out of the drawer,
they can still put that person back. The drawer changes colour only while a
person is held over it. When the last person is placed, the drawer closes and
then leaves by the bottom of the screen. On the
sociogram it comes back when the participant drags a placed person, and it opens
while that person is over it. It also comes back when the participant returns a
person with Delete or Backspace. Screen readers
still announce how many people are left. On bin stages where people are placed by tapping, the drawer
stays open and has no close button, so the person being placed is always in
view.

`@codaco/fresco-ui` adds `NodeDropAnimation`, a decorative loop of a pointer
bringing a node down into a drop zone, for empty drop targets. `useDropTarget`
accepts `acceptsReturns`, which lets an item that was dragged out of a drop
target be put back into it.
