import { createServer, type IncomingHttpHeaders } from 'node:http';

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ComponentProps, MouseEvent, ReactNode } from 'react';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';

import { ASSET_KEY_PLACEHOLDER } from '@codaco/protocol-builder-core/sections/protocol-document';
import {
  fixtureProtocol,
  fixtureTypeId,
} from '@codaco/protocol-builder/testing/protocolFixture';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';
import Providers from '~/components/Providers';
import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';
import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import {
  createReviewStorage,
  withReviewStorage,
} from '~/lib/protocol-editing/testing/withReviewStorage';
import type { LeaseView, SourceId } from '~/lib/protocol-editing/viewModels';

import { ana, studySummary } from '../../_shell/__tests__/summaries';
import ProtocolWorkspace from '../../_shell/ProtocolWorkspace';
import CodebookPage from '../CodebookPage';
import DetailsPage from '../DetailsPage';
import LanguagesPage from '../LanguagesPage';
import ResourcesPage from '../ResourcesPage';
import ReviewPage from '../ReviewPage';
import SummaryPage from '../SummaryPage';
import { reviewedProtocol, storedReview, translatedProtocol } from './fixtures';

const { pathname, search, router } = vi.hoisted(() => ({
  pathname: { current: '' },
  search: { current: '' },
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  },
}));
vi.mock('next/navigation', () => ({
  usePathname: () => pathname.current,
  useSearchParams: () => new URLSearchParams(search.current),
  useRouter: () => router,
}));
vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    onNavigate,
    replace,
    scroll: _scroll,
    ...props
  }: ComponentProps<'a'> & {
    href: string;
    replace?: boolean;
    scroll?: boolean;
    onNavigate?: (event: { preventDefault: () => void }) => void;
  }) => (
    <a
      href={href}
      {...props}
      onClick={(event: MouseEvent) => {
        event.preventDefault();
        if (event.metaKey) return;
        let prevented = false;
        onNavigate?.({
          preventDefault: () => {
            prevented = true;
          },
        });
        if (!prevented) router[replace ? 'replace' : 'push'](href);
      }}
    >
      {children}
    </a>
  ),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/draftSummary', () => ({ readDraftSummary: vi.fn() }));

const FOLLOWING: LeaseView = {
  status: 'following',
  editor: ana,
  tab: 'other-user',
  openStageId: null,
  savedAt: null,
  canStartNow: false,
  requested: false,
};
const REASON = 'Ana Ruiz Ortega is editing, so you can only view the draft.';
const FAMILY = '🧑‍🤝‍🧑';

type Page =
  | 'codebook'
  | 'resources'
  | 'languages'
  | 'summary'
  | 'review'
  | 'details';

const open = async (
  page: Page,
  children: ReactNode,
  {
    protocol = fixtureProtocol(),
    source = 'draft',
    params = '',
    lease,
    adapt = (client) => client,
  }: {
    protocol?: CurrentProtocol;
    source?: SourceId;
    params?: string;
    lease?: LeaseView;
    adapt?: (client: ProtocolEditingClient) => ProtocolEditingClient;
  } = {},
) => {
  pathname.current = `/dashboard/protocols/study/${source}/${page}`;
  search.current = params;
  if (params !== '') {
    window.history.replaceState(null, '', `${pathname.current}?${params}`);
  }
  const client = createFakeClient({ protocol, lease });
  const adapted = adapt(client);
  const element = (shown: ReactNode) => (
    <FrescoI18nProvider
      initial={{
        locale: 'en',
        preference: null,
        requested: ['en'],
        userId: 'user',
      }}
      messages={{}}
    >
      <Providers disableAnimations nuqsAdapter={NuqsTestingAdapter}>
        <LeaveGuardProvider>
          <ProtocolWorkspace
            summary={studySummary}
            source={source}
            client={adapted}
          >
            {shown}
          </ProtocolWorkspace>
        </LeaveGuardProvider>
      </Providers>
    </FrescoI18nProvider>
  );
  const view = render(element(children));
  const main = await screen.findByRole('main');
  return {
    client,
    host: client.host(source),
    main: within(main),
    show: (shown: ReactNode) => view.rerender(element(shown)),
  };
};

