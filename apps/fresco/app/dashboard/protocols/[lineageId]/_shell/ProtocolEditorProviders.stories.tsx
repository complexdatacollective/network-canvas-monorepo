import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { expect, waitFor, within } from 'storybook/test';

import SubmitButton from '@codaco/fresco-ui/form/SubmitButton';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { focusStageSection } from '@codaco/protocol-builder/form/stageSections';
import { EditorHostProvider } from '@codaco/protocol-builder/host/EditorHostProvider';
import { ProtocolBuilder } from '@codaco/protocol-builder/ProtocolBuilder';
import type {
  StageEditorActions,
  StageSectionsStore,
} from '@codaco/protocol-builder/stage-editor-contract';
import StageEditor from '@codaco/protocol-builder/StageEditor';
import {
  fixtureProtocol,
  fixtureStageId,
} from '@codaco/protocol-builder/testing/protocolFixture';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';

import ProtocolEditorProviders from './ProtocolEditorProviders';

const SectionList = ({ sections }: { sections: StageSectionsStore }) => {
  const entries = useSyncExternalStore(
    sections.subscribe,
    sections.getSnapshot,
    sections.getServerSnapshot,
  );
  return (
    <ul className="flex flex-col gap-1">
      {entries.map((section) => (
        <li key={section.id}>
          <button
            type="button"
            className="focusable w-full rounded-sm px-2 py-1 text-start"
            onClick={() => focusStageSection(section.id)}
          >
            {section.title}
          </button>
        </li>
      ))}
    </ul>
  );
};

const actionsWithListIn = (list: HTMLElement | null): StageEditorActions =>
  function StageActions({ formId, readOnly, sections }) {
    return (
      <>
        {list !== null &&
          createPortal(<SectionList sections={sections} />, list)}
        <SubmitButton form={formId} disabled={readOnly}>
          Finished editing
        </SubmitButton>
      </>
    );
  };

const TwoColumnStage = () => {
  const [host] = useState(() =>
    createFakeClient({ protocol: fixtureProtocol() }).host('draft'),
  );
  const [list, setList] = useState<HTMLElement | null>(null);
  return (
    <ProtocolEditorProviders>
      <EditorHostProvider host={host}>
        <ProtocolBuilder
          adapter={host.adapter}
          protocolId={host.protocol.getSnapshot().protocolId}
        >
          <div className="tablet-landscape:grid-cols-[16rem_minmax(0,1fr)] grid w-full gap-6 p-6">
            <Surface
              as="nav"
              aria-label="Stage sections"
              spacing="sm"
              className="self-start"
              ref={setList}
            />
            <StageEditor
              target={{
                sectionId: sectionId({
                  kind: 'stage',
                  stageId: fixtureStageId('sociogram-1'),
                }),
              }}
              formId="stage-form"
              actions={actionsWithListIn(list)}
            />
          </div>
        </ProtocolBuilder>
      </EditorHostProvider>
    </ProtocolEditorProviders>
  );
};

const meta = {
  title: 'Dashboard/Protocol editor/Stage editor',
  component: TwoColumnStage,
  decorators: [withFrescoLocale],
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true },
    a11y: { test: 'error' },
    viewport: {
      options: {
        laptop: {
          name: 'Laptop',
          styles: { width: '1280px', height: '900px' },
        },
        wide: { name: 'Wide', styles: { width: '1440px', height: '900px' } },
      },
    },
  },
  globals: { viewport: { value: 'laptop' } },
} satisfies Meta<typeof TwoColumnStage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TwoColumns: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = await canvas.findByRole('navigation', {
      name: 'Stage sections',
    });
    await waitFor(
      () => expect(within(list).queryAllByRole('button')).not.toHaveLength(0),
      { timeout: 10_000 },
    );
    const form = canvasElement.querySelector('#stage-form');
    if (form === null) throw new Error('The stage has no form');

    const listBox = list.getBoundingClientRect();
    const formBox = form.getBoundingClientRect();
    const beside =
      formBox.left >= listBox.right || formBox.right <= listBox.left;
    await expect(beside).toBe(true);
    await expect(formBox.top).toBeLessThan(listBox.bottom);
    await expect(formBox.width).toBeGreaterThan(800);

    // Declared in the stylesheet of Fresco. A page is as high as the window
    // without the navigation bar (5rem), the space below it (0.5rem), the
    // bottom bar (4rem) and the space below that (1rem).
    const page = document.createElement('div');
    page.style.height = 'var(--protocol-builder-page-height)';
    document.body.append(page);
    const { height } = page.getBoundingClientRect();
    page.remove();
    await expect(height).toBe(window.innerHeight - 10.5 * 16);

    // Only the printable summary of the editor has a class with this width.
    const rules = Array.from(document.styleSheets).flatMap(({ cssRules }) =>
      Array.from(cssRules, ({ cssText }) => cssText),
    );
    await expect(rules.some((rule) => rule.includes('max-width: 7cm'))).toBe(
      true,
    );
  },
};

export const TwoColumnsOnAWideScreen: Story = {
  globals: { viewport: { value: 'wide' } },
  play: TwoColumns.play,
};
