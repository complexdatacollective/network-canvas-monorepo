---
'@codaco/interview': major
'@codaco/fresco-ui': minor
'@codaco/protocol-validation': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

The interview's navigation has a new layout. Progress is shown as a green strip across the top of the screen, which fills from left to right, or from right to left in a right-to-left language. The stage fills the rest of the screen, and its controls float over it in fixed places. The interview no longer switches between a bar at the bottom of the screen and a rail along its side.

The navigation is a floating toolbar in the bottom-right corner of the screen, or in the bottom-left corner in a right-to-left language. It contains Back, the button that opens the list of screens, and Next, which turns green when the participant can continue. When a screen is too narrow for every button, the toolbar scrolls and keeps Next in view. In Interviewer, the hint under **Allow stage navigation** in Settings says that the list button between the arrows opens the list of stages.

Exit, Display options and the passphrase key are separate buttons in the top-left corner of the screen, or the top-right corner in a right-to-left language. These buttons have the same border as the toolbar, and they grow in and shrink out as they appear and leave. Display options opens a menu with the text size and, when the protocol has more than one language, the interview language, each labelled in the same way as other fields. When some answers are encrypted, a message at the top of the screen asks for the passphrase. After the participant closes the message, the passphrase key appears next to Exit.

Each stage's own controls also have fixed places:

- Zoom, map search and other view controls are in the bottom-left corner. When the bottom row is too narrow for them, they move up a row.
- On canvases, the prompt is in a card that floats over the canvas. The participant can drag the card, and can minimise it to a round button, which can also be dragged. On the Family Pedigree, the family stays where it is when the card is minimised or shown in full again.
- The Name Generator's add button is at the start of the navigation toolbar, which is taller on that stage to fit it, with a divider after it. On the quick-add version, the name field opens in the toolbar, to the left of the button. The side panels and the list of people on the Name Generators end level with the bottom of the toolbar.
- On the Dyad Census and Tie Strength Census, the answers are in a card, and the two people and the connection between them are joined to its top edge, as on the Per Alter Edge Form. The answers stay in the same place as the participant moves from one pair to the next.
- On the Geospatial stage, the prompt card shows the person being placed next to the prompt, with the "Outside selectable areas" button below them. The card cannot be minimised. When the participant moves to the next or previous person, the person slides in from the direction of travel. Search opens from a button in the map toolbar.
- On the Narrative stage, the preset panel can be minimised into the navigation toolbar, and its sections can be expanded or collapsed.
- On the Narrative Pedigree stage, the condition picker, the snapshot button and the button that clears the focus are in a vertical toolbar on the left of the screen, or the right in a right-to-left language, as on the Family Pedigree. The condition picker is an icon button that takes the colour of the chosen condition, and its tooltip names the condition.

In `@codaco/interview`, the `Shell` no longer accepts the `navigationOrientation`, `navigationClassnames` and `hideNavigation` props, and the `NavigationOrientation` type is no longer exported. In `@codaco/fresco-ui`, `ProgressBar` accepts `tone="success"`, a vertical `SegmentedToolbar` opens its tooltips and popovers towards the inline end, and `SegmentedToolbar` accepts `size="xl"`. In `@codaco/protocol-validation`, the schema 9 interface text entries include the labels Text size and Language for the navigation.
