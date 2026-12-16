import { configureStore } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MotionConfig, MotionGlobalConfig } from 'motion/react';
import { useState } from 'react';
import { Provider } from 'react-redux';
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { FormSubmissionResult } from '@codaco/fresco-ui/form/store/types';
import {
  asEntityAttributeReference,
  dynamicValueNameFor,
  fieldBlockMarkdown,
  optionCaseKey,
  type Stage,
  type TitlelessForm,
} from '@codaco/protocol-validation';
import {
  formOf,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import { StageMetadataProvider } from '../../../contexts/StageMetadataContext';
import { StageDynamicValues } from '../../../dynamicValues/DynamicValueScope';
import { COMPLETE_DELAY } from '../../../forms/QuestionFlow';
import useInterviewNavigation from '../../../hooks/useInterviewNavigation';
import protocol from '../../../store/modules/protocol';
import session from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import SlidesForm from '../SlidesForm';

/** One animation frame on the fake clock, with time to spare. */
const FRAME = 50;

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

class ImmediateIntersectionObserver {
  private callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
  }

  observe(target: Element) {
    this.callback(
      [{ isIntersecting: true, target } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }

  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
  readonly root = null;
  readonly rootMargin = '';
  readonly thresholds = [];
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubResizeObserver);
  vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver);
});

const PERSON_TYPE = testTypeId('person');
const NAME_VAR = testVariableId('name');
const CLOSENESS_VAR = testVariableId('closeness');
const NOTE_VAR = testVariableId('note');
const NOT_CLOSE = testId('option not close');
const VERY_CLOSE = testId('option very close');

const form: TitlelessForm = formOf([
  {
    id: testId('field-1'),
    variable: asEntityAttributeReference(NAME_VAR),
    prompt: { en: 'Person name' },
  },
]);

const person: NcNode = {
  [entityPrimaryKeyProperty]: 'person-1',
  type: PERSON_TYPE,
  [entityAttributesProperty]: { [NAME_VAR]: 'Ada' },
};

const secondPerson: NcNode = {
  [entityPrimaryKeyProperty]: 'person-2',
  type: PERSON_TYPE,
  [entityAttributesProperty]: { [NAME_VAR]: 'Grace' },
};

const namelessPerson: NcNode = {
  [entityPrimaryKeyProperty]: 'person-3',
  type: PERSON_TYPE,
  [entityAttributesProperty]: { [NAME_VAR]: '' },
};

const personType = withDefaultNodeLabel({
  name: 'Person',
  color: 'node-color-seq-1',
  shape: { default: 'circle' },
  variables: {
    [NAME_VAR]: {
      name: 'Name',
      type: 'text',
      component: 'Text',
    },
  },
});

const codebook = {
  node: { [PERSON_TYPE]: personType },
  edge: {},
  ego: { variables: {} },
};

const requiredNameCodebook = {
  ...codebook,
  node: {
    [PERSON_TYPE]: {
      ...personType,
      variables: {
        [NAME_VAR]: {
          name: 'Name',
          type: 'text',
          component: 'Text',
          validation: { required: true },
        },
      },
    },
  },
};

