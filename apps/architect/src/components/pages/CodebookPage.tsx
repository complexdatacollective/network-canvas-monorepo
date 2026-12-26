import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'wouter';

import SharedCodebookPage from '@codaco/protocol-builder/codebookPage/CodebookPage';
import { CodebookViewContext } from '@codaco/protocol-builder/codebookPage/codebookView';
import { readCodebookLink } from '@codaco/protocol-builder/display/codebookLinks';
import { codebookView } from '~/utils/codebookView';
import { PAGE_BARS } from '~/utils/pageBars';

const CodebookPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const link = useMemo(() => readCodebookLink(searchParams), [searchParams]);

  const handleCloseLink = useCallback(() => {
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  return (
    // The table is as wide as the navigation bar, which other pages are not:
    // it needs the room for its columns.
    <div className="phone-landscape:px-7 px-5" style={PAGE_BARS}>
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
