# @codaco/tailwind-config

## 2.0.0

### Major Changes

- 9a7b577: Removed the `variable-pill-effect-border` utility and its `variable-pill-border-orbit` animation. Nothing in the design system uses them any more. If you need the animated border, copy the utility into your own stylesheet.

### Minor Changes

- c34db26: Node labels are easier to read. The node colors are adjusted, most of them darker, so their white labels stand out: all eight node colors now meet the WCAG AA contrast ratio of 4.5:1 for text, and the lighter half of each node stands out at 3:1 against the interview background. Nodes keep their two-tone diagonal.

  The node colors in the default and interview themes (`--node-1` to `--node-8`) are now derived from the brand colors rather than equal to them. The brand color Neon Coral is slightly lighter and less saturated, and Mustard, Neon Carrot, Sea Serpent, Kiwi and Paradise Pink shift in hue, so edge, ordinal and categorical colors, the destructive and warning colors, the loading spinner, Background Creator's color swatches, and generated background patterns built from them change color slightly too.

  In Architect, a read-only shape picker now tells assistive technology that its shapes are unavailable, matching the read-only type picker.

- 7caef22: Alerts in Architect, in the Interviewer and Fresco dashboards, and on the documentation site are quieter. An alert now has a light tint of its colour, a slightly darker line along its bottom edge, a smaller icon and a title in sentence case. The icons keep their illustrations in new colours. Each kind of alert has its own short animation that plays when the alert first comes into view, in Architect and during an interview alike. Nothing moves when reduced motion is turned on. Alerts during an interview keep their solid colours and their titles in capital letters, with slightly smaller icons. In Interviewer, the notice that appears while you review a finished interview now has the same solid look as the other alerts during an interview. Warnings during an interview now have white text. Links in an alert take the alert's colour in Architect and the dashboards, and the alert's own text colour during an interview.

  The banners across the top of Architect and Interviewer, such as the install banner and the notice that a protocol is open in another tab, now run the full width of the window with no border. The notice that a protocol is open in another tab is now a warning. The smaller alerts in Architect's editors, in protocol review and in preview now have the same size as the other alerts.

  Breaking: `Alert` no longer accepts the `appearance` prop. The tinted look that `appearance="soft"` gave is now the look of every alert outside the interview theme, so remove the prop. The default theme defines a new `--alert-tint` variable for the strength of the tint.

  Breaking: `Alert` no longer accepts the `density` prop, and the compact density is gone. A banner across the full width of an app uses the new `fullWidth` prop, which removes the rounded corners, the border and the margins. The new `dismissible` prop adds a close button, which hides the alert and calls `onDismissed`; `dismissLabel` sets the button's accessible name. `StorageRiskBanner` now takes `onDismissed` in place of `onDismiss`.

- e405448: Arabic text is now set in Readex Pro, a typeface that ships with the apps, so
  it looks the same on every device instead of depending on the fonts each one
  has installed. This applies to text marked as Arabic: an interface or
  interview shown in Arabic, and Arabic wording inside another language where
  the app knows its language. Text in every other language is unchanged,
  including languages such as Persian and Urdu that share the script.

  `@codaco/tailwind-config` adds `fonts/readex-pro.css`, and its themes add
  Readex Pro to the heading and body stacks for `lang="ar"` only. A host that
  imports `fonts/nunito.css` and `fonts/inclusive-sans.css` should import the
  new file beside them; without it Arabic falls back to a system font as
  before. Only the Arabic subset is declared (23 KB), and a browser fetches it
  only for a page that shows Arabic. Each theme now names the Latin face of its
  stacks as `--heading-face` and `--body-face`; a theme of your own that sets
  `--heading-font` or `--body-font` should set those too. The site navigation
  bundle ships the file in `dist/fonts/`.