describe('SlidesForm navigation ownership', () => {
  it('keeps rendered form content on an unavailable stage with an initial override', async () => {
    const store = configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: {
          id: 'session',
          network: {
            ego: { [entityAttributesProperty]: {} },
            nodes: [person],
            edges: [],
          },
        } as never,
        protocol: {
          id: 'protocol',
          hash: 'hash',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: {
            node: {
              [PERSON_TYPE]: withDefaultNodeLabel({
                name: 'Person',
                color: 'node-color-seq-1',
                shape: { default: 'circle' },
                variables: {
                  [NAME_VAR]: {
                    name: 'Name',
                    type: 'text',
                    component: 'Text',
                  },
                },
              }),
            },
            edge: {},
            ego: { variables: {} },
          },
          stages: [
            {
              id: 'hidden-alter-form',
              type: 'AlterForm',
              label: { en: 'Hidden form' },
              subject: { entity: 'node', types: [PERSON_TYPE] },
              form,
              skipLogic: {
                action: 'SKIP',
                filter: { join: 'AND', rules: [] },
              },
            },
            {
              id: 'next-screen',
              type: 'Information',
              label: { en: 'Next screen' },
              content: { en: '# Next screen' },
            },
          ],
        } as never,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false }),
    });
    const onStepChange = vi.fn();

    function OverrideHarness() {
      const navigation = useInterviewNavigation(0);

      return (
        <StageMetadataProvider value={navigation.registerBeforeNext}>
          {navigation.canRenderStage && (
            <div data-testid="overridden-slides-form">
              <SlidesForm
                form={form}
                items={[person]}
                subject={{ entity: 'node', type: PERSON_TYPE }}
                updateItem={vi.fn().mockResolvedValue({ success: true })}
                moveForward={navigation.moveForward}
                renderHeader={() => <span>Person header</span>}
                form_kind="alter"
              />
            </div>
          )}
        </StageMetadataProvider>
      );
    }

    render(
      <TestProtocolLocalization>
        <Provider store={store}>
          <CurrentStepProvider currentStep={0} onStepChange={onStepChange}>
            <DialogProvider>
              <OverrideHarness />
            </DialogProvider>
          </CurrentStepProvider>
        </Provider>
      </TestProtocolLocalization>,
    );

    expect(screen.getByTestId('overridden-slides-form')).toBeVisible();
    expect(
      await screen.findByRole('textbox', { name: 'Person name' }),
    ).toBeInTheDocument();

    await act(() => Promise.resolve());
    expect(onStepChange).not.toHaveBeenCalled();
  });

  it('leaves the stage on a direct jump rather than advancing to the next item', async () => {
    const store = configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: {
          id: 'session',
          network: {
            ego: { [entityAttributesProperty]: {} },
            nodes: [person, secondPerson],
            edges: [],
          },
        } as never,
        protocol: {
          id: 'protocol',
          hash: 'hash',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook,
          stages: [
            {
              id: 'alter-form',
              type: 'AlterForm',
              label: { en: 'Alter form' },
              subject: { entity: 'node', types: [PERSON_TYPE] },
              form,
            },
            {
              id: 'next-screen',
              type: 'Information',
              label: { en: 'Next screen' },
              content: { en: '# Next screen' },
            },
          ],
        } as never,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false }),
    });
    const onStepChange = vi.fn();
    let goToStage: ((targetIndex: number) => Promise<void>) | undefined;

    function JumpHarness() {
      const navigation = useInterviewNavigation(0);
      goToStage = navigation.goToStage;

      return (
        <StageMetadataProvider value={navigation.registerBeforeNext}>
          <SlidesForm
            form={form}
            items={[person, secondPerson]}
            subject={{ entity: 'node', type: PERSON_TYPE }}
            updateItem={vi.fn().mockResolvedValue({ success: true })}
            moveForward={navigation.moveForward}
            renderHeader={() => <span>Person header</span>}
            form_kind="alter"
          />
        </StageMetadataProvider>
      );
    }

    render(
      <TestProtocolLocalization>
        <Provider store={store}>
          <CurrentStepProvider currentStep={0} onStepChange={onStepChange}>
            <DialogProvider>
              <JumpHarness />
            </DialogProvider>
          </CurrentStepProvider>
        </Provider>
      </TestProtocolLocalization>,
    );

    expect(
      await screen.findByRole('textbox', { name: 'Person name' }),
    ).toHaveValue('Ada');

    await act(async () => {
      await goToStage?.(1);
    });

    expect(onStepChange).toHaveBeenCalledWith(1, expect.anything());
    expect(screen.getByRole('textbox', { name: 'Person name' })).toHaveValue(
      'Ada',
    );
  });

  it('leaves the stage on a direct jump from an untouched invalid form', async () => {
    const store = configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: {
          id: 'session',
          network: {
            ego: { [entityAttributesProperty]: {} },
            nodes: [namelessPerson],
            edges: [],
          },
        } as never,
        protocol: {
          id: 'protocol',
          hash: 'hash',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: requiredNameCodebook,
          stages: [
            {
              id: 'alter-form',
              type: 'AlterForm',
              label: { en: 'Alter form' },
              subject: { entity: 'node', types: [PERSON_TYPE] },
              form,
            },
            {
              id: 'next-screen',
              type: 'Information',
              label: { en: 'Next screen' },
              content: { en: '# Next screen' },
            },
          ],
        } as never,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false }),
    });
    const onStepChange = vi.fn();
    let goToStage: ((targetIndex: number) => Promise<void>) | undefined;

    function JumpHarness() {
      const navigation = useInterviewNavigation(0);
      goToStage = navigation.goToStage;

      return (
        <StageMetadataProvider value={navigation.registerBeforeNext}>
          <SlidesForm
            form={form}
            items={[namelessPerson]}
            subject={{ entity: 'node', type: PERSON_TYPE }}
            updateItem={vi.fn().mockResolvedValue({ success: true })}
            moveForward={navigation.moveForward}
            renderHeader={() => <span>Person header</span>}
            form_kind="alter"
          />
        </StageMetadataProvider>
      );
    }

    render(
      <TestProtocolLocalization>
        <Provider store={store}>
          <CurrentStepProvider currentStep={0} onStepChange={onStepChange}>
            <DialogProvider>
              <JumpHarness />
            </DialogProvider>
          </CurrentStepProvider>
        </Provider>
      </TestProtocolLocalization>,
    );

    expect(
      await screen.findByRole('textbox', { name: 'Person name' }),
    ).toHaveValue('');

    await act(async () => {
      await goToStage?.(1);
    });

    expect(onStepChange).toHaveBeenCalledWith(1, expect.anything());
  });

  // The participant typed something, thought better of it, and put the field
  // back exactly as they found it. There is nothing to discard, so there is
  // nothing to ask about — and being asked implies work is about to be lost
  // that is not. The form store's own `isDirty` cannot tell: it latches true on
  // the first keystroke and never returns.
  it('does not ask about discarding changes the participant already undid', async () => {
    const store = configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: {
          id: 'session',
          network: {
            ego: { [entityAttributesProperty]: {} },
            nodes: [namelessPerson],
            edges: [],
          },
        } as never,
        protocol: {
          id: 'protocol',
          hash: 'hash',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: requiredNameCodebook,
          stages: [
            {
              id: 'alter-form',
              type: 'AlterForm',
              label: { en: 'Alter form' },
              subject: { entity: 'node', types: [PERSON_TYPE] },
              form,
            },
            {
              id: 'next-screen',
              type: 'Information',
              label: { en: 'Next screen' },
              content: { en: '# Next screen' },
            },
          ],
        } as never,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false }),
    });
    const onStepChange = vi.fn();
    let goToStage: ((targetIndex: number) => Promise<void>) | undefined;

    function JumpHarness() {
      const navigation = useInterviewNavigation(0);
      goToStage = navigation.goToStage;

      return (
        <StageMetadataProvider value={navigation.registerBeforeNext}>
          <SlidesForm
            form={form}
            items={[namelessPerson]}
            subject={{ entity: 'node', type: PERSON_TYPE }}
            updateItem={vi.fn().mockResolvedValue({ success: true })}
            moveForward={navigation.moveForward}
            renderHeader={() => <span>Person header</span>}
            form_kind="alter"
          />
        </StageMetadataProvider>
      );
    }

    render(
      <TestProtocolLocalization>
        <Provider store={store}>
          <CurrentStepProvider currentStep={0} onStepChange={onStepChange}>
            <DialogProvider>
              <JumpHarness />
            </DialogProvider>
          </CurrentStepProvider>
        </Provider>
      </TestProtocolLocalization>,
    );

    // This person starts without a name, and the name is required — so the
    // form is invalid before and after, and only the dirty test decides
    // whether the participant is stopped.
    const field = await screen.findByRole('textbox', {
      name: 'Person name',
    });
    fireEvent.change(field, { target: { value: 'Ada' } });
    await screen.findByDisplayValue('Ada');
    fireEvent.change(field, { target: { value: '' } });
    await screen.findByDisplayValue('');

    await act(async () => {
      await goToStage?.(1);
    });

    expect(screen.queryByRole('button', { name: 'Yes' })).toBeNull();
    expect(onStepChange).toHaveBeenCalledWith(1, expect.anything());
  });

  it('asks before discarding unsaved changes that cannot be saved on a jump', async () => {
    const store = configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: {
          id: 'session',
          network: {
            ego: { [entityAttributesProperty]: {} },
            nodes: [person],
            edges: [],
          },
        } as never,
        protocol: {
          id: 'protocol',
          hash: 'hash',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: requiredNameCodebook,
          stages: [
            {
              id: 'alter-form',
              type: 'AlterForm',
              label: { en: 'Alter form' },
              subject: { entity: 'node', types: [PERSON_TYPE] },
              form,
            },
            {
              id: 'next-screen',
              type: 'Information',
              label: { en: 'Next screen' },
              content: { en: '# Next screen' },
            },
          ],
        } as never,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false }),
    });
    const onStepChange = vi.fn();
    let goToStage: ((targetIndex: number) => Promise<void>) | undefined;

    function JumpHarness() {
      const navigation = useInterviewNavigation(0);
      goToStage = navigation.goToStage;

      return (
        <StageMetadataProvider value={navigation.registerBeforeNext}>
          <SlidesForm
            form={form}
            items={[person]}
            subject={{ entity: 'node', type: PERSON_TYPE }}
            updateItem={vi.fn().mockResolvedValue({ success: true })}
            moveForward={navigation.moveForward}
            renderHeader={() => <span>Person header</span>}
            form_kind="alter"
          />
        </StageMetadataProvider>
      );
    }

    render(
      <TestProtocolLocalization>
        <Provider store={store}>
          <CurrentStepProvider currentStep={0} onStepChange={onStepChange}>
            <DialogProvider>
              <JumpHarness />
            </DialogProvider>
          </CurrentStepProvider>
        </Provider>
      </TestProtocolLocalization>,
    );

    const field = await screen.findByRole('textbox', {
      name: 'Person name',
    });
    fireEvent.change(field, { target: { value: '' } });
    await screen.findByDisplayValue('');

    let jump: Promise<void> | undefined;
    await act(async () => {
      jump = goToStage?.(1);
      await Promise.resolve();
    });

    const keepChanges = await screen.findByRole('button', {
      name: 'Cancel',
    });
    await act(async () => {
      fireEvent.click(keepChanges);
      await jump;
    });

    expect(onStepChange).not.toHaveBeenCalled();
  });

  it('leaves the stage on a jump once discarding unsaved changes is confirmed', async () => {
    const store = configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: {
          id: 'session',
          network: {
            ego: { [entityAttributesProperty]: {} },
            nodes: [person],
            edges: [],
          },
        } as never,
        protocol: {
          id: 'protocol',
          hash: 'hash',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: requiredNameCodebook,
          stages: [
            {
              id: 'alter-form',
              type: 'AlterForm',
              label: { en: 'Alter form' },
              subject: { entity: 'node', types: [PERSON_TYPE] },
              form,
            },
            {
              id: 'next-screen',
              type: 'Information',
              label: { en: 'Next screen' },
              content: { en: '# Next screen' },
            },
          ],
        } as never,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false }),
    });
    const onStepChange = vi.fn();
    let goToStage: ((targetIndex: number) => Promise<void>) | undefined;

    function JumpHarness() {
      const navigation = useInterviewNavigation(0);
      goToStage = navigation.goToStage;

      return (
        <StageMetadataProvider value={navigation.registerBeforeNext}>
          <SlidesForm
            form={form}
            items={[person]}
            subject={{ entity: 'node', type: PERSON_TYPE }}
            updateItem={vi.fn().mockResolvedValue({ success: true })}
            moveForward={navigation.moveForward}
            renderHeader={() => <span>Person header</span>}
            form_kind="alter"
          />
        </StageMetadataProvider>
      );
    }

    render(
      <TestProtocolLocalization>
        <Provider store={store}>
          <CurrentStepProvider currentStep={0} onStepChange={onStepChange}>
            <DialogProvider>
              <JumpHarness />
            </DialogProvider>
          </CurrentStepProvider>
        </Provider>
      </TestProtocolLocalization>,
    );

    const field = await screen.findByRole('textbox', {
      name: 'Person name',
    });
    fireEvent.change(field, { target: { value: '' } });
    await screen.findByDisplayValue('');

    let jump: Promise<void> | undefined;
    await act(async () => {
      jump = goToStage?.(1);
      await Promise.resolve();
    });

    const discardChanges = await screen.findByRole('button', {
      name: 'Yes',
    });
    await act(async () => {
      fireEvent.click(discardChanges);
      await jump;
    });

    expect(onStepChange).toHaveBeenCalledWith(1, expect.anything());
  });
});

