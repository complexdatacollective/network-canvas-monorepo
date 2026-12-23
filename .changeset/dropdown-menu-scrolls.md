---
'@codaco/fresco-ui': patch
---

A `DropdownMenu` that is taller than the space available for it now scrolls inside its border, in a `ScrollArea`, instead of running past the edge of the window. A `ScrollArea` with `role="presentation"` cannot take focus, unless it is given a `tabIndex`: ARIA ignores that role on an element that can take focus.