- 92cf293: Reduced motion now follows `AnimationProvider`'s `reducedMotion` setting everywhere, not only in Motion components. `@codaco/fresco-ui/reducedMotion` adds `usePrefersReducedMotion()` (use it instead of Motion's `useReducedMotion()`, which reads only the operating system) and `prefersReducedMotion(node)` for code outside React. The provider marks the document root with `data-reduced-motion` when it overrides the system, and `@codaco/tailwind-config`'s `motion-reduce:` / `motion-safe:` variants and its global reduced-motion rule follow that mark. With the default setting nothing changes: motion follows the operating system's preference as before.
- 35cd87b: Shared components are easier to read in the dark theme.

  - Several components that were too dark or too pale in the dark theme have been corrected: switches, the arrow of native select fields, the border of the list of a select field, links in alerts, `Tag` with `light`, the `soft` and `gradient-outline` buttons, destructive buttons that have no fill, conditional text in the rich text editor, and the menus and current links of `SiteNavigation`.
  - `ThemeSwitcher` has two new properties. `renderTrigger` replaces the button that opens the menu with an element supplied by the app. `size` sets the size of the button on a wide screen.
  - An element with `data-theme="light"` now keeps the light colors when it is inside a page that has the dark theme.
  - Tailwind's `dark:` variant now follows the `data-theme` attribute instead of the setting of the device. It applies to an element with `data-theme="dark"` and to everything inside it, also on a light page. It does not apply to an element with `data-theme="light"` or to anything inside it.

- 5a706c9: Animations now share one small set of springs, so that similar movements have the same speed and bounce in every app. Some animations are faster or bounce less than before. `@codaco/fresco-ui/motion` exports the springs (`press`, `snap`, `pop`, `settle`, `heavy`, `bouncy` and `glide`), a short exit tween, stagger delays, a `reduced()` helper for reduced motion, and shared enter and exit variants. `@codaco/tailwind-config` no longer provides the `spring-*` utility classes; use the Motion springs instead.
- ad201b2: Every kind of stage now has one colour and one icon, the same in every app. Stages that do similar work share a colour family: naming people in coral reds, describing them in blues, sorting them in oranges, mapping in teal, finding ties in purples, reflecting in sea greens, and the screens that collect no network data in greys. Every colour carries a white icon at the WCAG AA contrast ratio of 4.5:1. Eight interfaces get new icons drawn in Lucide's style: Ego Form, Per Alter Form, Per Alter Edge Form, Sociogram, Network Composer, Narrative, Dyad Census and Tie-Strength Census.

  **Architect**

  - Each stage is drawn in its new colour and icon wherever Architect lists stages. Information stages are a lighter grey instead of charcoal.

  **Tailwind config (`@codaco/tailwind-config`)**

  - Adds `interfaces.css`, which `fresco.css` loads, with `--interface-<stage-type>` and `--interface-<stage-type>-contrast` tokens for each stage type and `--color-interface-*` aliases for Tailwind utilities. An app that keeps its own theme instead of `fresco.css` imports `colors.css` and then `interfaces.css`.

  **Fresco UI (`@codaco/fresco-ui`)**

  - **Breaking:** `STAGE_TYPES` in `stages/stageTypes` replaces `STAGE_TYPE_COLORS` and `STAGE_TYPE_ICONS`, mapping each stage type to its colour token and icon. `stageTypeColorStyle` now returns the stage type's `--interface-*` tokens instead of a palette colour, and `stageTypeIcon` returns the new icons. `StageBar` draws its segments in the new colours.

- 276e1ef: Adds the `text-match-parent` utility for text that takes its reading direction
  from its own content (`dir="auto"`), such as a name a researcher wrote. The text
  still reads in its own direction but stays on the side its container's text is
  on, so a name in Latin script inside a right-to-left interface no longer sits
  alone on the far left.

### Patch Changes

- 28ff7c6: Text in Arabic, Persian, Urdu and other languages written in the Arabic script
  no longer has its letters pulled apart in Safari. Small labels and buttons use
  a little extra space between letters, and Safari put that space inside words,
  where the letters of this script must join. It showed wherever a protocol's
  text or the interface was in one of those languages, on an iPad in particular.
  Text in these languages now takes no letter-spacing.

  Arabic set in the monospace style, such as Interviewer's status line, is now
  drawn in Readex Pro like the rest of the page, in place of a wider system
  font.

  `@codaco/tailwind-config`: `--font-monospace` now reads `--monospace-font`,
  which the theme sets for `lang="ar"`; a theme of your own may set it too.

