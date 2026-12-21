---
'@codaco/network-query': patch
'@codaco/protocol-validation': patch
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

A rule about the participant in the filter of a Name Generator side panel now works. Such a panel lists people from the interview's own network, and the rule keeps or removes all of them: when all rules must match, the panel lists nobody unless the participant matches the rule, and when any rule can match, the panel lists everyone when the participant matches it. The interview used to ignore these rules.

A side panel that lists the rows of a data file cannot use a rule about the participant, and protocol validation now refuses one there. When a schema 8 protocol is migrated, these rules are removed from such panels and from the filters of stages, where the interview always ignored them. The other rules of the filter and its join are kept. A filter whose rules were all about the participant is removed, so it no longer limits whom its stage or side panel shows. Under schema 8 such a filter showed everyone if its rules were joined with `AND`, and no one otherwise, so it now shows everyone in both cases.

- `@codaco/network-query`: `filter` tests ego rules against the network's `ego`.
