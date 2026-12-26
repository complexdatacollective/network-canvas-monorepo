import type { Meta, StoryObj } from '@storybook/react-vite';
import { StrictMode, useState } from 'react';
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import { SectionHeaderActionContext } from '../form/sectionHeaderAction.ts';
import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import { ProtocolBuilder } from '../ProtocolBuilder.tsx';
import StageEditor from '../StageEditor.tsx';
import StageEditorScroller from '../stagePage/StageEditorScroller.tsx';
import StageTitle from '../stagePage/StageTitle.tsx';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import {
  fixtureProtocol,
  loadFixtureStage,
} from '../testing/protocolFixture.ts';
import { renderSectionWalkthroughButton } from './SectionWalkthroughButton.tsx';
import StageWalkthrough from './StageWalkthrough.tsx';
import WalkthroughButton from './WalkthroughButton.tsx';

const BAR = '4rem';
const MENU = '14rem';
const target = {
  sectionId: sectionId({
    kind: 'stage',
    stageId: loadFixtureStage('information-1').id,
  }),
};

const renderHeader = (hasMenu: boolean) => (
  <>
    <StageTitle
      walkthrough={<WalkthroughButton />}
      heightVariable="--stage-title-height"
    />
    <StageWalkthrough
      coveredTop={BAR}
      coveredStart={hasMenu ? MENU : undefined}
    />
  </>
);

/** A stage's page, under a bar that covers the top of it, beside a menu. */
function StageWithGuide({ hasMenu }: Readonly<{ hasMenu: boolean }>) {
  const [host] = useState(() =>
    createMemoryEditorHost({ protocol: fixtureProtocol() }),
  );
  return (
    <DialogProvider>
      <EditorHostProvider host={host}>
        <div className="relative isolate h-dvh">
          <div className="bg-surface-1 text-surface-1-contrast absolute inset-x-0 top-0 z-20 flex h-16 items-center px-6">
            <Heading level="h1" margin="none">
              The host’s own bar
            </Heading>
          </div>
          {hasMenu && (
            <aside
              aria-label="The host’s own menu"
              className="bg-surface-1 text-surface-1-contrast absolute inset-s-0 top-16 bottom-0 z-20 flex w-56 items-end p-6"
            >
              <Button data-walkthrough-control="preview">Preview</Button>
            </aside>
          )}
          <StageEditorScroller coveredTop={BAR} coveredBottom="0px">
            <div
              className={cx(
                'mx-auto w-full max-w-4xl pt-20',
                hasMenu && 'ms-56 w-auto',
              )}
            >
              <ProtocolBuilder
                adapter={host.adapter}
                protocolId={host.protocol.getSnapshot().protocolId}
              >
                <EnclosingHeadingLevel level="h2">
                  <SectionHeaderActionContext
                    value={renderSectionWalkthroughButton}
                  >
                    <StageEditor
                      target={target}
                      formId="stage-form"
                      header={() => renderHeader(hasMenu)}
                    />
                  </SectionHeaderActionContext>
                </EnclosingHeadingLevel>
              </ProtocolBuilder>
            </div>
          </StageEditorScroller>
        </div>
      </EditorHostProvider>
    </DialogProvider>
  );
}

const meta = {
  title: 'Stage page/Walkthrough',
  component: StageWithGuide,
  args: { hasMenu: false },
  parameters: {
    docs: {
      description: {
        component:
          'A guide to the stage being edited, in a panel over its page. It opens from the button beside the stage’s name, or at the step about one section from the button beside that section’s title. The panel keeps clear of the host’s bars and of the section that its step is about, which it rings.',
      },
    },
  },
} satisfies Meta<typeof StageWithGuide>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Opened from the button beside the stage's name, at its first step. */
export const FirstStep: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();
    await userEvent.click(
      await page.findByRole('button', { name: 'Walkthrough' }),
    );
    const panel = await page.findByRole('region', {
      name: 'What an information stage is',
    });
    await waitFor(async () => {
      await expect(panel.querySelector('svg[viewBox]')).toBeVisible();
      await expect(panel.getBoundingClientRect().top).toBeGreaterThan(64);
    });
  },
};