- fae4bb6: Two fixes for text in a right-to-left interface.

  Code (`code`, `kbd`, `samp` and `pre`) is now always laid out left to right and
  kept apart from the sentence around it. Before, a file extension inside an
  Arabic sentence had its dot drawn on the wrong side: ".netcanvas" appeared as
  "netcanvas.".

  Text in a language written in the Arabic script is no longer slanted by the
  browser when a style asks for italic. The script has no italic, and the faked
  slant cut the top off the first letter of an italic placeholder in a text box.
  A typeface that has a real italic, such as the Latin faces, still uses it.

- ed8fef3: The elevation and inset-surface plugins no longer copy non-colour values into `--scoped-text`, `--scoped-bg` or `--inset-bg`. Font sizes such as `text-[12px]`, background sizes such as `bg-[length:200%_100%]`, gradients and `url()` images used to land in those variables, where elevation shadows, Badge text and inset shadows read them as colours. Colour classes, including `var()` values such as `bg-(--edge-color)`, behave as before.
- c097a07: A progress bar with no known amount of progress is now drawn. It showed only
  its empty track, with nothing moving on it: in Interviewer, while a protocol
  is being imported, while an export is being prepared, and while the app is
  being downloaded for offline use. The moving segment starts from the edge the
  bar fills from, which is the right in a right-to-left language and the top of
  a vertical bar. With reduced motion the bar is drawn still and faded.

## 1.5.1

### Patch Changes

- 56e16d0: Update third-party dependencies to their latest minor and patch releases, including Base UI 1.8, React Aria Components 1.21, Tiptap 3.31.4, Mapbox GL 3.32, Motion 13.4, Lucide 1.49, the Inclusive Sans and Nunito variable fonts 5.3, PostHog, Prisma 7.10 and Electron 43.7.
- d8c5523: The Studio stylesheet now includes the interview theme, so an interview hosted
  on a Studio page renders in its own colours.

## 1.5.0

### Minor Changes

- fb1b7ed: Add a shared protocol-card visual shell and animated emphasis border for Interviewer, Architect, and website previews. `Collection` can also preserve native link and button semantics and run fuzzy filtering synchronously when a rendering environment does not support the default search worker.

  `Collection` now seeds its store with the initial items, so server-rendered and statically exported markup contains the items rather than the empty state. In native-item mode the item props only carry the keys the collection owns, so a consumer's own click handler survives either spread order, and keyboard drag handling is still forwarded.

  `Collection` accepts `scrollable={false}` for a collection laid out in the flow of a page that already scrolls: the items render in a plain container instead of a ScrollArea, so nothing is clipped at the collection's edges and no nested scroll region or tab stop is created. Virtualisation and the ScrollArea options are unavailable in that mode.

  The seeded store also starts in the collection's initial sort order, so server output and the first client render are sorted rather than in load order, and the virtualised renderer now finds its scroll viewport on mount even when nothing updates the store afterwards.

