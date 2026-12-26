import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'wouter';

import SharedCodebookPage from '@codaco/protocol-builder/codebookPage/CodebookPage';
import { CodebookViewContext } from '@codaco/protocol-builder/codebookPage/codebookView';
import { readCodebookLink } from '@codaco/protocol-builder/display/codebookLinks';
import { hostBarsStyle } from '@codaco/protocol-builder/fields/hostBars';
import { ACTION_TOOLBAR_REACH_VARIABLE } from '~/utils/actionToolbarReach';
import { codebookView } from '~/utils/codebookView';
import { NAV_HEIGHT_VARIABLE } from '~/utils/navHeight';

const BARS = hostBarsStyle({
  top: `var(${NAV_HEIGHT_VARIABLE})`,
  bottom: `var(${ACTION_TOOLBAR_REACH_VARIABLE}, 6rem)`,
});

const CodebookPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const link = useMemo(() => readCodebookLink(searchParams), [searchParams]);

  const handleCloseLink = useCallback(() => {
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  return (
    // The table is as wide as the navigation bar, which other pages are not:
    // it needs the room for its columns.
    <div className="phone-landscape:px-7 px-5" style={BARS}>
      <div className="mx-auto w-full max-w-332">
        <CodebookViewContext value={codebookView}>
          <SharedCodebookPage
            link={link}
            onLinkClosed={handleCloseLink}
            undoScope="whileOpen"
          />
        </CodebookViewContext>
      </div>
    </div>
  );
};

export default CodebookPage;
