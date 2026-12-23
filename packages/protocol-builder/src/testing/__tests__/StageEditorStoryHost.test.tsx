import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import StageEditorShell from '../../form/StageEditorShell.tsx';
import { ResourceClientProvider } from '../../resources/client.tsx';
import PageContentSection from '../../sections/page-content/PageContentSection.tsx';
import { STAGE_TYPES } from '../../stage-types.ts';
import { StageEditSession } from '../../stageEdit.tsx';
import { chooseFromInsertMenu } from '../insertMenu.ts';
import {
  fixtureStageId,
  fixtureStageIds,
  loadFixtureStage,
} from '../protocolFixture.ts';
import { StageEditorStoryHost } from '../StageEditorStoryHost.tsx';

/**
 * The smallest editor there is: the shell, and one shared section inside it.
 *
 * What is under test here is the HOST — that it can open every interface the
 * fixture holds — so the editor it mounts has to be one that works for all of
 * them, and has to be small enough that a failure is the host's.
 */
const renderHost = (stageId: string) =>
  render(
    <StageEditorStoryHost
      stageId={stageId}
      renderEditor={({ target, formId, onSaved, actions }) => (
        <ResourceClientProvider>
          <StageEditSession target={target} formId={formId} onSaved={onSaved}>
            <StageEditorShell actions={actions}>
              {/* The host's own chrome draws the stage's name; nothing here
                  is about the sections. */}
              {null}
            </StageEditorShell>
          </StageEditSession>
        </ResourceClientProvider>
      )}
    />,
  );

describe('the host every stage editor’s stories run in', () => {
  /**
   * Without this, the sweep below would be a sweep over whichever interfaces
   * somebody remembered to put in the fixture, and an interface added to the
   * schema with no fixture stage would be covered by nothing while every test
   * here went on passing.
   */
  it('opens a protocol with a stage of every interface in it', () => {
    const types = fixtureStageIds().map(
      (stageId) => loadFixtureStage(stageId).type,
    );

    expect([...new Set(types)].toSorted()).toEqual([...STAGE_TYPES].toSorted());
  });

  it.each(fixtureStageIds())('mounts an editor over %s', async (stageId) => {
    renderHost(stageId);

    expect(
      screen.getByRole('status', { name: 'Save status' }),
    ).toHaveTextContent('Nothing saved yet.');
    // The host answers the acquire over a promise, however near it is, so the
    // form is drawn a turn after the story mounts.
    expect(
      await screen.findByRole('textbox', { name: 'Stage name' }),
    ).toBeInTheDocument();
  });
});

/**
 * The two options a family's story needs from the host, and the two nothing
 * else in this package passes yet.
 *
 * Both are spreads into the protocol the host serves, so a typo in either would
 * be invisible here and would surface in a family PR as a story that renders
 * the wrong thing. `assets` has to reach BOTH the protocol's manifest and the
 * host's own files — a stage pointing at an entry only one of them holds is a
 * stage a host would refuse — and `createResourceId` has to reach the host's
 * resource store, because a fresh uuid on every run would make a story's page
 * differ from itself in every visual comparison.
 */
describe('what a family’s story tells the host', () => {
  const renderPageHost = () =>
    render(
      <StageEditorStoryHost
        stageId={fixtureStageId('information-1')}
        assets={{
          extra_photo: {
            name: 'Extra photo',
            type: 'image',
            source: 'extra.png',
          },
        }}
        createResourceId={() => 'story-resource-1'}
        renderEditor={({ target, formId, onSaved, actions }) => (
          <ResourceClientProvider>
            <StageEditSession target={target} formId={formId} onSaved={onSaved}>
              <StageEditorShell actions={actions}>
                <PageContentSection />
              </StageEditorShell>
            </StageEditSession>
          </ResourceClientProvider>
        )}
      />,
    );

  it('offers an asset the story added, and names a staged file the way the story asked', async () => {
    const user = userEvent.setup();
    renderPageHost();

    await screen.findByRole('button', { name: 'Insert' });
    await chooseFromInsertMenu(user, /^Image/);

    // The manifest half: the story's own entry is offered beside the
    // fixture's.
    expect(await screen.findByText('Extra photo')).toBeInTheDocument();

    // The resource half: a file imported here is staged under the id the story
    // named, and that id is what the saved block points at.
    await user.upload(
      await screen.findByLabelText('Choose a file from your computer'),
      new File(['a picture'], 'skyline.png', { type: 'image/png' }),
    );
    // The browser closes. (The block it placed is selected, which opens the
    // block's own settings, so "no dialog" is not what to wait for.)
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Choose an image' }),
      ).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole('button', { name: 'Save stage' }));

    await waitFor(() =>
      expect(
        screen.getByRole('region', {
          name: 'What the host was asked to commit',
        }),
      ).toHaveTextContent('asset:story-resource-1'),
    );
  });
});
