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
background. In
`@codaco/fresco-ui`, the
`dynamic` colour of `Button` and `IconButton` is removed because `default` now
behaves the same way: leave out `color` where you passed `color="dynamic"`. A
`link` button keeps the link colour; give it the `text-current` class to match
the text around it.
