---
'@codaco/fresco-ui': patch
---

When animations are turned off, the following now appear fully drawn as soon
as they open or are added: popovers, tooltips, menus, modal backdrops, the
slider value bubble, the data table's floating bar, a block's settings shelf
in the rich text editor, the fill of a selected toggle button, rows added to
an array field, items added to a collection, the site navigation's menus, the
navigation drawer and segments added to a segmented toolbar. Before, each was
transparent, collapsed or off the screen for one frame, so an automated test
or accessibility check that ran straight after it appeared could find it
hidden. With animations on, they still animate in as before.
