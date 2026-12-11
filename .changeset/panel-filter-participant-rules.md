---
'@codaco/network-query': patch
'@codaco/protocol-validation': patch
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

A rule about the participant in the filter of a Name Generator side panel now works. Such a panel lists people from the interview's own network, and the rule keeps or removes all of them: when all rules must match, the panel lists nobody unless the participant matches the rule, and when any rule can match, the panel lists everyone when the participant matches it. The interview used to ignore these rules.

A side panel that lists the rows of a data file cannot use a rule about the participant, and protocol validation now refuses one there. When a schema 8 protocol is migrated, these rules are removed from such panels and from the filters of stages, where the interview always ignored them, so the interview behaves as it did before.

- `@codaco/network-query`: `filter` tests ego rules against the network's `ego`.
