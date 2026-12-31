---
'@codaco/fresco-ui': minor
'@codaco/tailwind-config': minor
'@codaco/background-creator': patch
---

Shared components are easier to read in the dark theme.

- Several components that were too dark or too pale in the dark theme have been corrected: switches, the arrow of native select fields, the border of the list of a select field, links in alerts, `Tag` with `light`, the `soft` and `gradient-outline` buttons, destructive buttons that have no fill, conditional text in the rich text editor, and the menus and current links of `SiteNavigation`.
- `ThemeSwitcher` has two new properties. `renderTrigger` replaces the button that opens the menu with an element supplied by the app. `size` sets the size of the button on a wide screen.
- An element with `data-theme="light"` now keeps the light colors when it is inside a page that has the dark theme.
- Tailwind's `dark:` variant now follows the `data-theme` attribute instead of the setting of the device. It applies to an element with `data-theme="dark"` and to everything inside it, also on a light page. It does not apply to an element with `data-theme="light"` or to anything inside it.
