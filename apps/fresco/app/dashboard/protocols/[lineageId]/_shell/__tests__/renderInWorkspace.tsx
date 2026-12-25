import { Toast } from '@base-ui/react/toast';
import { render } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ReactNode } from 'react';

import { TooltipProvider } from '@codaco/fresco-ui/Tooltip';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';
import Providers from '~/components/Providers';
import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';
import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
import type {
  ProtocolSummary,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import ProtocolWorkspace from '../ProtocolWorkspace';
import { studySummary } from './summaries';

/** Renders a page, or a part of one, inside the workspace of the study. */
export function renderInWorkspace(
  children: ReactNode,
  {
    client,
    summary = studySummary,
    source = 'draft',
    search = '',
    onSearch,
    hasAppProviders = false,
  }: {
    client: ProtocolEditingClient;
    summary?: ProtocolSummary;
    source?: SourceId;
  } & (
    | {
        hasAppProviders?: false;
        search?: string;
        onSearch?: (search: string) => void;
      }
    | {
        /** The providers of the app, with its messages and without animations. */
        hasAppProviders: true;
        search?: never;
        onSearch?: never;
      }
  ),
) {
  const element = (content: ReactNode, shown: ProtocolSummary) => {
    const workspace = (
      <LeaveGuardProvider>
        <ProtocolWorkspace summary={shown} source={source} client={client}>
          {content}
        </ProtocolWorkspace>
      </LeaveGuardProvider>
    );
    return (
      <FrescoI18nProvider
        initial={{
          locale: 'en',
          preference: null,
          requested: ['en'],
          userId: 'user',
        }}
        messages={{}}
      >
        {hasAppProviders ? (
          <Providers disableAnimations nuqsAdapter={NuqsTestingAdapter}>
            {workspace}
          </Providers>
        ) : (
          <NuqsTestingAdapter
            searchParams={search}
            hasMemory
            onUrlUpdate={({ queryString }) => onSearch?.(queryString)}
          >
            <Toast.Provider>
              <TooltipProvider>{workspace}</TooltipProvider>
            </Toast.Provider>
          </NuqsTestingAdapter>
        )}
      </FrescoI18nProvider>
    );
  };
  const view = render(element(children, summary));
  return {
    unmount: view.unmount,
    show: (content: ReactNode, shown = summary) =>
      view.rerender(element(content, shown)),
  };
}