/** Opened from a section's own button, beside the section, which is ringed. */
export const AboutASection: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();
    await userEvent.click(
      await page.findByRole('button', {
        name: 'Walk me through Configure content',
      }),
    );
    await expect(
      await page.findByRole('region', { name: 'Write the page heading' }),
    ).toBeVisible();
  },
};

/**
 * Goes through the guide, and checks at each step that the whole panel can be
 * seen, and that the ring is on what the step is about.
 */
const walkThrough = async (body: HTMLElement, startsAt: number) => {
  const page = within(body);
  await awaitPassiveEffects();
  await userEvent.click(
    await page.findByRole('button', { name: 'Walkthrough' }),
  );
  let ringed = 0;
  for (let step = 1; ; step += 1) {
    const position = await page.findByText(
      new RegExp(String.raw`^Step ${step} of \d+$`, 'u'),
    );
    const panel = position.closest('section');
    if (panel === null) throw new Error('The guide has no panel');
    await waitFor(async () => {
      const box = panel.getBoundingClientRect();
      await expect(box.height).toBeGreaterThan(200);
      await expect(box.top).toBeGreaterThanOrEqual(64);
      await expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
      await expect(box.left).toBeGreaterThanOrEqual(startsAt);
      await expect(box.right).toBeLessThanOrEqual(window.innerWidth);
    });
    const ring = body.querySelector('[data-walkthrough-ring]');
    if (ring === null) throw new Error('The guide has no ring');
    if (getComputedStyle(ring).opacity !== '0') {
      ringed += 1;
      await waitFor(async () => {
        const { top, left, height } = ring.getBoundingClientRect();
        const tops = [
          ...body.querySelectorAll(
            '[data-section-key], [data-field-name], [data-walkthrough-control]',
          ),
        ].map((element) => element.getBoundingClientRect());
        await expect(
          tops.some(
            (box) =>
              Math.abs(box.top - 8 - top) < 1 &&
              Math.abs(box.left - 8 - left) < 1 &&
              Math.abs(box.height + 16 - height) < 1,
          ),
        ).toBe(true);
      });
    }
    const next = within(panel).queryByRole('button', { name: 'Next' });
    if (next === null) break;
    await userEvent.click(next);
  }
  await expect(ringed).toBeGreaterThan(0);
  await userEvent.click(page.getByRole('button', { name: 'Finish' }));
  await waitFor(() =>
    expect(page.queryByRole('button', { name: 'Finish' })).toBeNull(),
  );
};

/**
 * React runs each effect twice in a host's development build with strict mode,
 * the second time before anything that the first one moved has been drawn.
 */
export const InStrictMode: Story = {
  render: (args) => (
    <StrictMode>
      <StageWithGuide {...args} />
    </StrictMode>
  ),
  play: ({ canvasElement }) => walkThrough(canvasElement.ownerDocument.body, 0),
};

const nextFrame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });

/**
 * The panel keeps clear of a menu at the start of the page as well, also when
 * it is dragged onto the menu.
 */
export const BesideAMenu: Story = {
  args: { hasMenu: true },
  play: async ({ canvasElement }) => {
    const { body } = canvasElement.ownerDocument;
    await walkThrough(body, 224);

    const page = within(body);
    await userEvent.click(page.getByRole('button', { name: 'Walkthrough' }));
    const panel = await page.findByRole('region', {
      name: 'What an information stage is',
    });
    const start = panel.getBoundingClientRect();
    const handle = within(panel).getByText('Walkthrough');
    const at = (clientX: number) => ({
      clientX,
      clientY: start.top + 20,
      isPrimary: true,
      pointerId: 1,
    });
    await fireEvent.pointerDown(handle, {
      ...at(start.left + 40),
      button: 0,
      buttons: 1,
    });
    for (const clientX of [start.left, 200, 60]) {
      await nextFrame();
      await fireEvent.pointerMove(handle, { ...at(clientX), buttons: 1 });
    }
    await waitFor(() =>
      expect(panel.getBoundingClientRect().left).toBeLessThan(224),
    );
    await fireEvent.pointerUp(handle, at(60));
    await waitFor(() =>
      expect(panel.getBoundingClientRect().left).toBeGreaterThanOrEqual(224),
    );
  },
};
