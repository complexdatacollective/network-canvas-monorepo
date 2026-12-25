import { Toast } from '@base-ui/react/toast';
import { render } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ReactNode } from 'react';

import { TooltipProvider } from '@codaco/fresco-ui/Tooltip';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';
import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';
import type { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type {
  ProtocolSummary,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import { studySummary } from '../../_shell/__tests__/summaries';
import ProtocolWorkspace from '../../_shell/ProtocolWorkspace';

/** Renders a part of the overview inside the workspace of the study. */
export function renderInWorkspace(
  children: ReactNode,
  {
    client,
    summary = studySummary,
    source = 'draft',
    search = '',
    onSearch,
  }: {
    client: ReturnType<typeof createFakeClient>;
    summary?: ProtocolSummary;
    source?: SourceId;
    search?: string;
    onSearch?: (search: string) => void;
  },
) {
  const element = (content: ReactNode, shown: ProtocolSummary) => (
    <NuqsTestingAdapter
      searchParams={search}
      hasMemory
      onUrlUpdate={({ queryString }) => onSearch?.(queryString)}
    >
      <FrescoI18nProvider
        initial={{
          locale: 'en',
          preference: null,
          requested: ['en'],
          userId: 'user',
        }}
        messages={{}}
      >
        <Toast.Provider>
          <TooltipProvider>
            <LeaveGuardProvider>
              <ProtocolWorkspace
                summary={shown}
                source={source}
                client={client}
              >
                {content}
              </ProtocolWorkspace>
            </LeaveGuardProvider>
          </TooltipProvider>
        </Toast.Provider>
      </FrescoI18nProvider>
    </NuqsTestingAdapter>
  );
  const view = render(element(children, summary));
  return {
    show: (content: ReactNode, shown = summary) =>
      view.rerender(element(content, shown)),
  };
}
