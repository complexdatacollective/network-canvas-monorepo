---
'@codaco/fresco-ui': minor
---

An app can use `SiteNavigation` as its own header. `product` shows the icon and the name of the app in place of the Network Canvas logo, marks the app as the current one in the Software menu and leaves out "Get started". It also closes the compact menu when a control outside the menu is pressed or takes the focus, and returns the focus to the menu button after a link is followed. `renderProductLink` makes the icon and the name a link to the first page of the app. `menuBar` places the menus below a bar that is not as wide as the window, and `menusOpenOn="click"` keeps the menus closed when the pointer passes over them. These properties are for the `header` layout only. The `--site-navigation-page-height` custom property limits the height of the compact menu on a page that is lower than the window. The header looks and behaves as before without these properties. `SiteNavigationProps` is now a union of the layouts.
