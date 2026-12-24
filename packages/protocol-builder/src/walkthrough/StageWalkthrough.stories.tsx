import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import Heading from '@codaco/fresco-ui/typography/Heading';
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
const target = {
  sectionId: sectionId({
    kind: 'stage',
    stageId: loadFixtureStage('information-1').id,
  }),
};

const renderHeader = () => (
  <>
    <StageTitle
      walkthrough={<WalkthroughButton />}
      heightVariable="--stage-title-height"
    />
    <StageWalkthrough coveredTop={BAR} />
  </>
);

/** A stage's page, under a bar that covers the top of it. */
function StageWithGuide() {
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
          <StageEditorScroller coveredTop={BAR} coveredBottom="0px">
            <div className="mx-auto w-full max-w-4xl pt-20">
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
                      header={renderHeader}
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
