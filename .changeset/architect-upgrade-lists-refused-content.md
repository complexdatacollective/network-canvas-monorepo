---
'@codaco/architect': patch
---

When a schema 8 protocol cannot be migrated because something that schema 9
requires is empty in it, such as a prompt, an option value or an attribute
name, Architect now says so. It lists each problem with the stage and prompt,
or the type, attribute and option, where the problem is. Correct them in the
version of Architect that was used to make the protocol, then open the
protocol again. Nothing is saved.