- 3abf9e4: Two new components for naming where a researcher is: `IdentityMark` and
  `navigation/TeamAndStudySwitcher`.

  `IdentityMark` gives an entity a stable visual identity — a monogram on a fill
  chosen by hashing the entity's id. The fill derives from the id alone, so the
  same entity is the same colour in every session with nothing persisted, and
  renaming it never recolours it. The fill and foreground pairings are measured
  rather than assumed: mustard, sea green and sea serpent take the dark
  foreground, because white on them is 1.82:1, 2.27:1 and 2.23:1. The mark is
  `aria-hidden` — every caller renders the entity's real name beside it.

  `TeamAndStudySwitcher` is the control that names the team whose work is on
  screen and the study open inside it, and moves between siblings of either. One
  component rather than a frame composed around separate switchers: the frame and
  the segments have to agree about radius, height and where a painted surface
  stops, and as separate components they disagreed about each in turn. The frame
  owns the border, the radius and the clip; the segments have no corners of their
  own.

  It is a listbox rather than a menu, so opening lands on the entity you are
  already in rather than on the first sibling. The trailing command sits in the
  popup but outside the list, so the list holds only options — and the command
  is still reachable, one Tab from the open list. A segment with nothing to
  switch to and no command renders inert rather than taking a tab stop, and a
  loading segment reserves the space its name will take, so the header does not
  reflow. Which presentation a segment is in follows a container query, not the
  viewport.

  A segment's status is `ready` or `loading`, and there is no failure state.
  A list that could not be read is the host's to report: one switcher carrying
  its own error surface would put a second, quieter account of the same outage
  beside the one the application already makes.

  The trigger's accessible name is one interpolated message the host supplies
  through `accessibleName`, rather than two separately translated strings this
  component joins. Word order is a property of the sentence — English wants
  "Team SONIC Lab" and Japanese the equivalent of "SONIC Lab team" — and no
  order the component picks is right everywhere. It defaults to the previous
  output, and warns in development when a supplied label does not contain the
  visible name, which a control's accessible name has to (WCAG 2.5.3).

  The listbox is rendered even when the list is empty. Without one, Base UI
  moves `role="listbox"` onto the popup, which puts the trailing command inside
  the listbox — a structure that holds options and nothing else, and one a
  screen reader may skip or misannounce.

  The supporting line under a name keeps full strength on the selected row.
  Dimmed, it composites toward `--selected` and falls to 2.90:1 against it.

  Every text run in the control sits on its caps and baseline rather than on its
  line box, matching the rest of the library. Two spacings that the leading used
  to provide by accident — between the kicker and the name, and between a name
  and its supporting line — are now stated, and a name that has to shorten clips
  sideways only, because a cap-height box would otherwise lose its descenders.

  The type scale gains `text-2xs`, one step below `xs`, for the small uppercase
  labels that qualify a value rather than being one.

  `@codaco/tailwind-config` ships alongside because the components need its CSS:
  a `--text-2xs` step below `xs`, for the small uppercase word above each name,
  and a radius scale that now derives every step from `--radius-base`. That
  second change is a fix — only the bare `rounded` utility followed a theme
  before, so `rounded-sm` and the rest resolved at `:root` and every themed
  region got the default theme's numbers.

  Interviewer's update indicator takes the default pill size. It was the only
  caller asking for `sm` — Architect's equivalent asks for `md` — so the same
  indicator was drawn at two sizes in the two apps for no stated reason. It is
  `md` in both now. The patch is here rather than in a changeset of its own
  because the size it lands on is `Pill`'s, and the two move together.

- 3f54d21: A destructive ink for tinted surfaces, `--destructive-strong`, declared in
  every theme.

  `--destructive` is a fill colour first. As text it clears WCAG AA on the page's
  own white (4.9:1) and fails on `--surface-accent` (3.8:1), so a required-field
  marker or an inline error line inside an accent surface was hard to read. The
  new variable is that colour moved toward the reader's own `--text` until it is
  legible on the tint.

  Destructive text now has its own token, `--destructive-ink`
  (`text-destructive-ink`), so a surface can change the colour of its error text
  without touching `--destructive`, which is also the fill of destructive buttons
  and badges. Every theme declares `--destructive-ink` as its `--destructive`,
  plus `--surface-destructive` and `--surface-accent-destructive` (the latter
  defaulting to `--destructive-strong`), which Fresco UI's `Surface` sets the ink
  to, the same way it sets `--link`. An app can override
  `--surface-accent-destructive` when its accent surface needs a different ink.

  Both halves of the mixture are per-theme, so the mixture is declared in each
  theme scope beside the pair it reads — default light and dark, studio light and
  dark, and interview — rather than once in the `@theme` block. A custom
  property's `var()`s are substituted on the element the declaration sits on, so
  one copy at `:root` resolves against the light pair and cascades that single
  answer into every region below it: on the dark accent surface the error ink
  would land at 2.04:1, below the 3.44:1 of the plain `--destructive` it exists
  to improve on, where a mixture made in the dark scope reaches 4.63:1. It is the
  same rule that already makes `--surface-accent` and the radius scale redeclare
  themselves per theme.

  How far the fill travels is chosen per scope as well, because how far it has to
  travel depends on how light that scope's accent surfaces are. Measured on
  `--surface-accent` and then on the deeper `--surface-accent-1`: default light
  at 78% (5.00:1, 4.55:1), default dark at 70% (5.13:1, 4.62:1), studio light at
  78% (5.46:1, 4.83:1), studio dark at 56% (5.66:1, 4.66:1), and interview, whose
  accent surfaces are the darkest ground the token stands on anywhere, at 28%
  (5.31:1, 4.69:1).

  `--color-destructive-strong` maps to it, so `text-destructive-strong` and the
  other generated utilities work anywhere. Reading `var(--color-destructive-strong)`
  by hand does not: `@theme inline` substitutes the token into utilities at build
  time, but the alias itself is declared once at `:root`. Fresco UI's Colors
  story measures the ink in all five scopes: it fails if any of them inherits the
  default theme's, and it fails if any of them draws below 4.5:1 on its own
  first two accent steps.

  A boxed field error now draws its text in `--destructive-box-contrast`
  (`text-destructive-box-contrast`) on `--destructive`. Every theme declares it
  as its `--destructive-contrast` except the default dark theme, where white on
  the brightened red is 3.85:1 and the new token is a dark ink at 5.06:1. The
  same Colors story measures the box in every scope and fails below 4.5:1.

