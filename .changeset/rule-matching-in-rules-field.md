---
'@codaco/architect': minor
---

In skip logic and in filters, the choice between "All rules must match" and "Any rule can match" is now part of the list of rules. It was a separate setting below the list.

- If all rules must match, the rules are shown as one block, with "and" between them.
- If any rule can match, the rules are shown as separate cards, with "or" between them.
- When you add a second rule, "All rules must match" is selected. Before, nothing was selected, and the stage could not be saved until you made a choice.
- The border of a rule that has a problem is easier to see.
