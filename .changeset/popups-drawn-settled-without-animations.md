---
'@codaco/fresco-ui': patch
---

When animations are turned off, popovers, tooltips, menus, modal backdrops,
the slider value bubble and the data table's floating bar now appear fully
drawn as soon as they open. Before, they were transparent for one frame, so an
automated test or accessibility check that ran straight after opening one
could find it hidden. With animations on, they still fade in as before.
