---
'@codaco/protocol-validation': minor
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

Architect keeps the blank lines that you add in the text editor. Previously, a blank line between two paragraphs was removed when the text was saved, so the stage did not show as changed and the line was missing during the interview. A blank line is kept wherever there is text, a field, a file or a conditional section both before and after it. Blank lines at the very start or end of the text are still removed.

In `@codaco/protocol-validation`, `BLANK_LINE_MARKDOWN` is the markdown of a blank line, and `isBlankMarkdown` tests whether markdown contains nothing but blank lines and white space.
