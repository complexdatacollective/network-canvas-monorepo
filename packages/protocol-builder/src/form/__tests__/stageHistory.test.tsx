import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import { withMod } from '@codaco/fresco-ui/testing/modKey';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import BuilderSection from '../../sections/BuilderSection.tsx';
import NameGeneratorPromptsSection from '../../sections/name-generator-prompts/NameGeneratorPromptsSection.tsx';
import PageContentSection from '../../sections/page-content/PageContentSection.tsx';
import { useOnResearcherChange } from '../../sections/researcherChange.ts';
import { changeSubjectTo } from '../../sections/subject-picker/__tests__/changeSubject.ts';
import {
  attributeField,
  attributeTrigger,
} from '../../testing/attributePicker.ts';
import {
  fixtureStageIds,
  fixtureTypeId,
} from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';
import { createStageHistoryProbe } from '../../testing/stageHistoryProbe.tsx';
import { useStageEditorForm } from '../stageEditorContext.ts';
import { useStageValue } from '../stageFormHooks.ts';
import { STAGE_HISTORY_LIMIT, TYPING_PAUSE_MS } from '../stageHistory.ts';

const OPENING = { canUndo: false, canRedo: false, unsaved: false };

/** Lets effects, and what they schedule, run. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve);
    });
  });

/** Moves the clock past the pause that ends a run of typing. */
const pause = () => vi.setSystemTime(Date.now() + TYPING_PAUSE_MS + 1);

/**
 * A default that the editor writes for itself once the switch is on, as many
 * sections do, in an effect and so after the change that called for it.
 */
function FollowsTheSwitch() {
  const { storeApi } = useStageEditorForm();
  const on = useStageValue('shown') === true;
  useEffect(() => {
    const state = storeApi.getState();
    const wanted = on ? 'written by the editor' : undefined;
    if (state.getFieldState('derived')?.value !== wanted) {
      state.setFieldValue('derived', wanted);
    }
  }, [on, storeApi]);
  return null;
}

const sections = (
  <>
    <BuilderSection sectionKey="page-content" title="Page content">
      <Field name="heading" label="Heading" component={InputField} />
      <Field name="note" label="Note" component={InputField} />
      <Field name="shown" label="Shown" component={ToggleField} />
      <Field name="derived" label="Derived" component={InputField} />
      <FollowsTheSwitch />
    </BuilderSection>
    <BuilderSection
      sectionKey="interviewer-guidance"
      title="Interview script"
      capability={{
        fields: ['interviewScript', 'scriptNotes'],
        confirmClear: {
          title: { id: 'test.title', defaultMessage: 'Remove the script?' },
          description: { id: 'test.description', defaultMessage: 'It goes.' },
          confirmLabel: { id: 'test.confirm', defaultMessage: 'Remove script' },
        },
      }}
    >
      <Field name="interviewScript" label="Script" component={InputField} />
    </BuilderSection>
  </>
);

/** Tells `changed` each time the researcher sets the switch. */
function TellsOfTheSwitch({ changed }: Readonly<{ changed: () => void }>) {
  useOnResearcherChange('shown', changed);
  return null;
}

const openEditor = async ({
  readOnly = false,
  fields = {},
  changed,
}: Readonly<{
  readOnly?: boolean;
  fields?: SectionDoc;
  changed?: () => void;
}> = {}) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const history = createStageHistoryProbe();
  const harness = renderStageEditor({
    stage: {
      id: testId('stage-history'),
      type: 'Information',
      fields: { label: 'Welcome', heading: 'Hello', ...fields },
    },
    sections: (
      <>
        {sections}
        {changed !== undefined && <TellsOfTheSwitch changed={changed} />}
      </>
    ),
    actions: history.actions,
    submitLabel: 'Save stage',
    ...(readOnly ? { readOnly } : {}),
  });
  if (!readOnly) await harness.opened();
  return { harness, history };
};

const box = (name: string) => screen.getByRole('textbox', { name });
const shown = () => screen.getByRole('switch', { name: 'Shown' });

afterEach(() => {
  vi.useRealTimers();
});

