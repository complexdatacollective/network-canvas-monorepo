---
'@codaco/fresco-ui': major
---

Removed `toastVariants` and `variantIcons` from `@codaco/fresco-ui/Toast`. Nothing outside the toast itself used them; to show a toast, use `useToast` and `Toaster` as before. Added `popupPresence` to `@codaco/fresco-ui/motion`: the Motion props with which a popover, a tooltip or another popup attached to a control opens and closes. Added `floatingBorderVariants` to `@codaco/fresco-ui/styles/controlVariants`: the width of the border of a floating surface, such as a toolbar or a popover, which is also given as the `--floating-border-width` CSS variable.