### Patch Changes

- 0968b01: Response options read in full in the categorical and ordinal bins. A researcher
  can write an option as a whole sentence — "Previously involved in the criminal
  legal system, but not currently" is an ordinary thing for a study to ask — and
  the bin now sizes that text to the room it actually has, a step at a time, in
  place of cutting it off mid-word. Where a bin is too small to hold every word
  even at the smallest readable size, the text fades at the edge rather than
  stopping without warning, and the whole option is still read out by a screen
  reader.

  Two ways an option could disappear entirely are fixed. In a tall window, an
  ordinal bin's heading could be pushed out through the top and bottom of its own
  panel, leaving a coloured band with nothing in it. In a narrow one, the labels
  were cut part-way through a line of text.

  A bin that holds people shows who is in it underneath the option, as before. It
  now steps aside when the option itself needs the room, instead of being cut in
  half, and comes back as soon as there is room again.

  Emphasis authored in an option — **bold** or _italic_ — now reads as emphasis
  against the label's own weight, and a screen reader is handed the words without
  the markdown around them.

## 1.4.0

### Minor Changes

- 05ea832: Add the everything bar component and the studio theme.

  `@codaco/fresco-ui` gains `navigation/EverythingBar`, the shared
  search-and-command surface specified for Network Canvas Studio: a ⌘K dialog
  with an ARIA combobox over app-supplied providers, fixed Go to / Commands /
  Documentation groups, rank-merged results with identity-stable highlighting,
  frontier-bounded pagination, reference-only recents with permission
  revalidation, and per-group error containment. It also gains `Kbd`, a semantic
  keyboard-key component used for the bar's chord and shortcut hints, and
  `ThemedRegion` now accepts `theme="studio"`.

  `@codaco/tailwind-config` gains the scoped studio theme: a light mode on
  subtly warmed paper and a midnight-blue dark mode, keyed off
  `[data-theme-studio]` with dark driven by the existing `[data-theme='dark']`
  attribute.

## 1.3.0

### Minor Changes

- e9a6522: The new `ui-disabled` and `ui-enabled` variants match both native and ARIA-disabled controls. `Button` uses these variants for availability-dependent styles, so overrides should use forms such as `ui-enabled:hover:…` instead of `hover:enabled:…`.

### Patch Changes

- 3e10128: Keep a category's name visible when the people in it have long names. In the
  Categorise People screen, each category circle summarises who it holds by naming
  the first person in it. A long enough name grew that summary past the circle and
  pushed the category's own name off the top edge, leaving a circle of text with
  nothing saying which category it was.

  The summary now shortens with an ellipsis instead of growing, the count of
  everyone else in the category stays on its own line so it survives the
  shortening, and both the category name and the summary sit inside the circle
  rather than running under its edge. Tapping the category still opens it to show
  everyone in full.

- 469d404: Scope the `focus-styles` transition to the outline properties it animates. `transition-all` captured every property on a `:focus-visible` element, re-tweening each frame of script-driven animations (a node's press scale, a dragged node's position) through a 200ms ease and smearing them visibly behind the input.

## 1.2.2

### Patch Changes

