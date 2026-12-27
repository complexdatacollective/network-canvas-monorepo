---
'@codaco/network-query': patch
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

A rule that checks whether an attribute **contains** a value no longer matches an attribute that has not been answered, and a rule that checks whether it **does not contain** the value always matches one. Previously, the missing answer was compared as the word "undefined" or "null", so an unanswered attribute could match a rule such as **contains** "fine".
