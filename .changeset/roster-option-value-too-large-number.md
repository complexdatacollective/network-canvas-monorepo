---
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

A value such as `1e999` in a CSV data file now selects the categorical or ordinal option that has the same value. Previously, it was read as an infinite number, so the option was not selected.
