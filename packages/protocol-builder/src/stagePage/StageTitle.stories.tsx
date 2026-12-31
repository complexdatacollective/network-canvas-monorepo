import type { Meta, StoryObj } from '@storybook/react-vite';
import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { expect, waitFor, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import Heading from '@codaco/fresco-ui/typography/Heading';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import { ProtocolBuilder } from '../ProtocolBuilder.tsx';
import StageEditor from '../StageEditor.tsx';
import { createInMemoryHost } from '../testing/host/createInMemoryHost.ts';
import StageTitle from './StageTitle.tsx';

const STAGE_ID = 'welcome-screen';
const STAGE_SECTION = sectionId({ kind: 'stage', stageId: STAGE_ID });

const STAGE: SectionDoc = {
  id: STAGE_ID,
  type: 'Information',
  label: 'Welcome to the study',
  content: { en: '# Welcome' },
};

/**
 * A stage editor's page, cut down to the gutter, the query container the two
 * columns are decided in, and the columns. The same nesting as
 * the pages that draw it, because that is what the measurements below mean
 * anything about: a container on the wrong element changes the width the title
 * is answered about and nothing else would notice.
 */
function StageTitleInTheRoute({
  creating = false,
}: Readonly<{
  /** Opens a stage the interview does not contain yet, as the create flow does. */
  creating?: boolean;
}>) {
  const [host] = useState(() =>
    createInMemoryHost({
      sections: {
        [sectionId({ kind: 'settings' })]: {
          name: 'Stage title proof host',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
        },
        [sectionId({ kind: 'stageOrder' })]: { stages: [STAGE_ID] },
        [sectionId({ kind: 'assets' })]: {},
        [STAGE_SECTION]: STAGE,
      },
    }),
  );

  // Inside the provider of the form, and drawn above both columns.
  const [titleHost, setTitleHost] = useState<HTMLElement | null>(null);
  const renderHeader = useCallback(
    () => titleHost && createPortal(<StageTitle />, titleHost),
    [titleHost],
  );

  return (
    <div className="h-full overflow-y-auto pb-32" data-testid="page">
      {/* The route's own heading, which the title's `h2` counts from. */}
      <Heading level="h1" className="sr-only">
        Welcome to the study
      </Heading>
      <div className="phone-landscape:px-6 px-4">
        <div
          className="@container mx-auto w-full max-w-6xl"
          data-testid="page-column"
        >
          <div ref={setTitleHost} className="mb-6" />
          <div className="grid grid-cols-1 gap-6 @min-[60rem]:grid-cols-[16rem_minmax(0,1fr)] @min-[60rem]:gap-10">
            <div data-testid="list-column" className="min-h-1" />
            <div
              className="phone-landscape:-mx-6 -mx-4"
              data-testid="editor-column"
            >
              <DialogProvider>
                <ProtocolBuilder
                  adapter={host.adapter}
                  protocolId={host.protocolId}
                >
                  <EnclosingHeadingLevel level="h2">
                    <StageEditor
                      target={
                        creating
                          ? { stageType: 'Information', position: 1 }
                          : { sectionId: STAGE_SECTION }
                      }
                      formId="stage-form"
                      header={renderHeader}
                    />
                  </EnclosingHeadingLevel>
                </ProtocolBuilder>
              </DialogProvider>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const meta = {
  title: 'Stage page/Stage title',
  component: StageTitleInTheRoute,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The stage being edited, at the top of its page: a picture of the interface, its name at hero size, what kind of stage it is and where that interface is documented. It comes from the editor’s header slot, inside the form’s own provider, because the name is a field of that form. The page draws it above the section list and the form, in line with both.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageTitleInTheRoute>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A stage the interview already contains, with the name the researcher gave it. */
export const Editing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The acquire is answered over a promise, so the editor arrives a turn
    // after the story mounts.
    await awaitPassiveEffects();
    const name = await canvas.findByRole('textbox', { name: 'Stage name' });
    await expect(name).toHaveValue('Welcome to the study');
    await expect(canvas.getByText('Information')).toBeInTheDocument();
    await expect(
      canvas.getByRole('link', { name: 'Documentation' }),
    ).toHaveAttribute(
      'href',
      'https://documentation.networkcanvas.com/en/design-protocols/interface-documentation/information/',
    );

    /*
      3.5rem between the title and the first section, measured rather than
      asserted about classes — a class list is the source written out twice.
      The title is found through the relationship it declares: the element that
      names itself by the heading inside it.

      Measured from where the title stops PAINTING, not from its border box:
      2rem of that 3.5rem is the title's own bottom padding. The remaining
      1.5rem is the margin below it.
      Taking the border box alone would read 1.5rem and call this a regression
      while nothing on screen had moved.
    */
    const heading = canvas.getByRole('heading', {
      level: 2,
      name: 'Stage name',
    });
    const title = canvasElement.querySelector(
      `[aria-labelledby="${CSS.escape(heading.id)}"]`,
    );
    if (!(title instanceof HTMLElement)) {
      throw new Error('the title is not on the page');
    }
    const firstSection = canvas.getByRole('region', {
      name: 'Configure content',
    });
    const titlePaintsTo =
      title.getBoundingClientRect().bottom -
      Number.parseFloat(getComputedStyle(title).paddingBottom);
    await expect(
      firstSection.getBoundingClientRect().top - titlePaintsTo,
    ).toBeCloseTo(56, 0);

    // In line with the columns below: the picture is centered above the list of
    // the sections, and the name begins where the sections do.
    const picture = title.querySelector('svg[data-interface]');
    if (!picture) throw new Error('the picture is not on the page');
    const center = (element: Element) => {
      const { left, width } = element.getBoundingClientRect();
      return left + width / 2;
    };
    await expect(center(picture)).toBeCloseTo(
      center(canvas.getByTestId('list-column')),
      0,
    );
    await expect(name.getBoundingClientRect().left).toBeCloseTo(
      firstSection.getBoundingClientRect().left,
      0,
    );

    /*
      Where the picture is allowed beside the name — a fact about the ROOM that
      the page's own column has. It arrives at 48rem of it, which leaves the
      name 768 − 14rem of picture − 32 of gap = 512px.
    */
    const column = canvas.getByTestId('page-column');
    const scroller = canvas.getByTestId('page');
    const initialWidth = scroller.style.width;
    /*
      The column is a grid track inside a capped, guttered container, so the
      width to ASK for is not the width wanted: converged on instead, which two
      passes settle because every step between is a fixed subtraction.
    */
    const atColumnWidth = async (width: number) => {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const measured = column.getBoundingClientRect().width;
        if (Math.abs(measured - width) < 0.5) break;
        const outer = scroller.getBoundingClientRect().width;
        scroller.style.width = `${outer + (width - measured)}px`;
        await new Promise(requestAnimationFrame);
      }
      // A container query resolves in layout, so the frame after the write is
      // the first that can have answered it.
      await new Promise(requestAnimationFrame);
      await expect(column.getBoundingClientRect().width).toBeCloseTo(width, 0);
      return {
        title: getComputedStyle(title).display,
        name: name.getBoundingClientRect().width,
      };
    };

    // One pixel below the threshold is still one column.
    const narrow = await atColumnWidth(767);
    await expect(narrow.title).toBe('flex');
    await expect(narrow.name).toBeCloseTo(767, 0);

    // At the threshold the rail arrives and the name is at its narrowest.
    const atThreshold = await atColumnWidth(768);
    await expect(atThreshold.title).toBe('grid');
    await expect(atThreshold.name).toBeCloseTo(512, 0);

    // Left as the story draws itself, so Chromatic photographs the page.
    scroller.style.width = initialWidth;
  },
};

/**
 * A stage being created: its name is proposed from what it collects rather
 * than typed by anybody, so there is nothing for the researcher to be dropped into, and the title claims no
 * focus.
 */
export const BeingCreated: Story = {
  args: { creating: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    // Named from what the stage is, so the editor opens with something to
    // recognise it by rather than an empty required field.
    const name = await canvas.findByRole('textbox', { name: 'Stage name' });
    await waitFor(async () => {
      await expect(name).toHaveValue('Information');
    });
    // And the cursor is NOT in it: the stage arrives named, so this is an
    // ordinary route arrival and the route's own heading keeps the focus.
    await expect(name).not.toHaveFocus();
  },
};