- c5f30fd: Restore the full-size interview type scale on tablets.

  The interview's viewport ramp for `--theme-root-size` rendered below the full
  `1rem` base for every viewport narrower than 1280px — sitting at its `0.9rem`
  floor (14.4px) up to tablet-portrait width and only climbing to 15.7px by iPad
  Pro landscape width — so tablets rendered the participant interview at the
  smallest text sizes in the product, with spacing and touch targets
  (checkboxes, radios) shrinking in lockstep below recommended minimum sizes.
  The ramp is now piecewise: phones keep the dense `0.9rem`-floored curve in
  both orientations, tablets (768–1280px) get the full `1rem` base — matching
  the interview's pre-July size and returning default form controls to the 24px
  WCAG 2.5.8 minimum — and displays at 1280px and above are unchanged.

  The interview theme also gains a 16px font-size floor for text-entry elements
  (text inputs, textareas, selects, and rich-text editors), expressed as
  `max(16px, 1em)` so explicitly larger sizes pass through. iOS Safari zooms the
  page when a focused editable element renders below 16px; with the phone-width
  type scale this made every form field a zoom trigger in browser hosts. Editable
  text in the interview now never renders below 16px at any viewport size. To
  support this, `SegmentedCodeField` now carries its text-size class on the
  segment group wrapper (segment inputs inherit), so the floor preserves its
  `lg`/`xl` sizes; computed sizes are unchanged.

- 8ff0e2d: Participants can now adjust the interview's text size.

  The Shell accepts a new `allowUserScaling` prop. When a host enables it (as
  Interviewer now does), the interview Navigation shows a settings menu with a
  "Text size" control offering 90%–130% of the default size. The chosen size
  scales the whole interview — text, spacing, and touch targets together, with
  every step of the fluid type scale changing by exactly the chosen percentage —
  takes effect immediately with the menu open for live preview, and lasts for
  the current session. The control is fully keyboard operable and announces its
  state to screen readers. Hosts can persist the choice across remounts with the
  optional `initialTextScale`/`onTextScaleChange` props; Interviewer uses them so
  an idle-lock/unlock cycle no longer resets a participant's chosen size.

  The standalone exit button has moved into the same settings menu as an
  "Exit interview" action. Hosts that provide neither an exit handler nor
  `allowUserScaling` render no settings menu.

## 1.2.1

### Patch Changes

- 1a3fe60: Improve node entry and display across interview interfaces. Synthetic `name`
  variables now use realistic personal names whenever their validation rules
  allow it, long labels wrap and truncate without distorting node shapes, and
  Network Composer quick add retains focus after submitting a node. Shared modal,
  form-field, and theme refinements support the updated Architect editing
  experience.

## 1.2.0

### Minor Changes

- 00e16c0: Refine interview typography scaling and unify the type-scale base.

  The shared Fresco theme now uses a single `0.9rem` base for `--theme-root-size`
  across product surfaces, and exposes a new `--theme-root-size-fluid` token — an
  opt-in `clamp()` ramp for presentation surfaces that want type and spacing to
  grow on wide or scaled-up displays. The participant interview adopts the shared
  `0.9rem` base and scales it with a continuous ramp (reaching ~`1rem` at typical
  screen sizes and up to `1.25rem` on large displays), replacing the previous
  three-step ramp. Dense product UI keeps a constant, compact base.

  Also fixes the scroll-to-bottom "ready" detection in scrolling forms
  (`useScrolledToBottom`): it now measures scroll position directly instead of
  relying on a zero-height sentinel's edge intersection, which some browsers
  (notably Firefox) fail to report when the form is scrolled to the exact bottom —
  so the "ready to continue" cue reliably appears.

- 711c77a: Add raised buttons, uppercase text styling, larger heading variants, and the supporting shared type-scale tokens for expressive product pages. Add the accessible Definition tooltip for inline terms, including touch activation.

### Patch Changes

- 0134e88: Reduce the default Fresco theme root scale so shared typography, spacing, and component dimensions render more compactly across consuming applications.

## 1.1.0

### Minor Changes

- 83dddd8: Add a canonical, oklch-derived default dark theme (`[data-theme='dark']`) to the Fresco design system; the previous default dark variant was broken and unused, so apps opting into dark mode now get a working, on-brand dark theme. Does not affect apps that never set `data-theme='dark'` (architect is light-only; interviewer uses the interview theme).
- 452549c: Add a compound `Tabs` component (Base UI-backed vertical tabs: import `Tabs` and `TabsPanel`; the rail is driven by a `tabs` array and renders its own active indicator).

  Add a reusable "glass" control treatment — a new `control-glass` utility and `--control-border-width` token in the Tailwind config — exposed as a Button `glass` variant and a `SegmentedSwitcher` `variant` prop (`'outline'` default, `'glass'` opt-in). `SegmentedSwitcher` now defaults to an outline-button treatment, gains an `xl` size, and has its outer height and active-pill radius harmonised with Button.

  `BaseField`'s inline layout is now driven by a container query rather than a viewport breakpoint, and `Table`'s `bodyScroll` region suppresses overscroll chaining (no rubber-band).

  `InputField` now applies the caller's `className` to the field wrapper only, not to the inner `<input>` — so a background/backdrop passed to the field no longer double-applies onto the input.