describe('SlidesForm going back from the first slide', () => {
  function renderFirstSlide() {
    const store = configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: {
          id: 'session',
          network: {
            ego: { [entityAttributesProperty]: {} },
            nodes: [person, secondPerson],
            edges: [],
          },
        } as never,
        protocol: {
          id: 'protocol',
          hash: 'hash',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: requiredNameCodebook,
          stages: [
            {
              id: 'previous-screen',
              type: 'Information',
              label: { en: 'Previous screen' },
              content: { en: '# Previous screen' },
            },
            {
              id: 'alter-form',
              type: 'AlterForm',
              label: { en: 'Alter form' },
              subject: { entity: 'node', types: [PERSON_TYPE] },
              form,
            },
          ],
        } as never,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false }),
    });
    const onStepChange = vi.fn();
    const updateItem = vi.fn().mockResolvedValue({ success: true });
    let moveBackward: (() => Promise<void>) | undefined;

    function BackHarness() {
      const navigation = useInterviewNavigation(1);
      moveBackward = navigation.moveBackward;

      return (
        <StageMetadataProvider value={navigation.registerBeforeNext}>
          <SlidesForm
            form={form}
            items={[person, secondPerson]}
            subject={{ entity: 'node', type: PERSON_TYPE }}
            updateItem={updateItem}
            moveForward={navigation.moveForward}
            renderHeader={() => <span>Person header</span>}
            form_kind="alter"
          />
        </StageMetadataProvider>
      );
    }

    render(
      <TestProtocolLocalization>
        <Provider store={store}>
          <CurrentStepProvider currentStep={1} onStepChange={onStepChange}>
            <DialogProvider>
              <BackHarness />
            </DialogProvider>
          </CurrentStepProvider>
        </Provider>
      </TestProtocolLocalization>,
    );

    return { onStepChange, updateItem, back: () => moveBackward?.() };
  }

  it('saves the answers before leaving the stage', async () => {
    const { onStepChange, updateItem, back } = renderFirstSlide();

    const field = await screen.findByRole('textbox', {
      name: 'Person name',
    });
    fireEvent.change(field, { target: { value: 'Ada Lovelace' } });
    await screen.findByDisplayValue('Ada Lovelace');

    await act(async () => {
      await back();
    });

    expect(updateItem).toHaveBeenCalledWith('person-1', expect.anything());
    expect(onStepChange).toHaveBeenCalledWith(0, expect.anything());
  });

  it('asks before discarding answers that cannot be saved, and stays when they are kept', async () => {
    const { onStepChange, updateItem, back } = renderFirstSlide();

    const field = await screen.findByRole('textbox', {
      name: 'Person name',
    });
    fireEvent.change(field, { target: { value: '' } });
    await screen.findByDisplayValue('');

    let leaving: Promise<void> | undefined;
    await act(async () => {
      leaving = back();
      await Promise.resolve();
    });

    const keepChanges = await screen.findByRole('button', {
      name: 'Cancel',
    });
    await act(async () => {
      fireEvent.click(keepChanges);
      await leaving;
    });

    expect(onStepChange).not.toHaveBeenCalled();
    expect(updateItem).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Person name' })).toHaveValue(
      '',
    );
  });
});

