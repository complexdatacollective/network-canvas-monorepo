---
'@codaco/fresco-ui': patch
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

The published builds of `@codaco/fresco-ui` and `@codaco/interview` are now
compiled with the React Compiler, which avoids unnecessary rendering. Fresco
installs these builds, so its interview screens and its shared controls are now
compiled in the same way as they already were in Architect and Interviewer.
Nothing changes in Architect or Interviewer.

For developers: the builds import `react/compiler-runtime`, which is part of
React 19. The exports, the types and the supported React versions have not
changed. In `@codaco/fresco-ui`, only the modules that declare `'use client'`
are compiled, so a server component can still render the other modules.
