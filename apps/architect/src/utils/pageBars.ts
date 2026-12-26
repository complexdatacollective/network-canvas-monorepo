import { hostBarsStyle } from '@codaco/protocol-builder/fields/hostBars';

import { ACTION_TOOLBAR_REACH_VARIABLE } from './actionToolbarReach';
import { NAV_HEIGHT_VARIABLE } from './navHeight';

/** What the navigation bar and the action toolbar cover of a page that scrolls. */
export const PAGE_BARS = hostBarsStyle({
  top: `var(${NAV_HEIGHT_VARIABLE})`,
  bottom: `var(${ACTION_TOOLBAR_REACH_VARIABLE}, 6rem)`,
});
