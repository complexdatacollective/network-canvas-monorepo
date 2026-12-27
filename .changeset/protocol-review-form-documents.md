---
'@codaco/protocol-review-worker': patch
---

The protocol reference given to the reviewing model describes a form as it is now stored: one localized Markdown string in `content`, which places each field as a field block. It also describes conditional sections, which the model is told to keep exactly as written while it edits the words inside their cases. The reference also says that a conditional section cannot depend on a field inside it, or on a field in another case of a conditional section that contains it.
