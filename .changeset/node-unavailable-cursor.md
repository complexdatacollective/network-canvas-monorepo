---
'@codaco/fresco-ui': minor
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

The pointer now shows the "not allowed" cursor over a disabled `Node` in `@codaco/fresco-ui`, so a node still looks unavailable when its custom shape is drawn in greys or fixed colours. The class that draws a disabled node is exported as `NODE_UNAVAILABLE_CLASS`.

In an interview, the nodes that cannot be tapped during a Sociogram task, and the people who cannot be chosen in a Family Pedigree, use the same class and show the same cursor.