describe('SlidesForm moving on from a complete form', () => {
  const closenessForm: TitlelessForm = formOf([
    {
      id: testId('field-1'),
      variable: asEntityAttributeReference(CLOSENESS_VAR),
      prompt: { en: 'How close?' },
    },
  ]);

  /**
   * Puts the timers and frames on a clock that the test moves, and that
   * otherwise keeps time, until the test finishes: so the test can let the
   * pause after a choice pass without waiting for it.
   */
  const fakeTheClock = () => {
    vi.useFakeTimers({
      shouldAdvanceTime: true,
      toFake: [
        'setTimeout',
        'clearTimeout',
        'requestAnimationFrame',
        'cancelAnimationFrame',
      ],
    });
    onTestFinished(() => {
      vi.useRealTimers();
    });
  };

  /**
   * Moves the clock past the frame in which the form decides what follows a
   * choice, and past the pause before it moves on by itself: whatever the
   * form does by itself, it has done once this resolves.
   */
  const pastThePause = () =>
    act(() => vi.advanceTimersByTimeAsync(FRAME + COMPLETE_DELAY));

  // A person's answers can be given, and Next moves on, once they arrive.
  const waitForAnswersToArrive = () =>
    waitFor(() =>
      expect(
        screen.getByRole('radio', { name: 'Very close' }).closest('[inert]'),
      ).toBeNull(),
    );

  function renderClosenessSlides(
    nodes: NcNode[],
    saveTakes = 0,
    headerPlacement: 'top' | 'start' = 'top',
    slideForm: TitlelessForm = closenessForm,
    nameValidation?: Record<string, string>,
  ) {
    const alterStage = {
      id: 'alter-form',
      type: 'AlterForm',
      label: { en: 'Alter form' },
      subject: { entity: 'node', types: [PERSON_TYPE] },
      form: slideForm,
    } as unknown as Stage;
    const store = configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: {
          id: 'session',
          network: {
            ego: { [entityAttributesProperty]: {} },
            nodes,
            edges: [],
          },
        } as never,
        protocol: {
          id: 'protocol',
          hash: 'hash',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: {
            ...codebook,
            node: {
              [PERSON_TYPE]: {
                ...personType,
                variables: {
                  [CLOSENESS_VAR]: {
                    name: 'Closeness',
                    type: 'ordinal',
                    component: 'RadioGroup',
                    options: [
                      { id: NOT_CLOSE, label: { en: 'Not close' }, value: 1 },
                      { id: VERY_CLOSE, label: { en: 'Very close' }, value: 2 },
                    ],
                  },
                  [NOTE_VAR]: { name: 'Note', type: 'text', component: 'Text' },
                  [NAME_VAR]: {
                    name: 'Name',
                    type: 'text',
                    component: 'Text',
                    ...(nameValidation && { validation: nameValidation }),
                  },
                },
              },
            },
          },
          stages: [
            alterStage,
            {
              id: 'next-screen',
              type: 'Information',
              label: { en: 'Next screen' },
              content: { en: '# Next screen' },
            },
          ],
        } as never,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false }),
    });
    const updateItem = vi.fn(
      () =>
        new Promise<FormSubmissionResult>((resolve) =>
          setTimeout(() => resolve({ success: true }), saveTakes),
        ),
    );
    const onStepChange = vi.fn();
    let next: (() => Promise<void>) | undefined;
    let reduceMotion: ((reduce: boolean) => void) | undefined;

    function Harness() {
      const navigation = useInterviewNavigation(0);
      next = navigation.moveForward;
      const [reduced, setReduced] = useState(false);
      reduceMotion = setReduced;
      return (
        <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
          <StageMetadataProvider value={navigation.registerBeforeNext}>
            <SlidesForm
              form={slideForm}
              items={nodes}
              subject={{ entity: 'node', type: PERSON_TYPE }}
              updateItem={updateItem}
              moveForward={navigation.moveForward}
              renderHeader={(item) => (
                <span data-testid="slide-header">
                  {item[entityPrimaryKeyProperty]}
                </span>
              )}
              headerPlacement={headerPlacement}
              form_kind="alter"
            />
          </StageMetadataProvider>
        </MotionConfig>
      );
    }

    render(
      <TestProtocolLocalization>
        <Provider store={store}>
          <CurrentStepProvider currentStep={0} onStepChange={onStepChange}>
            <DialogProvider>
              <StageDynamicValues stage={alterStage}>
                <Harness />
              </StageDynamicValues>
            </DialogProvider>
          </CurrentStepProvider>
        </Provider>
      </TestProtocolLocalization>,
    );

    return {
      updateItem,
      onStepChange,
      next: () => next?.(),
      reduceMotion: (reduce: boolean) => reduceMotion?.(reduce),
    };
  }

  const unanswered = (id: string): NcNode => ({
    [entityPrimaryKeyProperty]: id,
    type: PERSON_TYPE,
    [entityAttributesProperty]: {},
  });

  it('saves the answers and shows the next person once the form is answered', async () => {
    const { updateItem } = renderClosenessSlides([
      unanswered('person-1'),
      unanswered('person-2'),
    ]);

    fireEvent.click(await screen.findByRole('radio', { name: 'Very close' }));

    await waitFor(() =>
      expect(screen.getByTestId('slide-header')).toHaveTextContent('person-2'),
    );
    expect(updateItem).toHaveBeenCalledWith('person-1', expect.anything());
  });

  it('hands the focus to the next person once it has moved on', async () => {
    renderClosenessSlides([unanswered('person-1'), unanswered('person-2')]);

    fireEvent.click(await screen.findByRole('radio', { name: 'Very close' }));

    await waitFor(() =>
      expect(screen.getByTestId('slide-header')).toHaveTextContent('person-2'),
    );
    await waitFor(() =>
      expect(screen.getByRole('radio', { name: 'Not close' })).toHaveFocus(),
    );
  });

  it('moves on once when Next is pressed during the pause', async () => {
    fakeTheClock();
    // Saving outlasts the pause, so the form completes while Next is still
    // saving it.
    const { updateItem, onStepChange, next } = renderClosenessSlides(
      [unanswered('person-1'), unanswered('person-2'), unanswered('person-3')],
      600,
    );

    fireEvent.click(await screen.findByRole('radio', { name: 'Very close' }));
    await act(async () => {
      const moving = next();
      // The pause ends while Next is saving, and then the save finishes:
      // by then a second move on would have been made.
      await vi.advanceTimersByTimeAsync(600 + COMPLETE_DELAY + FRAME);
      await moving;
    });

    expect(screen.getByTestId('slide-header')).toHaveTextContent('person-2');
    expect(updateItem).toHaveBeenCalledTimes(1);
    expect(onStepChange).not.toHaveBeenCalled();
  });

  it('stays on the person when a choice shows another question, until that is answered', async () => {
    fakeTheClock();
    // A note is asked only about someone very close.
    const closeness = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: CLOSENESS_VAR,
    });
    const noteForm: TitlelessForm = {
      content: {
        en: [
          fieldBlockMarkdown(testId('field-1')),
          `{${closeness}, select, missing {} ${optionCaseKey(VERY_CLOSE)} {${fieldBlockMarkdown(testId('field-2'))}} other {}}`,
        ].join('\n\n'),
      },
      fields: [
        ...closenessForm.fields,
        {
          id: testId('field-2'),
          variable: asEntityAttributeReference(NOTE_VAR),
          prompt: { en: 'Why are you close?' },
        },
      ],
    };
    const { updateItem } = renderClosenessSlides(
      [unanswered('person-1'), unanswered('person-2')],
      0,
      'top',
      noteForm,
    );
    expect(
      screen.queryByRole('textbox', { name: 'Why are you close?' }),
    ).toBeNull();

    fireEvent.click(await screen.findByRole('radio', { name: 'Very close' }));
    expect(
      await screen.findByRole('textbox', { name: 'Why are you close?' }),
    ).toBeVisible();
    await pastThePause();

    expect(screen.getByTestId('slide-header')).toHaveTextContent('person-1');
    expect(updateItem).not.toHaveBeenCalled();
  });

  it('moves on when a choice leaves no question waiting, the logic having shown none', async () => {
    const closeness = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: CLOSENESS_VAR,
    });
    const noteForm: TitlelessForm = {
      content: {
        en: [
          fieldBlockMarkdown(testId('field-1')),
          `{${closeness}, select, missing {} ${optionCaseKey(VERY_CLOSE)} {${fieldBlockMarkdown(testId('field-2'))}} other {}}`,
        ].join('\n\n'),
      },
      fields: [
        ...closenessForm.fields,
        {
          id: testId('field-2'),
          variable: asEntityAttributeReference(NOTE_VAR),
          prompt: { en: 'Why are you close?' },
        },
      ],
    };
    const { updateItem } = renderClosenessSlides(
      [unanswered('person-1'), unanswered('person-2')],
      0,
      'top',
      noteForm,
    );

    fireEvent.click(await screen.findByRole('radio', { name: 'Not close' }));

    await waitFor(() =>
      expect(screen.getByTestId('slide-header')).toHaveTextContent('person-2'),
    );
    expect(updateItem).toHaveBeenCalledWith('person-1', {
      set: { [CLOSENESS_VAR]: 1 },
      unset: [NOTE_VAR],
    });
  });

  // A rule on a question that is shown can name a question that logic
  // hides, which has no answer while it is hidden: its stored answer, which
  // saving clears, is never compared with in its place.
  it('saves a person whose answer a rule compares with a hidden question as unanswered', async () => {
    const closeness = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: CLOSENESS_VAR,
    });
    const comparingForm: TitlelessForm = {
      content: {
        en: [
          fieldBlockMarkdown(testId('field-1')),
          `{${closeness}, select, missing {} ${optionCaseKey(VERY_CLOSE)} {${fieldBlockMarkdown(testId('field-2'))}} other {}}`,
          fieldBlockMarkdown(testId('field-3')),
        ].join('\n\n'),
      },
      fields: [
        ...closenessForm.fields,
        {
          id: testId('field-2'),
          variable: asEntityAttributeReference(NOTE_VAR),
          prompt: { en: 'Why are you close?' },
        },
        {
          id: testId('field-3'),
          variable: asEntityAttributeReference(NAME_VAR),
          prompt: { en: 'Their name' },
        },
      ],
    };
    const { updateItem, next } = renderClosenessSlides(
      [
        {
          [entityPrimaryKeyProperty]: 'person-1',
          type: PERSON_TYPE,
          [entityAttributesProperty]: {
            [CLOSENESS_VAR]: 1,
            [NOTE_VAR]: 'Ada',
            [NAME_VAR]: 'Ada',
          },
        },
        unanswered('person-2'),
      ],
      0,
      'top',
      comparingForm,
      { differentFrom: NOTE_VAR },
    );
    expect(await screen.findByDisplayValue('Ada')).toBeVisible();
    expect(
      screen.queryByRole('textbox', { name: /Why are you close/ }),
    ).toBeNull();
    await waitForAnswersToArrive();

    await act(() => next());

    await waitFor(() =>
      expect(updateItem).toHaveBeenCalledWith('person-1', {
        set: { [CLOSENESS_VAR]: 1, [NAME_VAR]: 'Ada' },
        unset: [NOTE_VAR],
      }),
    );
  });

  // Logic can hide every question of a person's form. That person is shown
  // without the card, and their answers are still saved, which clears the
  // hidden ones.
  it('draws no card for a person whose form logic hides every question, and still saves them', async () => {
    const closeness = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: CLOSENESS_VAR,
    });
    const everyFieldHidden: TitlelessForm = {
      content: {
        en: `{${closeness}, select, missing {} ${optionCaseKey(VERY_CLOSE)} {${fieldBlockMarkdown(testId('field-2'))}} other {}}`,
      },
      fields: [
        {
          id: testId('field-2'),
          variable: asEntityAttributeReference(NOTE_VAR),
          prompt: { en: 'Why are you close?' },
        },
      ],
    };
    const { updateItem, next } = renderClosenessSlides(
      [
        {
          [entityPrimaryKeyProperty]: 'person-1',
          type: PERSON_TYPE,
          [entityAttributesProperty]: {
            [CLOSENESS_VAR]: 1,
            [NOTE_VAR]: 'Old note',
          },
        },
        {
          [entityPrimaryKeyProperty]: 'person-2',
          type: PERSON_TYPE,
          [entityAttributesProperty]: { [CLOSENESS_VAR]: 2 },
        },
      ],
      0,
      'top',
      everyFieldHidden,
    );
    const slideForm = await waitFor(() => {
      const found = document.querySelector('form');
      expect(found).not.toBeNull();
      return found as HTMLFormElement;
    });
    expect(screen.getByTestId('slide-header')).toHaveTextContent('person-1');
    // The person enters from opacity 0, and a skipped animation still takes
    // a frame to reach its end.
    await waitFor(() =>
      expect(screen.getByTestId('slide-header')).toBeVisible(),
    );
    expect(slideForm).not.toBeVisible();
    await waitFor(() => expect(slideForm.closest('[inert]')).toBeNull());

    await act(() => next());

    await waitFor(() =>
      expect(updateItem).toHaveBeenCalledWith(
        'person-1',
        expect.objectContaining({ unset: [NOTE_VAR] }),
      ),
    );
    // The next person's form asks a question, so their card is drawn.
    expect(
      await screen.findByRole('textbox', { name: /Why are you close/ }),
    ).toBeVisible();
  });

  it('stays on the person when an answer already given is changed', async () => {
    fakeTheClock();
    const { updateItem } = renderClosenessSlides([
      {
        ...unanswered('person-1'),
        [entityAttributesProperty]: { [CLOSENESS_VAR]: 1 },
      },
      unanswered('person-2'),
    ]);

    fireEvent.click(await screen.findByRole('radio', { name: 'Very close' }));
    await pastThePause();

    expect(screen.getByTestId('slide-header')).toHaveTextContent('person-1');
    expect(updateItem).not.toHaveBeenCalled();
  });

  it('waits for the first person to arrive before Next moves on', async () => {
    // Joined to the form, the first person's answers appear 400 ms in. Tests
    // skip animation, which makes the arrival instant.
    const skipped = MotionGlobalConfig.skipAnimations;
    MotionGlobalConfig.skipAnimations = false;
    onTestFinished(() => {
      MotionGlobalConfig.skipAnimations = skipped;
    });
    const { updateItem, onStepChange, next } = renderClosenessSlides(
      [
        {
          ...unanswered('person-1'),
          [entityAttributesProperty]: { [CLOSENESS_VAR]: 1 },
        },
        unanswered('person-2'),
      ],
      0,
      'start',
    );

    await act(async () => {
      await next();
    });
    expect(screen.getAllByTestId('slide-header').at(-1)).toHaveTextContent(
      'person-1',
    );
    expect(updateItem).not.toHaveBeenCalled();

    await waitForAnswersToArrive();
    await act(async () => {
      await next();
    });
    await waitFor(() =>
      expect(screen.getAllByTestId('slide-header').at(-1)).toHaveTextContent(
        'person-2',
      ),
    );
    expect(onStepChange).not.toHaveBeenCalled();
  });

  it('settles a move between people when reduced motion is switched during it', async () => {
    const skipped = MotionGlobalConfig.skipAnimations;
    MotionGlobalConfig.skipAnimations = false;
    onTestFinished(() => {
      MotionGlobalConfig.skipAnimations = skipped;
    });
    const { onStepChange, next, reduceMotion } = renderClosenessSlides(
      [
        {
          ...unanswered('person-1'),
          [entityAttributesProperty]: { [CLOSENESS_VAR]: 1 },
        },
        {
          ...unanswered('person-2'),
          [entityAttributesProperty]: { [CLOSENESS_VAR]: 1 },
        },
      ],
      0,
      'start',
    );

    await waitForAnswersToArrive();
    await act(async () => {
      await next();
    });
    // Partway to the second person.
    act(() => reduceMotion(true));

    await waitFor(
      () => {
        expect(screen.getAllByTestId('slide-header').at(-1)).toHaveTextContent(
          'person-2',
        );
        expect(
          screen.getByRole('radio', { name: 'Very close' }).closest('[inert]'),
        ).toBeNull();
      },
      { timeout: 2000 },
    );
    await act(async () => {
      await next();
    });
    expect(onStepChange).toHaveBeenCalled();
  });
});
