---
'@codaco/fresco-ui': minor
---

An app can use `SiteNavigation` as its own header. `product` names the app beside the logo, marks it as the current one in the Software menu and leaves out "Get started". It also closes the compact menu when a control outside the menu is pressed or takes the focus, and returns the focus to the menu button after a link is followed. `menuBar` places the menus below a bar that is not as wide as the window, and `menusOpenOn="click"` keeps the menus closed when the pointer passes over them. The three properties are for the `header` layout only. The `--site-navigation-page-height` custom property limits the height of the compact menu on a page that is lower than the window. The header looks and behaves as before without these properties. `SiteNavigationProps` is now a union of the layouts.
