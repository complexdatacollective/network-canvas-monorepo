---
'@codaco/architect': minor
---

In skip logic and in filters, a sentence above the rules now says how they are combined, such as "Show this stage if any of these is true". You choose "all" or "any" in the sentence. It was a separate setting below the list.

- The rules are now numbered lines of text under the sentence, and an error refers to a rule by its number.
- The line beside the rules is solid if all of them must match, and dotted if any of them can match.
- When you add a second rule, "all" is selected. Before, nothing was selected, and the stage could not be saved until you made a choice.
