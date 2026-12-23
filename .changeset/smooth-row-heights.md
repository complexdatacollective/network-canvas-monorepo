---
'@codaco/fresco-ui': patch
'@codaco/architect': patch
---

When an item of a list opens for editing in place, or closes again, its text is no longer stretched during the animation. The item now grows and shrinks to its new height while its summary and its fields fade into each other, and the items below it move with it. This applies to every `ArrayField` in `@codaco/fresco-ui`.

In Architect, the settings that open under a form field, a file or a logic block, or from a label, a dynamic attribute, a function or logic in text, now grow and shrink smoothly when their contents change, for example when an option is opened or the "Validation" section is switched on. Settings that open from a label, a dynamic attribute, a function or logic in text stop growing at the edge of the window and scroll from there. In `@codaco/fresco-ui`, `BlockShelf` does this for the settings of a block, and `PopoverContent` does it when it is given the new `followsContent` prop.

All of these changes happen at once for people who prefer reduced motion.
