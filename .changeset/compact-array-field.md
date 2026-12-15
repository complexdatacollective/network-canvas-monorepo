---
'@codaco/fresco-ui': minor
'@codaco/architect': patch
---

`ArrayField` in `@codaco/fresco-ui` has a `density` prop. With `density="compact"`, the rows have less padding and sit closer together, and each drag handle is a 24 px wide target, so that it stays large enough to use when the rows are close together.

In Architect, the list that puts the values of an attribute in order in a sort rule now uses the compact rows, so a sort rule takes up much less space.
