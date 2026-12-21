---
'@codaco/architect': patch
---

Rules about the options of an attribute now read correctly in Architect's lists of rules and in the printable protocol summary.

- In a rule about an attribute that is answered with one option, such as an ordinal attribute, the options after "includes" are now joined with "or". The rule matches an answer that is any one of these options, but its description used to join them with "and", which described a different rule.
- The value of an option that the attribute no longer has, or of an option that has no label, is now shown exactly as it is stored. It used to be read as Markdown, so a value such as `_other_` was shown as "other" in italics.
- When a note or a refusal in Architect puts names in quotation marks, such as the names of the stages that read a pedigree, or the option values that a rule compares answers with and that the attribute no longer offers, it now uses the quotation marks of Architect's language.