### Patch Changes

- c16a1d9: Emit NodeNext-compatible relative module specifiers in generated declaration files so TypeScript consumers can resolve package types without a bundled declaration rollup.
- 179952e: Add canonical localized site navigation and footer components, a shared animated link treatment for anchors, footer links, and link-style buttons, a canonical default text color, plus a shared public-site locale definition for edge routing and translation coverage.
- a37d0a2: Use slate blue for the default theme accent colour.
- 5c269b3: Adjusted the light theme's `--surface-2` colour token to
  `oklch(0.91 0.01 231.77)`.
- ebdd094: Derive default surface colors from the page background and align table headers to the bottom.

## 1.0.2

### Patch Changes

- 8ed4c07: Interview theme: define `--selected-contrast` (the foreground colour for the white `--selected` fill). Previously it inherited the default theme's value (`--accent-contrast`, white in the interview palette), so selected text/icons rendered white-on-white and were invisible.

## 1.0.1

### Patch Changes

- 36d29eb: Bump the global `hr` border opacity from `border-current/5` to
  `border-current/10` so separators read a little stronger against themed
  surfaces.

## 1.0.0

First stable release of `@codaco/tailwind-config`, the shared Tailwind configuration and design tokens for Network Canvas. This promotes the `1.0.0-alpha` development series to a stable `1.0.0` with no further functional changes; see the `1.0.0-alpha.*` entries below for the detailed history.

## 1.0.0-alpha.18

### Prerelease Changes

- Interview theme type-scale: tune the `--theme-root-size` clamp at the `1280×720` and `1366×768` breakpoints so headings/body sizes track the redesigned interview density more accurately.

- New static CategoricalBin grid driven by `data-count` + `@container` queries. The grid template, ragged-row centring (keyed on a `[data-flow-index]` attribute), and per-AR-band column count (different layouts at portrait vs wide aspect ratios) are now fully expressed in CSS — the consumer no longer measures the container in JS and pushes a layout dict down. Adds count-9 intermediate bands with a `clamp()`-based expanded-panel size, and a simplified `:nth-child` strategy for the in-flow slots.

## 1.0.0-alpha.17

### Prerelease Changes

- Rebase `--spacing-base` from `0.25em` to `calc(0.25 * var(--theme-root-size))` and add parallel `--container-*` tokens (`w-md`, `max-w-2xs`, etc.) that multiply the same root size. This unifies spacing, sizing, and container-width axes so they scale together at theme breakpoints, and eliminates em-compounding across nested font-sizes. `default.css` and `interview.css` each redeclare `--spacing-base` and `--container-*` — `calc` snapshots the inner `var()` at the declaration site, so an inherited value would freeze at `:root` inside themed regions.

- `--container-*` is now static `em` rather than `calc(N * var(--theme-root-size))`. CSS doesn't allow `var()` inside `@container` conditions, so Tailwind v4 was silently dropping every named container-query variant (`@xs:` … `@7xl:`) — anything using them rendered with no grid template columns at all. Static em values let Tailwind bake the `@container (min-width: Nem)` rules at build time, and em resolves against the styled element's (and the container's) font-size, so `max-w-*` and CQ thresholds still scale per theme via the wrapper's `font-size: var(--theme-root-size)`. The prior `:root` redeclaration in `default.css` and the themed redeclaration in `interview.css` are dropped — both existed to work around the prior approach's "calc snapshots at declaration site" issue, which no longer applies. **Caveat:** combining `text-*` and `max-w-*` on the same element now compounds (em resolves against that element's font-size). Existing usages don't do this — keep the convention.

- Indirect `--radius` through a new `--radius-base` token so the bare `rounded` utility keeps a `var()` reference and resolves at use-site instead of snapshotting the default-theme radius at `:root`.

