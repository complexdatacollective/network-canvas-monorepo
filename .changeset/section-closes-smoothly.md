---
'@codaco/fresco-ui': patch
'@codaco/architect': patch
---

A section that can be switched on and off now closes smoothly, in the same way as it opens. Previously, its contents disappeared at once. This applies to every `Section` in `@codaco/fresco-ui` that is `toggleable`. The fields of the section still leave the form as soon as it starts to close.
