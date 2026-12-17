---
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

On name generator and roster stages that limit how many people can be added, participants can no longer add more than the limit. Before, when names were encrypted, a participant could add another person while an earlier one was still being saved, and both were added. Once a name generator reaches its limit, people already named for another question on the same stage can still be dragged from a side panel onto the current question, because adding them does not take the stage past its limit.
