---
'@codaco/architect': patch
---

Architect no longer crashes for people whose Chrome is set to always translate English. Architect is already shown in your own language, but it told the browser the page was English while it was loading, so Chrome translated it anyway, and the app then stopped with an "insertBefore" error. Architect now gives your language to the browser before the page finishes loading, so Chrome no longer translates it.