describe('the steps of a stage', () => {
  it('has none until something is changed', async () => {
    const { harness, history } = await openEditor();
    await harness.user.click(box('Heading'));
    await harness.user.tab();

    expect(history.state()).toEqual(OPENING);
    expect(history.undo()).toBe(false);
  });

  it('counts typing in one field as one step', async () => {
    const { harness, history } = await openEditor();
    await harness.user.type(box('Heading'), ' there');
    expect(history.state()).toEqual({
      canUndo: true,
      canRedo: false,
      unsaved: true,
    });

    expect(history.undo()).toBe(true);
    expect(box('Heading')).toHaveValue('Hello');
    expect(history.state()).toEqual({
      canUndo: false,
      canRedo: true,
      unsaved: false,
    });

    expect(history.redo()).toBe(true);
    expect(box('Heading')).toHaveValue('Hello there');
    expect(history.state()).toEqual({
      canUndo: true,
      canRedo: false,
      unsaved: true,
    });
  });

  it('starts another step after a pause, and in another field', async () => {
    const { harness, history } = await openEditor();
    await harness.user.type(box('Heading'), ' there');
    pause();
    await harness.user.type(box('Heading'), ' again');
    await harness.user.type(box('Note'), 'One');

    history.undo();
    expect(box('Note')).toHaveValue('');
    expect(box('Heading')).toHaveValue('Hello there again');
    history.undo();
    expect(box('Heading')).toHaveValue('Hello there');
    history.undo();
    expect(history.state().unsaved).toBe(false);
    expect(history.redoAll()).toBe(3);
    expect(box('Heading')).toHaveValue('Hello there again');
    expect(box('Note')).toHaveValue('One');
  });

  it('takes what the editor writes for itself with the step that led to it', async () => {
    const { harness, history } = await openEditor();
    await harness.user.click(shown());
    await waitFor(() =>
      expect(box('Derived')).toHaveValue('written by the editor'),
    );

    history.undo();
    expect(shown()).toHaveAttribute('aria-checked', 'false');
    expect(box('Derived')).toHaveValue('');
    expect(history.state()).toEqual({
      canUndo: false,
      canRedo: true,
      unsaved: false,
    });

    history.redo();
    expect(shown()).toHaveAttribute('aria-checked', 'true');
    expect(box('Derived')).toHaveValue('written by the editor');
    expect(history.undoAll()).toBe(1);
  });

  it('leaves Redo alone when the editor writes for itself after an Undo', async () => {
    const { harness, history } = await openEditor();
    await harness.user.type(box('Heading'), '!');
    history.undo();

    act(() => {
      history.form().storeApi.getState().setFieldValue('derived', 'settled');
    });

    expect(history.state()).toMatchObject({ canUndo: false, canRedo: true });
  });

  it('forgets what could be redone once something new is done', async () => {
    const { harness, history } = await openEditor();
    await harness.user.type(box('Heading'), '!');
    history.undo();
    await harness.user.click(shown());

    expect(history.state()).toMatchObject({ canUndo: true, canRedo: false });
    expect(history.redo()).toBe(false);
  });

  it('drops a step that comes to nothing, and offers what it had displaced', async () => {
    const { harness, history } = await openEditor();
    await harness.user.type(box('Heading'), '!');
    history.undo();
    pause();
    await harness.user.type(box('Note'), 'x');
    expect(history.state().canRedo).toBe(false);
    await harness.user.type(box('Note'), '{Backspace}');

    expect(history.state()).toMatchObject({ canUndo: false, canRedo: true });
    history.redo();
    expect(box('Heading')).toHaveValue('Hello!');
  });

  it('shows an optional section switched on, and what was in it when it was switched off', async () => {
    const { harness, history } = await openEditor();
    const toggle = () =>
      screen.getByRole('switch', { name: 'Interview script' });

    await harness.user.click(toggle());
    expect(box('Script')).toBeInTheDocument();
    history.undo();
    expect(screen.queryByRole('textbox', { name: 'Script' })).toBeNull();
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    history.redo();
    await harness.user.type(box('Script'), 'Read this');
    await harness.user.click(toggle());
    await harness.user.click(
      await screen.findByRole('button', { name: 'Remove script' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: 'Script' })).toBeNull(),
    );

    history.undo();
    expect(box('Script')).toHaveValue('Read this');
    expect(history.undoAll()).toBe(2);
    expect(history.state().unsaved).toBe(false);
    expect(history.redoAll()).toBe(3);
    expect(screen.queryByRole('textbox', { name: 'Script' })).toBeNull();
    expect(history.form().liveDraft()).not.toHaveProperty('interviewScript');
  });

  it('gives back a setting that no control shows', async () => {
    const { harness, history } = await openEditor({
      fields: { interviewScript: 'Read this', scriptNotes: 'kept' },
    });
    const before = history.form().liveDraft();
    await harness.user.click(
      screen.getByRole('switch', { name: 'Interview script' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Remove script' }),
    );
    await waitFor(() =>
      expect(history.form().liveDraft()).not.toHaveProperty('scriptNotes'),
    );

    history.undo();
    expect(history.form().liveDraft()).toEqual(before);
    expect(history.state().unsaved).toBe(false);
  });

  it('is not the researcher changing a value again', async () => {
    const changed = vi.fn();
    const { harness, history } = await openEditor({ changed });
    await harness.user.click(shown());
    expect(changed).toHaveBeenCalledTimes(1);

    history.undo();
    await settle();
    history.redo();
    await settle();
    expect(changed).toHaveBeenCalledTimes(1);

    // The next change is one again.
    await harness.user.click(shown());
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('undoes the name of the stage with the rest', async () => {
    const { harness, history } = await openEditor();
    const name = screen.getByRole('textbox', { name: /stage name/i });
    await harness.user.type(name, ' back');
    await harness.user.tab();
    history.undo();

    expect(name).toHaveValue('Welcome');
    expect(history.state().unsaved).toBe(false);
  });

  it('keeps no more than its limit', async () => {
    const { history } = await openEditor();
    for (let step = 0; step <= STAGE_HISTORY_LIMIT; step += 1) {
      fireEvent.click(shown());
    }
    expect(history.undoAll()).toBe(STAGE_HISTORY_LIMIT);
  });

  it('starts again once the stage is saved', async () => {
    const { harness, history } = await openEditor();
    await harness.user.type(box('Note'), 'Kept');
    // No stage type has these fields, so the save is refused, and refusing it
    // is not a step.
    expect(await harness.submit()).toBeNull();
    expect(history.undoAll()).toBe(1);
    expect(box('Note')).toHaveValue('');
  });

  it('has no steps while the stage cannot be written', async () => {
    const { history } = await openEditor({ readOnly: true });
    act(() => {
      fireEvent.pointerDown(document.body);
      history.form().storeApi.getState().setFieldValue('note', 'forced');
    });

    expect(history.state()).toMatchObject({ canUndo: false, canRedo: false });
    expect(history.undo()).toBe(false);
  });

  it('carries a change of the host’s into every step, and is not one', async () => {
    const { harness, history } = await openEditor();
    await harness.user.type(box('Heading'), '!');
    await harness.user.type(box('Note'), 'x');
    act(() => {
      history.form().mapDocuments((fields) => {
        const { note: _note, ...rest } = fields;
        return { ...rest, heading: 'Host' };
      });
    });

    expect(history.undoAll()).toBe(0);
    expect(box('Heading')).toHaveValue('Host');
  });
});

describe('steps through dialogs and the codebook', () => {
  const PERSON = fixtureTypeId('node', 'person');

  it('makes one step of an attribute created in a dialog and the prompt that takes it', async () => {
    const history = createStageHistoryProbe();
    const harness = renderStageEditor({
      stageId: 'name-generator-1',
      sections: <NameGeneratorPromptsSection />,
      actions: history.actions,
      submitLabel: 'Save stage',
    });
    await harness.opened();
    const before = history.form().liveDraft().prompts;

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    const dialog = await screen.findByRole('dialog');
    await harness.user.click(
      within(dialog).getByRole('button', {
        name: 'Add new attribute to assign',
      }),
    );
    await harness.user.click(
      attributeTrigger(attributeField('Create or select an attribute', dialog)),
    );
    await harness.user.type(
      await screen.findByRole('combobox', {
        name: 'Find or create an attribute',
      }),
      'nominated_early',
    );
    await harness.user.click(
      screen.getByRole('option', { name: 'Create “nominated_early”' }),
    );
    await harness.user.click(
      await within(dialog).findByRole('radio', { name: 'True' }),
    );
    await harness.user.click(
      within(dialog).getByRole('button', { name: 'Save' }),
    );
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    const names = () =>
      Object.values(
        harness.editorCodebook().node?.[PERSON]?.variables ?? {},
      ).map(({ name }) => name);
    const after = history.form().liveDraft().prompts;
    expect(names()).toContain('nominated_early');
    expect(after).not.toEqual(before);

    expect(history.undo()).toBe(true);
    expect(names()).not.toContain('nominated_early');
    expect(history.form().liveDraft().prompts).toEqual(before);
    expect(history.state()).toEqual({
      canUndo: false,
      canRedo: true,
      unsaved: false,
    });

    expect(history.redo()).toBe(true);
    expect(names()).toContain('nominated_early');
    expect(history.form().liveDraft().prompts).toEqual(after);
    const saved = await harness.submit();
    expect(saved?.stageDocument.prompts).toEqual(after);
    expect(history.state()).toEqual(OPENING);
  });

  it('steps nothing while a dialog is open', async () => {
    const history = createStageHistoryProbe();
    const harness = renderStageEditor({
      stageId: 'name-generator-1',
      sections: <NameGeneratorPromptsSection />,
      actions: history.actions,
      submitLabel: 'Save stage',
    });
    await harness.opened();
    const name = screen.getByRole('textbox', { name: /stage name/i });
    await harness.user.type(name, '!');
    const changed = history.form().liveDraft();
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('dialog');

    expect(history.undo()).toBe(false);
    expect(history.form().liveDraft()).toEqual(changed);
  });

  it('makes no step of a dialog that is cancelled', async () => {
    const history = createStageHistoryProbe();
    const harness = renderStageEditor({
      stageId: 'name-generator-1',
      sections: <NameGeneratorPromptsSection />,
      actions: history.actions,
      submitLabel: 'Save stage',
    });
    await harness.opened();
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    const dialog = await screen.findByRole('dialog');
    await harness.user.type(
      within(dialog).getByRole('textbox', { name: 'Prompt text' }),
      ' and more',
    );
    await harness.user.click(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Discard changes' }),
    );
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(history.state()).toEqual(OPENING);
  });
});

describe('steps through whole editors', () => {
  const openStage = async (stageId: string) => {
    const history = createStageHistoryProbe();
    const harness = renderStageEditor({
      stageId,
      actions: history.actions,
      submitLabel: 'Save stage',
    });
    await harness.opened();
    return { harness, history };
  };

  it.each(['categorical-bin-1', 'name-generator-roster-1'])(
    'takes back a change of subject of %s with everything that it reset, and leaves both as they were',
    async (stageId) => {
      const { harness, history } = await openStage(stageId);
      const before = history.form().liveDraft();
      await changeSubjectTo(harness.user, 'family member');
      await waitFor(() =>
        expect(history.form().liveDraft().subject).not.toEqual(before.subject),
      );
      const after = history.form().liveDraft();
      expect(after.prompts).not.toEqual(before.prompts);

      expect(history.undo()).toBe(true);
      await settle();
      expect(history.form().liveDraft()).toEqual(before);
      expect(history.state()).toEqual({
        canUndo: false,
        canRedo: true,
        unsaved: false,
      });

      expect(history.redo()).toBe(true);
      await settle();
      expect(history.form().liveDraft()).toEqual(after);
      expect(history.undoAll()).toBe(1);
    },
  );

  it('undoes and redoes the choice of an image that is not chosen yet', async () => {
    const { harness, history } = await openStage('sociogram-1');
    const circles = () =>
      screen.queryByRole('spinbutton', {
        name: 'Number of concentric circles',
      });
    await harness.user.click(screen.getByRole('option', { name: /Image/ }));
    expect(circles()).toBeNull();

    history.undo();
    expect(circles()).toBeVisible();
    expect(history.state().unsaved).toBe(false);
    history.redo();
    expect(circles()).toBeNull();
  });

  it('gives a proposed name back as a proposal, which goes on following the stage', async () => {
    const history = createStageHistoryProbe();
    const harness = renderStageEditor({
      create: { type: 'NameGenerator', position: 1 },
      actions: history.actions,
      submitLabel: 'Save stage',
    });
    await harness.opened();
    await settle();
    expect(history.state()).toMatchObject({ canUndo: false, canRedo: false });
    const name = screen.getByRole('textbox', { name: /stage name/i });
    const proposed = (name as HTMLInputElement).value;

    await harness.user.type(name, ' mine');
    await harness.user.tab();
    history.undo();
    await settle();
    expect(name).toHaveValue(proposed);
    expect(history.state()).toEqual({
      canUndo: false,
      canRedo: true,
      unsaved: false,
    });

    // Were it still taken for the researcher's own name, this would leave it.
    await harness.user.click(screen.getByRole('radio', { name: 'person' }));
    await waitFor(() => expect(name).not.toHaveValue(proposed));
    const followed = (name as HTMLInputElement).value;
    expect(history.undo()).toBe(true);
    await settle();
    expect(name).toHaveValue(proposed);
    expect(history.state()).toMatchObject({ canUndo: false, unsaved: false });
    history.redo();
    await settle();
    expect(name).toHaveValue(followed);
  });
});

describe('the text editors’ own Undo beside the stage’s', () => {
  const openPage = async () => {
    const history = createStageHistoryProbe();
    const harness = renderStageEditor({
      stage: {
        type: 'Information',
        fields: { label: 'Welcome', content: { 'en-US': 'Hello' } },
      },
      sections: <PageContentSection />,
      actions: history.actions,
      submitLabel: 'Save stage',
    });
    await harness.opened();
    const editor = await screen.findByRole('textbox', {
      name: 'Create or edit content',
    });
    return { harness, history, editor };
  };
  const written = (history: ReturnType<typeof createStageHistoryProbe>) =>
    history.form().liveDraft().content;

  it('lets the two alternate without losing anything', async () => {
    const { harness, history, editor } = await openPage();
    await harness.user.click(editor);
    await harness.user.keyboard('One ');
    await waitFor(() => expect(editor).toHaveTextContent('One'));
    const typed = written(history);

    // The editor's own Undo is one more change to the stage...
    await harness.user.keyboard(withMod('z'));
    await waitFor(() => expect(editor).not.toHaveTextContent('One'));
    expect(written(history)).toEqual({ 'en-US': 'Hello' });

    // ...so nothing that either made is out of reach of the other.
    expect(history.state()).toEqual({
      canUndo: true,
      canRedo: false,
      unsaved: false,
    });
    act(() => editor.blur());
    history.undo();
    await waitFor(() => expect(editor).toHaveTextContent('One'));
    expect(written(history)).toEqual(typed);
    expect(history.undoAll()).toBe(1);
    await waitFor(() => expect(editor).not.toHaveTextContent('One'));
    expect(written(history)).toEqual({ 'en-US': 'Hello' });
  });

  it('shows an open editor the text that a step puts back, and starts its own history there', async () => {
    const { harness, history, editor } = await openPage();
    await harness.user.click(editor);
    await harness.user.keyboard('One ');
    const typed = written(history);
    // As pressing the stage's Undo does: a stage step is never taken from
    // inside the text.
    act(() => editor.blur());
    history.undo();
    await waitFor(() => expect(editor).toHaveTextContent(/^Hello$/));
    await settle();
    // Drawing it is not an edit: Redo is still there.
    expect(history.state()).toMatchObject({ canUndo: false, canRedo: true });
    history.redo();
    await waitFor(() => expect(editor).toHaveTextContent('One'));
    await settle();
    expect(written(history)).toEqual(typed);

    // The editor has nothing of its own to undo to a document it has not got.
    await harness.user.click(editor);
    await harness.user.keyboard(withMod('z'));
    expect(written(history)).toEqual(typed);
    expect(history.undoAll()).toBe(1);
    expect(written(history)).toEqual({ 'en-US': 'Hello' });
  });
});

describe('every interface', () => {
  it.each(fixtureStageIds())(
    '%s opens with nothing to undo',
    async (stageId) => {
      const history = createStageHistoryProbe();
      const harness = renderStageEditor({ stageId, actions: history.actions });
      await harness.opened();
      await settle();

      expect(history.state()).toEqual(OPENING);
      // A press that changes nothing, after which whatever an editor is still
      // settling must not be taken for a step.
      await harness.user.click(document.body);
      expect(history.state()).toEqual(OPENING);
    },
  );
});
