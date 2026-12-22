---
'fresco': patch
---

When you download a CSV file from the Participants page, the Interviews page or the activity feed and open it in a spreadsheet, the values in the file can no longer run as formulas. An apostrophe (`'`) is added before any value that starts with `=`, `+`, `-`, `@`, a tab or a carriage return, in the same way as in exported interview data. When you import an exported participant list, Fresco removes the apostrophe, so identifiers and labels keep their original values.
