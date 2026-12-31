---
'@codaco/fresco-ui': patch
---

`RouteFocus` announces the title of the page that arrives, and gives it the focus, while the page that was left is still being animated out. Before, it could announce the title of the page that was left. Such a page is marked with the attribute `data-leaving`.
