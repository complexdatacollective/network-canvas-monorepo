---
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

On name generator and roster stages that limit how many people can be added, participants can no longer add more than the limit. Before, when names were encrypted, a participant could add another person while an earlier one was still being saved, and both were added.
