---
'@codaco/fresco-ui': major
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/background-creator': patch
'fresco': patch
'@codaco/interviewer': patch
---

Buttons without a chosen colour now take their text colour from the area around
them and a fill close to that area's background, so they stay readable on any
background. In a family pedigree interview, the buttons in the progress list
are now in the primary colour. In a narrative interview, the button that opens
the list of presets now looks like the selected button in every other toolbar
while the list is open.

In `@codaco/fresco-ui`, the `dynamic` colour of `Button` and `IconButton` is
removed because `default` now behaves the same way: leave out `color` where you
passed `color="dynamic"`. A `link` button keeps the link colour; give it the
`text-current` class to match the text around it.
