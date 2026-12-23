import { Toast } from '@base-ui/react/toast';
import {
  render,
  screen,
  waitFor,
  waitForElementToBeRemoved,
  within,
} from '@testing-library/react';
import { type ReactNode, useMemo } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { reduced, springs } from '@codaco/fresco-ui/motion';
import {
  ToolbarButton,
  ToolbarGroup,
  ToolbarIconButton,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { ACTION_TOOLBAR_REACH_VARIABLE } from '~/utils/actionToolbarReach';

import {
  ActionToolbarProvider,
  toolbarEnterExitMotion,
  useActionToolbar,
} from './ActionToolbar';

// The toolbar's transition comes from the shared presets: watch which one it
// asks for.
vi.mock('@codaco/fresco-ui/motion', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@codaco/fresco-ui/motion')>();
  return { ...actual, reduced: vi.fn(actual.reduced) };
});

const TimelineToolbarController = () => {
  const props = useMemo(
    () => ({
      actions: <ToolbarButton key="export">Export</ToolbarButton>,
      navigation: (
        <ToolbarGroup key="leave" aria-label="Leave">
          <ToolbarButton>Close protocol</ToolbarButton>
        </ToolbarGroup>
      ),
    }),
    [],
  );

  useActionToolbar(props);
  return null;
};

const StageToolbarController = ({ issues = false }: { issues?: boolean }) => {
  const props = useMemo(
    () => ({
      actions: <ToolbarButton key="preview">Preview</ToolbarButton>,
      developerActions: (
        <ToolbarButton key="save-source">Save to source</ToolbarButton>
      ),
      issues: issues ? (
        <ToolbarButton key="issues">2 issues</ToolbarButton>
      ) : undefined,
      navigation: (
        <ToolbarGroup key="close" aria-label="Close">
          <ToolbarButton>Finished Editing</ToolbarButton>
        </ToolbarGroup>
      ),
    }),
    [issues],
  );

  useActionToolbar(props);
  return null;
};

const NavigationToolbarController = ({ visible }: { visible: boolean }) => {
  const props = useMemo(
    () => ({
      navigation: visible ? (
        <ToolbarGroup key="history" aria-label="History">
          <ToolbarIconButton aria-label="Undo" icon={<span />} />
        </ToolbarGroup>
      ) : undefined,
    }),
    [visible],
  );

  useActionToolbar(props);
  return null;
};

const actionsToolbar = () => screen.getByRole('toolbar', { name: 'Actions' });
const navigationToolbar = () =>
  screen.getByRole('toolbar', { name: 'Navigation' });
const buttonNames = (toolbar: HTMLElement) =>
  within(toolbar)
    .getAllByRole('button')
    .map((button) => button.textContent);

// Feedback, which every page has, reports through the app's toasts.
const renderToolbars = (ui: ReactNode) =>
  render(ui, { wrapper: Toast.Provider });

