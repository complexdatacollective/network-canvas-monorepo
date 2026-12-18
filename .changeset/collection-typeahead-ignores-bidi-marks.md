---
'@codaco/fresco-ui': patch
---

Type-ahead in a collection now ignores bidi formatting characters in an item's text. These include the right-to-left mark (U+200F) and the isolates that are placed around each value in a right-to-left sentence. The characters are invisible, so an item whose text begins with one of them is now found when someone types the item's first letter. An item's `textValue` no longer contains these characters.
