---
'fresco': patch
---

When you download a CSV file from the Participants page, the Interviews page or the activity feed and open it in a spreadsheet, the values in the file can no longer run as formulas. An apostrophe (`'`) is added before any value that starts with `=`, `+`, `-`, `@`, a tab or a carriage return, in the same way as in exported interview data. When you import a participant list, Fresco removes this apostrophe, so the identifiers and labels in an exported list keep their original values, even if you edit the list in a spreadsheet before you import it.