describe('ActionToolbarProvider', () => {
  it('publishes how far up the page its toolbars reach', async () => {
    const reach = () =>
      document.documentElement.style.getPropertyValue(
        ACTION_TOOLBAR_REACH_VARIABLE,
      );
    const { unmount } = renderToolbars(
      <ActionToolbarProvider>
        <TimelineToolbarController />
      </ActionToolbarProvider>,
    );
    // 600px is what the test environment's `ResizeObserver` reports for
    // every element: the published value is the observed one.
    await waitFor(() => expect(reach()).toBe('600px'));
    unmount();
    expect(reach()).toBe('');
  });

  it('offers only Feedback on a page that publishes nothing', () => {
    renderToolbars(<ActionToolbarProvider>{null}</ActionToolbarProvider>);

    expect(buttonNames(actionsToolbar())).toEqual(['Feedback']);
    expect(screen.queryByRole('toolbar', { name: 'Navigation' })).toBeNull();
  });

  it('puts the actions, then Feedback, then the developer actions, with nothing between them', () => {
    renderToolbars(
      <ActionToolbarProvider>
        <StageToolbarController />
      </ActionToolbarProvider>,
    );

    expect(buttonNames(actionsToolbar())).toEqual([
      'Preview',
      'Feedback',
      'Save to source',
    ]);
    expect(within(actionsToolbar()).queryByRole('separator')).toBeNull();
    expect(buttonNames(navigationToolbar())).toEqual(['Finished Editing']);
  });

  it('puts the issues last, in a group of their own behind the one separator', () => {
    renderToolbars(
      <ActionToolbarProvider>
        <StageToolbarController issues />
      </ActionToolbarProvider>,
    );

    expect(buttonNames(actionsToolbar()).at(-1)).toBe('2 issues');
    expect(within(actionsToolbar()).getAllByRole('separator')).toHaveLength(1);
    expect(
      buttonNames(
        within(actionsToolbar()).getByRole('group', { name: 'Issues' }),
      ),
    ).toEqual(['2 issues']);
  });

  it('keeps the same toolbars, and the same Feedback button, while the page changes', () => {
    const { rerender } = renderToolbars(
      <ActionToolbarProvider>
        <TimelineToolbarController />
      </ActionToolbarProvider>,
    );
    const actions = actionsToolbar();
    const navigation = navigationToolbar();
    const feedback = screen.getByRole('button', { name: 'Feedback' });

    rerender(
      <ActionToolbarProvider>
        <StageToolbarController />
      </ActionToolbarProvider>,
    );

    expect(actionsToolbar()).toBe(actions);
    expect(navigationToolbar()).toBe(navigation);
    expect(screen.getByRole('button', { name: 'Feedback' })).toBe(feedback);
    expect(
      screen.getByRole('button', { name: 'Finished Editing' }),
    ).toBeInTheDocument();
  });

  it('keeps its controls in place while the part of a page that takes them over is read', () => {
    // A page publishes what it can at once, and the part of it that comes
    // later publishes the rest.
    const page = (part: 'timeline' | 'opening' | 'open') => (
      <ActionToolbarProvider>
        {part === 'timeline' ? (
          <TimelineToolbarController key="timeline" />
        ) : (
          <StageToolbarController key="page" />
        )}
        {part === 'open' ? <StageToolbarController key="part" issues /> : null}
      </ActionToolbarProvider>
    );
    const { rerender } = renderToolbars(page('timeline'));
    const navigation = navigationToolbar();

    rerender(page('opening'));
    const preview = screen.getByRole('button', { name: 'Preview' });
    expect(navigationToolbar()).toBe(navigation);

    rerender(page('open'));
    expect(
      screen.getByRole('button', { name: '2 issues' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preview' })).toBe(preview);
    expect(navigationToolbar()).toBe(navigation);

    rerender(page('opening'));
    expect(screen.getByRole('button', { name: 'Preview' })).toBe(preview);
    expect(navigationToolbar()).toBe(navigation);
  });

  it('keeps the last navigation control on screen when the toolbar overflows', () => {
    const { rerender } = renderToolbars(
      <ActionToolbarProvider>
        <TimelineToolbarController />
      </ActionToolbarProvider>,
    );
    const lane = navigationToolbar();
    let scrollLeft = 0;
    Object.defineProperty(lane, 'clientWidth', { get: () => 200 });
    Object.defineProperty(lane, 'scrollLeft', {
      get: () => scrollLeft,
      set: (next: number) => {
        scrollLeft = next;
      },
    });
    // The toolbar measures the lane's content from its segments' layout boxes,
    // and the segment arriving with the new route is a new element.
    const segmentWidth = vi
      .spyOn(HTMLElement.prototype, 'offsetWidth', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.parentElement === lane ? 320 : 0;
      });

    try {
      rerender(
        <ActionToolbarProvider>
          <StageToolbarController />
        </ActionToolbarProvider>,
      );

      expect(scrollLeft).toBe(120);
    } finally {
      segmentWidth.mockRestore();
    }
  });

  it('animates the navigation toolbar in and out, and leaves the actions in place', async () => {
    const { rerender } = renderToolbars(
      <ActionToolbarProvider>
        <NavigationToolbarController visible={false} />
      </ActionToolbarProvider>,
    );
    const actions = actionsToolbar();
    expect(screen.queryByRole('toolbar', { name: 'Navigation' })).toBeNull();
    expect(toolbarEnterExitMotion.hidden).toMatchObject({
      opacity: 0,
      y: 'calc(100% + 1.25rem)',
    });
    expect(vi.mocked(reduced)).toHaveBeenCalledWith(springs.pop, false);

    rerender(
      <ActionToolbarProvider>
        <NavigationToolbarController visible />
      </ActionToolbarProvider>,
    );
    const navigation = navigationToolbar();

    rerender(
      <ActionToolbarProvider>
        <NavigationToolbarController visible={false} />
      </ActionToolbarProvider>,
    );

    await waitForElementToBeRemoved(navigation);
    expect(actionsToolbar()).toBe(actions);
  });
});
