---
'@codaco/protocol-review-worker': patch
---

The protocol reference given to the reviewing model describes sort rules by dynamic attributes and functions, as schema 9 stores them now. The model is told to use the contextual attribute `existingOrder` to sort nodes by the order in which they were added, instead of the property `*`, which schema 9 refuses. Before the model removes a variable, it also checks the sort rules that may refer to it.
