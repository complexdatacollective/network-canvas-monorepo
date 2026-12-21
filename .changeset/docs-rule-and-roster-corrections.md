---
'@codaco/documentation': patch
---

Corrections to the documentation about rules and encrypted attributes:

- The Network Filtering and Skip Logic pages now say what an _includes_ rule with several options matches. For a categorical variable, all of the rule's options must be selected. For an ordinal variable, the answer must be one of them. An _excludes_ rule matches only if none of its options is selected, which is also the case when the question has not been answered.
- The Anonymisation page no longer says that a side panel that adds nodes from a data file can compare the answers to an encrypted attribute. No column of a data file can be mapped to an encrypted attribute, so the filter of such a panel can't use one. The page also says that migrating a schema 8 protocol to schema 9 removes every rule about an encrypted attribute from the filters of these panels, including rules that only check whether the attribute is answered.
- The extended example on the Skip Logic page now describes in words the five rules that its screenshot shows, one for each option for relatives, of which any one can match. It also explains why a single rule that Relationship _includes_ all five options would not work: each alter has only one Relationship option selected.
- The extended example on the Skip Logic page now also describes a stage about biological siblings, which is shown if the participant named an alter whose Relationship includes 'sibling' and whose Relatedness includes 'biological'. The example that it replaces asked for an alter with any one of several Relationship values and the Relatedness 'biological', which an _includes_ rule with several options can't express. With **All rules must match**, one alter must match every rule, and an _includes_ rule with several options of a categorical variable matches only if all of those options are selected.