const withStorageProblem = (
  client: ProtocolEditingClient,
): ProtocolEditingClient => {
  const host = client.host('draft');
  const importUnavailable = {
    subscribe: () => () => undefined,
    getSnapshot: () => 'Files need a storage provider.',
  };
  const limited = {
    ...host,
    resources: { ...host.resources, importUnavailable },
  };
  return { ...client, host: () => limited };
};

/** The host of the draft stays the same when the lease changes, as in the app. */
const withLastingHost = (
  client: ProtocolEditingClient,
): ProtocolEditingClient => {
  const host = client.host('draft');
  const listeners = new Set<() => void>();
  let snapshot = host.protocol.getSnapshot();
  client.lease.subscribe(() => {
    const { access } = client.host('draft').protocol.getSnapshot();
    snapshot = { ...snapshot, access };
    for (const listener of listeners) listener();
  });
  const lasting = {
    ...host,
    protocol: {
      getSnapshot: () => snapshot,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    },
  };
  return { ...client, host: () => lasting };
};

const withKey = (value: string): CurrentProtocol => ({
  ...fixtureProtocol(),
  assetManifest: { mapKey: { type: 'apikey', name: 'Map key', value } },
});

const withReview = (
  protocolReview:
    | NonNullable<CurrentProtocol['experiments']>['protocolReview']
    | undefined,
): CurrentProtocol => ({
  ...fixtureProtocol(),
  experiments: protocolReview === undefined ? {} : { protocolReview },
});

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  window.history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('the Codebook page', () => {
  it('has its own title, once', async () => {
    const { main } = await open('codebook', <CodebookPage />);
    expect(main.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      main.getByRole('heading', { level: 1, name: 'Codebook' }),
    ).toBeInTheDocument();
  });

  it('lists where a type is used when it cannot be deleted', async () => {
    const { main, host } = await open('codebook', <CodebookPage />);
    const button = main.getByRole('button', { name: 'Delete type person' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription(
      /first remove it from everything that uses it/,
    );

    fireEvent.click(
      within(main.getByRole('rowgroup', { name: /^person/i })).getAllByRole(
        'button',
        { name: /^used in/ },
      )[0]!,
    );
    const uses = await screen.findByRole('dialog', { name: 'Used in' });
    expect(within(uses).getAllByRole('link').length).toBeGreaterThan(0);
    expect(host.operations).toEqual([]);
  });

  it('changes nothing for a person who can only view, who can still open an attribute', async () => {
    const { main, host } = await open('codebook', <CodebookPage />, {
      lease: FOLLOWING,
    });
    const changing = main
      .getAllByRole('button')
      .filter(({ textContent, ariaLabel }) =>
        /^(add|delete|edit type|create)/i.test(ariaLabel ?? textContent ?? ''),
      );
    expect(changing.length).toBeGreaterThan(0);
    for (const button of changing) {
      expect(button).toHaveAttribute('aria-disabled', 'true');
      button.focus();
      expect(button).toHaveFocus();
      expect(button).toHaveAccessibleDescription(/Ana Ruiz Ortega is editing/);
    }
    const before = host.protocol.getSnapshot().protocol;
    fireEvent.click(changing[0]!);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(host.protocol.getSnapshot().protocol).toBe(before);

    const attribute = main.getAllByRole('button', {
      name: /^(view|edit) attribute/i,
    })[0]!;
    fireEvent.click(attribute);
    expect(attribute).toHaveAttribute('aria-expanded', 'true');
  });

  it('asks once before the changes to a linked type are lost, and drops the link', async () => {
    const { host } = await open('codebook', <CodebookPage />, {
      params: `entity=node&type=${fixtureTypeId('node', 'person')}`,
    });
    const editor = await screen.findByRole('dialog');
    const name = within(editor).getAllByRole('textbox')[0]!;
    fireEvent.change(name, { target: { value: 'renamed' } });
    await waitFor(() => expect(name).toHaveValue('renamed'));
    expect(window.location.search).not.toBe('');
    fireEvent.click(within(editor).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Discard changes' }),
    );

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(window.location.pathname + window.location.search).toBe(
      '/dashboard/protocols/study/draft/codebook',
    );
    expect(router.replace).not.toHaveBeenCalled();
    expect(host.operations).toEqual([]);
  });

  it('keeps what was searched for while another page is open', async () => {
    const { main, show } = await open('codebook', <CodebookPage />);
    fireEvent.change(main.getByRole('searchbox'), {
      target: { value: 'contact' },
    });
    show(<DetailsPage />);
    show(<CodebookPage />);
    expect(await screen.findByRole('searchbox')).toHaveValue('contact');
  });
});

describe('the Resources page', () => {
  it('has its own title, once, with a link to the documentation', async () => {
    const { main } = await open('resources', <ResourcesPage />);
    expect(main.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(main.getByRole('link', { name: /documentation/ })).toHaveAttribute(
      'href',
      expect.stringContaining('/resources/'),
    );
  });

  it('gives a chosen file to the host as a file, and stores only its name and type', async () => {
    const importFile = vi.fn();
    const { main, host } = await open('resources', <ResourcesPage />, {
      adapt: (client) => {
        const draft = client.host('draft');
        importFile.mockImplementation(draft.resources.importFile);
        const observed = {
          ...draft,
          resources: { ...draft.resources, importFile },
        };
        return { ...client, host: () => observed };
      },
    });
    const file = new File(['name\nThe bytes of Ada'], 'people.csv', {
      type: 'text/csv',
    });
    fireEvent.drop(main.getByRole('button', { name: 'Upload file' }), {
      dataTransfer: {
        files: [file],
        items: [{ kind: 'file', type: file.type, getAsFile: () => file }],
        types: ['Files'],
      },
    });
    expect(
      await main.findByRole('heading', { name: 'people.csv' }),
    ).toBeInTheDocument();
    expect(importFile.mock.calls[0]?.[0].file).toBe(file);
    expect(JSON.stringify(host.operations)).not.toContain('The bytes of Ada');
    expect(JSON.stringify(host.protocol.getSnapshot().protocol)).not.toContain(
      'The bytes of Ada',
    );
  });

  it('says why no file can be added without storage', async () => {
    const { main } = await open('resources', <ResourcesPage />, {
      adapt: withStorageProblem,
    });
    const upload = main.getByRole('button', { name: 'Upload file' });
    expect(upload).toHaveAttribute('aria-disabled', 'true');
    expect(upload).toHaveAccessibleDescription(
      /Files need a storage provider\./,
    );
  });

  it('does not show the value of a key that the server withholds', async () => {
    await open('resources', <ResourcesPage />, {
      protocol: withKey(ASSET_KEY_PLACEHOLDER),
      params: 'resource=mapKey',
    });
    const dialog = await screen.findByRole('dialog', { name: 'Map key' });
    expect(dialog).not.toHaveTextContent(ASSET_KEY_PLACEHOLDER);
    expect(within(dialog).queryByRole('button', { name: /copy/i })).toBeNull();

    fireEvent.click(
      within(dialog).getAllByRole('button', { name: 'Close' })[0]!,
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(window.location.pathname + window.location.search).toBe(
      '/dashboard/protocols/study/draft/resources',
    );
  });
});

it('opens nothing for a link to another page, such as when this one was left', async () => {
  await open('codebook', <ResourcesPage />, {
    protocol: withKey(ASSET_KEY_PLACEHOLDER),
    params: 'resource=mapKey',
  });
  expect(screen.queryByRole('dialog')).toBeNull();
});

describe('the Languages page', () => {
  it('has its own title, once', async () => {
    const { main } = await open('languages', <LanguagesPage />, {
      protocol: translatedProtocol,
    });
    expect(main.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      main.getByRole('heading', { level: 1, name: 'Languages' }),
    ).toBeInTheDocument();
  });

  it('says how many translations are removed with a language', async () => {
    const { main, host } = await open('languages', <LanguagesPage />, {
      protocol: translatedProtocol,
    });
    fireEvent.click(main.getByRole('button', { name: 'Remove Arabic' }));
    const question = await screen.findByRole('dialog', {
      name: 'Remove Arabic?',
    });
    expect(question).toHaveTextContent(
      'The 1 translation written in Arabic will be deleted.',
    );
    expect(host.operations).toEqual([]);

    fireEvent.click(
      within(question).getByRole('button', { name: 'Remove language' }),
    );
    await waitFor(() =>
      expect(main.queryByRole('button', { name: 'Remove Arabic' })).toBeNull(),
    );
    expect(host.operations).toHaveLength(1);
  });

  const READERS = [
    ['a follower', { lease: FOLLOWING }, /Ana Ruiz Ortega is editing/],
    ['a reader of a version', { source: 'v3' }, /published version 3/],
  ] as const;

  it.each(READERS)('changes nothing for %s', async (_person, who, reason) => {
    const { main, host } = await open('languages', <LanguagesPage />, {
      protocol: translatedProtocol,
      ...who,
    });
    for (const control of [
      main.getByRole('combobox', { name: 'Default language' }),
      main.getByRole('button', { name: 'Add languages' }),
      main.getByRole('button', { name: 'Remove Arabic' }),
      main.getByRole('button', {
        name: 'Change Arabic to a different language',
      }),
    ]) {
      expect(control).toHaveAttribute('aria-disabled', 'true');
      act(() => control.focus());
      expect(control).toHaveFocus();
      expect(control).toHaveAccessibleDescription(reason);
      fireEvent.click(control);
    }
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(host.operations).toEqual([]);
  });

  it.each(READERS)(
    'shows the translation table to %s, who cannot type in it',
    async (_person, who, reason) => {
      const { host } = await open('languages', <LanguagesPage />, {
        protocol: translatedProtocol,
        ...who,
      });
      act(() =>
        host.links.navigate({ page: 'translations', missing: { kind: 'all' } }),
      );
      const table = within(
        await screen.findByRole('dialog', { name: 'Translation table' }),
      );
      expect(
        table.getByText(reason, { selector: '[role=status] *' }),
      ).toBeInTheDocument();
      for (const control of [
        table.getByRole('button', {
          name: /^Stage · Welcome.*\bConfigure content Spanish$/,
        }),
        table.getByRole('button', { name: 'Save' }),
      ]) {
        expect(control).toHaveAttribute('aria-disabled', 'true');
        expect(control).toHaveAccessibleDescription(reason);
        act(() => control.focus());
        fireEvent.click(control);
        expect(control).toHaveFocus();
      }
      expect(table.queryByRole('textbox')).toBeNull();
      expect(host.operations).toEqual([]);
    },
  );

  it('keeps what was typed in the translation table when another person starts to edit', async () => {
    // The editor measures its text after a change, which jsdom cannot do.
    Range.prototype.getClientRects = () => document.body.getClientRects();
    Range.prototype.getBoundingClientRect = () =>
      document.body.getBoundingClientRect();
    const { client, host } = await open('languages', <LanguagesPage />, {
      protocol: translatedProtocol,
      adapt: withLastingHost,
    });
    act(() =>
      host.links.navigate({ page: 'translations', missing: { kind: 'all' } }),
    );
    const table = within(
      await screen.findByRole('dialog', { name: 'Translation table' }),
    );
    const name = /^Stage · Welcome.*\bConfigure content Spanish$/;
    act(() => table.getByRole('button', { name }).focus());
    const editor = await table.findByRole('textbox', { name });
    await waitFor(() => expect(editor).toHaveFocus());
    fireEvent.paste(editor, {
      clipboardData: {
        files: [],
        getData: (type: string) => (type === 'text/plain' ? 'Gracias' : ''),
      },
    });
    await waitFor(() => expect(editor).toHaveTextContent('Gracias'));

    act(() => client.setLease(FOLLOWING));

    expect(
      table.getByText(/Ana Ruiz Ortega is editing/, {
        selector: '[role=status] *',
      }),
    ).toBeInTheDocument();
    const save = table.getByRole('button', { name: 'Save' });
    act(() => save.focus());
    fireEvent.click(save);
    expect(
      await table.findByRole('button', { name }),
    ).toHaveAccessibleDescription(/^Gracias/);
    expect(host.operations).toEqual([]);
  });
});

describe('the Summary page', () => {
  it('has its own title, once, and prints', async () => {
    const print = vi.spyOn(window, 'print').mockReturnValue(undefined);
    const { main } = await open('summary', <SummaryPage />);
    expect(
      main.getByRole('heading', { level: 1, name: 'Summary' }),
    ).toBeInTheDocument();
    fireEvent.click(main.getByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('prints the sheets and nothing around them', async () => {
    const { main } = await open('summary', <SummaryPage />);
    const sheet = main.getByRole('heading', { name: 'Contents' });
    const workspace = document.querySelector('[data-protocol-workspace]');
    const printed: string[] = [];
    for (
      let part: Element | null = sheet.closest('.protocol-summary-surface');
      part !== null && part !== workspace;
      part = part.parentElement
    ) {
      for (const beside of Array.from(part.parentElement?.children ?? [])) {
        if (beside === part || beside.classList.contains('print:hidden')) {
          continue;
        }
        printed.push(beside.textContent ?? '');
      }
    }
    expect(printed.join('')).toBe('');
  });

  it('leads to the review only while the review is turned on', async () => {
    const { main, host } = await open('summary', <SummaryPage />, {
      protocol: reviewedProtocol,
    });
    expect(main.getByRole('link', { name: 'Review protocol' })).toHaveAttribute(
      'href',
      '/dashboard/protocols/study/draft/review',
    );
    await act(async () => {
      await host.edit({ type: 'disableProtocolReview' });
    });
    expect(main.queryByRole('link', { name: 'Review protocol' })).toBeNull();
  });
});

describe('the Review page', () => {
  const OWN_MODEL = {
    address: 'https://models.example.org/v1',
    model: 'llama',
    apiKey: '',
  };
  const reviewed = (
    options: Omit<
      NonNullable<Parameters<typeof open>[2]>,
      'protocol' | 'adapt'
    > = {},
    stored = [storedReview('study')],
    ownModel = OWN_MODEL,
  ) => {
    const { records, storage } = createReviewStorage(stored, ownModel);
    return open('review', <ReviewPage />, {
      protocol: reviewedProtocol,
      adapt: (client) => withReviewStorage(client, storage),
      ...options,
    }).then((opened) => ({ ...opened, records }));
  };
  const openProblem = async () => {
    fireEvent.click(
      await screen.findByRole('button', { name: /^Review protocol/ }),
    );
    fireEvent.click(await screen.findByRole('button', { name: /says little/ }));
    return screen.findByRole('button', { name: 'Fix for me' });
  };
  const nameOfFirstStage = (host: Awaited<ReturnType<typeof open>>['host']) =>
    host.protocol.getSnapshot().protocol.stages[0]?.label;

  const startReview = async () => {
    fireEvent.click(
      await screen.findByRole('button', { name: 'Review protocol' }),
    );
    for (let step = 0; step < 4; step += 1) {
      await screen.findByRole('dialog');
      fireEvent.click(
        await screen.findByRole('button', { name: /^(Next|Continue)$/ }),
      );
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    }
    fireEvent.click(
      await screen.findByRole('button', { name: 'Start review' }),
    );
  };

  it('says which address the server of the model must accept', async () => {
    const { main } = await reviewed();
    expect(main.getByText(/must accept requests from/)).toHaveTextContent(
      window.location.origin,
    );
  });

  it('is part of Summary, and adds no section to the menu', async () => {
    await reviewed();
    const menu = within(
      screen.getAllByRole('navigation', { name: 'Sections' })[0]!,
    );
    expect(menu.queryByRole('link', { name: /review/i })).toBeNull();
    expect(menu.getByRole('link', { name: 'Summary' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('applies a fix as one change for the person who edits', async () => {
    const { host } = await reviewed();
    const fix = await openProblem();
    // Until it is known whether the fix still fits the protocol.
    await waitFor(() => expect(fix).not.toHaveAttribute('aria-disabled'));
    fireEvent.click(fix);
    await waitFor(() =>
      expect(nameOfFirstStage(host)).toBe('Welcome to the study'),
    );
    expect(host.operations).toHaveLength(1);
  });

  it.each([
    ['a follower', { lease: FOLLOWING }, /Ana Ruiz Ortega is editing/],
    ['a reader of a version', { source: 'v3' }, /published version 3/],
  ] as const)(
    'shows the review to %s, who cannot apply a fix',
    async (_person, options, reason) => {
      const { host, records } = await reviewed(options);
      const before = records.get('study');
      const fix = await openProblem();
      expect(
        within(screen.getByRole('dialog')).getByText(reason),
      ).toBeInTheDocument();
      expect(fix).toHaveAttribute('aria-disabled', 'true');
      expect(fix).toHaveAccessibleDescription(reason);
      fireEvent.click(fix);
      expect(host.operations).toEqual([]);
      expect(nameOfFirstStage(host)).toBe(reviewedProtocol.stages[0]?.label);
      expect(records).toEqual(new Map([['study', before]]));
    },
  );

  it('says why a person who can only view cannot start a review', async () => {
    const { main } = await reviewed({ lease: FOLLOWING }, []);
    const button = await main.findByRole('button', { name: 'Review protocol' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription(REASON);
    fireEvent.click(button);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks the model to write no stage numbers, because Fresco shows none', async () => {
    const fetched = vi.fn(
      (_url: string, _init: RequestInit) => new Promise<never>(() => undefined),
    );
    vi.stubGlobal('fetch', fetched);
    await reviewed({}, []);
    await startReview();
    await waitFor(() => expect(fetched).toHaveBeenCalled());
    expect(fetched.mock.calls[0]?.[1].body).toEqual(
      expect.stringContaining('app shows no numbers on stages'),
    );
  });

  it('keeps a review running while another page is open, and asks only the model of the person', async () => {
    const fetched = vi.fn(() => new Promise<never>(() => undefined));
    vi.stubGlobal('fetch', fetched);
    const { show } = await reviewed({}, []);
    await startReview();
    await waitFor(() => expect(fetched).toHaveBeenCalled());
    expect(fetched.mock.calls).toEqual([
      [`${OWN_MODEL.address}/chat/completions`, expect.anything()],
    ]);

    show(<DetailsPage />);
    show(<ReviewPage />);
    expect(
      await screen.findByRole('button', { name: /Reviewing…/ }),
    ).toBeInTheDocument();
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('says that a review is not saved when the right to edit was lost meanwhile', async () => {
    const [stored] = storedReview('study').review?.findings ?? [];
    if (stored === undefined) throw new Error('The review has no problem');
    const { id: _id, ...finding } = stored.finding;
    const { promise, resolve } = Promise.withResolvers<Response>();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => promise),
    );
    const { records, storage } = createReviewStorage([], OWN_MODEL);
    const { client } = await open('review', <ReviewPage />, {
      protocol: reviewedProtocol,
      adapt: (created) => withReviewStorage(withLastingHost(created), storage),
    });
    await startReview();
    await screen.findByRole('button', { name: /Reviewing…/ });
    act(() => client.setLease(FOLLOWING));
    resolve(
      Response.json({
        choices: [
          { message: { content: JSON.stringify({ findings: [finding] }) } },
        ],
      }),
    );

    expect(
      await screen.findByText('The review was not saved'),
    ).toBeInTheDocument();
    expect(records.get('study')?.review ?? null).toBeNull();
    // The person cannot start a review now, so the panel does not offer it.
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Start review' })).toBeNull(),
    );
  });

  it('says nothing about saving when the person stops the review', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, { signal }: RequestInit) =>
          new Promise<never>((_resolve, reject) => {
            signal?.addEventListener('abort', () =>
              reject(new DOMException('Stopped', 'AbortError')),
            );
          }),
      ),
    );
    await reviewed({}, []);
    await startReview();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Cancel review' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /Reviewing…/ })).toBeNull(),
    );
    // The message would be shown after the review has ended.
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(screen.queryByText('The review was not saved')).toBeNull();
  });

  it('shows and stores the review that a server at another address writes', async () => {
    const [stored] = storedReview('study').review?.findings ?? [];
    if (stored === undefined) throw new Error('The review has no problem');
    const { id: _id, ...finding } = stored.finding;
    const requests: { url?: string; headers: IncomingHttpHeaders }[] = [];
    const server = createServer(({ url, headers }, response) => {
      requests.push({ url, headers });
      response.setHeader('Content-Type', 'application/json');
      response.end(
        JSON.stringify({
          choices: [
            { message: { content: JSON.stringify({ findings: [finding] }) } },
          ],
        }),
      );
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    onTestFinished(() => void server.close());
    const address = server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('The server has no port');
    }

    const { records } = await reviewed({}, [], {
      address: `http://127.0.0.1:${address.port}/v1`,
      model: 'llama',
      apiKey: 'test-key',
    });
    await startReview();

    expect(
      await screen.findByRole('button', { name: /says little/ }),
    ).toBeInTheDocument();
    expect(requests).toEqual([
      {
        url: '/v1/chat/completions',
        headers: expect.objectContaining({ authorization: 'Bearer test-key' }),
      },
    ]);
    expect(records.get('study')?.review?.findings).toMatchObject([
      { finding, decision: 'undecided' },
    ]);
  });

  it('leads to the setting while the review is turned off', async () => {
    const { main } = await open('review', <ReviewPage />, {
      protocol: translatedProtocol,
    });
    expect(main.queryByRole('button', { name: /Review protocol/ })).toBeNull();
    expect(
      main.getByRole('link', { name: 'experimental features' }),
    ).toHaveAttribute(
      'href',
      '/dashboard/protocols/study/draft/details#experiments',
    );
  });
});

describe('the Details page', () => {
  const nameField = () =>
    screen.getByRole('textbox', { name: /Protocol name/ });
  const typeName = (value: string) => {
    fireEvent.change(nameField(), { target: { value } });
    fireEvent.blur(nameField());
  };
  const review = () =>
    screen.getByRole('switch', { name: 'Automated Protocol Review' });

  it('accepts a name of 100 characters as a person counts them, and refuses an empty one', async () => {
    const { host } = await open('details', <DetailsPage />);
    typeName('');
    expect(nameField()).toHaveAccessibleDescription(
      /Protocol name is required/,
    );
    typeName(FAMILY.repeat(101));
    expect(host.operations).toEqual([]);

    typeName(FAMILY.repeat(100));
    expect(host.operations).toEqual([
      { type: 'setDetails', name: FAMILY.repeat(100) },
    ]);
  });

  it('asks before a name that is not saved is lost', async () => {
    const { main } = await open('details', <DetailsPage />);
    typeName('');
    const link = main.getByRole('link', { name: /node types?, / });
    fireEvent.click(link);
    expect(
      await screen.findByRole('dialog', { name: 'Unsaved Changes' }),
    ).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole('button', { name: 'Close Without Saving' }),
    );
    // The guard keeps an entry of its own in the history while work is unsaved,
    // and the page that is opened takes its place.
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(
        '/dashboard/protocols/study/draft/codebook',
        expect.anything(),
      ),
    );
    expect(nameField()).toHaveValue(fixtureProtocol().name);
  });

  it('turns the review on and off with one change each', async () => {
    const { host } = await open('details', <DetailsPage />, {
      protocol: withReview(undefined),
    });
    expect(review()).not.toBeChecked();
    fireEvent.click(review());
    await waitFor(() => expect(review()).toBeChecked());
    fireEvent.click(review());
    await waitFor(() => expect(review()).not.toBeChecked());
    expect(host.operations).toEqual([
      { type: 'enableProtocolReview' },
      { type: 'disableProtocolReview' },
    ]);
  });

  it('asks before the study details are removed with the review', async () => {
    const { host } = await open('details', <DetailsPage />, {
      protocol: withReview({ studyContext: { population: 'Adults' } }),
    });
    fireEvent.click(review());
    const question = await screen.findByRole('dialog', {
      name: 'Turn off Automated Protocol Review?',
    });
    expect(host.operations).toEqual([]);
    fireEvent.click(within(question).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(host.operations).toEqual([]);

    fireEvent.click(review());
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Turn off and remove details',
      }),
    );
    await waitFor(() => expect(review()).not.toBeChecked());
    expect(host.operations).toEqual([{ type: 'disableProtocolReview' }]);
  });

  it('removes nothing when another person started to edit while the question was open', async () => {
    const { client, host } = await open('details', <DetailsPage />, {
      protocol: withReview({ studyContext: { population: 'Adults' } }),
    });
    fireEvent.click(review());
    const confirm = await screen.findByRole('button', {
      name: 'Turn off and remove details',
    });
    act(() => client.setLease(FOLLOWING));
    fireEvent.click(confirm);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(host.operations).toEqual([]);
    expect(review()).toBeChecked();
  });

  it('says when the review could not be turned on', async () => {
    await open('details', <DetailsPage />, {
      protocol: withReview(undefined),
      adapt: (client) => {
        const offline = {
          ...client.host('draft'),
          edit: () =>
            Promise.resolve({ status: 'failed', retryable: true } as const),
        };
        return { ...client, host: () => offline };
      },
    });
    fireEvent.click(review());
    expect(
      await screen.findByText('The setting was not changed'),
    ).toBeInTheDocument();
    expect(review()).not.toBeChecked();
  });

  it('can only be read while another person edits', async () => {
    const { host } = await open('details', <DetailsPage />, {
      protocol: withReview(undefined),
      lease: FOLLOWING,
    });
    expect(nameField()).toHaveAttribute('readonly');
    expect(review()).toHaveAttribute('aria-readonly', 'true');
    expect(review()).toHaveAccessibleDescription(REASON);
    fireEvent.click(review());
    expect(review()).not.toBeChecked();
    expect(host.operations).toEqual([]);
  });

  it.each([
    ['name', 'Name and description'],
    ['experiments', 'Experimental features'],
  ])('moves to the section that a link names: %s', async (part, name) => {
    window.history.replaceState(null, '', `/#${part}`);
    await open('details', <DetailsPage />);
    expect(screen.getByRole('region', { name })).toHaveFocus();
  });
});

it.each([
  ['codebook', <CodebookPage key="page" />],
  ['resources', <ResourcesPage key="page" />],
  ['languages', <LanguagesPage key="page" />],
  ['summary', <SummaryPage key="page" />],
  ['review', <ReviewPage key="page" />],
  ['details', <DetailsPage key="page" />],
] as const)(
  'says that the %s of a version in an older schema cannot be shown',
  async (page, element) => {
    const { main } = await open(page, element, { source: 'v1' });
    expect(
      main.getByRole('heading', { name: 'This page cannot be shown' }),
    ).toBeInTheDocument();
    expect(main.getByText(/uses schema 8\./)).toBeInTheDocument();
  },
);
