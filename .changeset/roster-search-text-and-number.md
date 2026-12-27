---
'@codaco/protocol-validation': patch
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

The search of a Name Generator for Roster Data stage now uses only Text and Number attributes. Architect offers only these attributes in the search settings of the stage, and a search during an interview no longer matches the answers to attributes of other types. When a protocol is migrated to schema 9, attributes of other types are removed from the search settings. If a stage was searched only by such attributes, its search is turned off.