- Add a `theme-base` utility (`bg-background`/`text-text`/`publish-colors`/`font-body`) to `fresco/utilities.css`. `<ThemedRegion>` applies it so descendants re-resolve themed values at the themed cascade context; consumer apps can also apply it to `<body>` directly.

- Interview theme palette wired through to popovers: `--surface-popover` and `--surface-popover-contrast` now point at the regular surface tokens, so popovers inherit the themed dark surface instead of rendering as bright white panels against the navy-taupe background.

- Interview theme bumps `--theme-root-size` from `1rem` to `1.1rem`, nudging type and spacing slightly larger at the default breakpoint.

## 1.0.0-alpha.16

### Prerelease Changes

- Two related fixes that make the scoped interview theme actually paint correctly when `data-theme-interview` is applied to a non-root element. Without these, `bg-background` / `text-text` / etc. on descendants of the wrapper still resolved to the default-theme palette — the alpha.15 scoping work didn't actually take effect at the visible color level.

  1. **Switched the `@theme` block to the `inline` modifier.** Tailwind v4's default `@theme` registers typed tokens (colors, lengths) via `@property`, which causes `var()` references in their values to be resolved at _declaration_ time on `:root` — snapshotting the default-theme `--background` value into `--color-background`, and so on. Once the interview theme lives on a non-root wrapper, redeclaring `--background` inside `[data-theme-interview]` had no effect on the `--color-*` indirection that utilities went through. With `@theme inline`, utilities compile to `background-color: var(--background)` directly; the inner `var()` resolves at use-site so the wrapper's override flows through to descendants. Same applies to the type scale (`var(--theme-root-size)`), spacing (`var(--spacing-base)`), and any other token that uses `var()` indirection inside `@theme`.

  2. **Elevation plugin uses bare semantic tokens.** `--scoped-bg` and `--scoped-text` now point at `var(--background)` / `var(--text)` etc. instead of going through `var(--color-background)` / `var(--color-text)`. Both forms resolve to the same value at runtime under `@theme inline`, but the bare form matches what Tailwind's standard utilities now emit and decouples the elevation plugin from the `--color-*` indirection altogether.

## 1.0.0-alpha.15

### Patch Changes

- Add `./fresco/utilities.css` to the package's exports field. The file already shipped, but was missing from `exports`, so consumers (notably `@codaco/fresco-ui@2.1.0`'s compiled CSS) couldn't resolve `@codaco/tailwind-config/fresco/utilities.css` under the `style`/`production`/`import` conditions and storybook builds failed with "is not exported under the conditions".

### Prerelease Changes

- Type scale rewritten to use a `--theme-root-size` sentinel custom property; the interview theme drops the `:root` requirement and binds to `[data-theme-interview]` on any element. Responsive font-sizes now also honor user OS text-zoom (rem-based instead of px-pegged). `interview:` and `dashboard:` `@custom-variant` selectors updated to support nested coexistence — `dashboard:` uses a `:not()` chain so it correctly excludes themed regions and their descendants instead of relying on the broken `:root` negation.

## 0.4.0

### Minor Changes

- c0cc415: Move the canonical Fresco themes (default + interview) into @codaco/tailwind-config.
  The previous default-theme.css was a stripped subset; it's now replaced with the
  full theme including light + dark variants and Inclusive Sans body font.
  The new interview-theme.css adds the interview-mode palette (keyed off
  :root:has([data-interview])).

## 0.3.0

### Minor Changes

- f553ba7: Move the Nunito Google Fonts `@import url(...)` out of `default-theme.css` and into a new `@codaco/tailwind-config/fresco/fonts.css`. `fresco-ui`'s `styles.css` now imports it first, so the `@import` lands at the top of the CSS stream — CSS spec requires `@import` to precede all rules except `@charset` / `@layer`. Resolves the "@import rules must precede all rules" warning emitted by Tailwind v4 builds in consumer projects.

## 0.2.0

### Minor Changes

- ead6f9e: Initial publish to npm. Now consumable by external apps via `@codaco/fresco-ui`'s CSS imports (`@import "@codaco/tailwind-config/fresco/theme.css"`, `@plugin "@codaco/tailwind-config/fresco/plugins/elevation/elevation"`, etc.). Tailwind v4 loads the TypeScript plugin entrypoints directly via its bundled `jiti` loader, so no build step ships compiled JS — the TS sources are published as-is.
