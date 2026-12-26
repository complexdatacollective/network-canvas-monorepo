import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import Form from '@codaco/fresco-ui/form/Form';

vi.mock('../../../../hooks/useCelebrate', () => ({
  useCelebrate: () => vi.fn(),
}));

vi.mock('../../../../hooks/useCustomShapeSvgs', () => ({
  useCustomShapeSvgs: () => ({}),
}));

// The stable `name` is protocol bookkeeping; only the localized `label` is
// shown to the participant, so the two deliberately differ.
const { nodeTypeDefinition } = vi.hoisted(() => ({
  nodeTypeDefinition: {
    name: 'person_internal',
    shape: 'circle',
  },
}));

// QuickAddField reads node presentation state through useStageSelector.
// Dispatch on the selector sentinel exported by the (mocked) selector modules.
vi.mock('../../../../selectors/session', () => ({
  getNodeColorSelector: 'getNodeColorSelector',
  getNodeTypeDefinition: 'getNodeTypeDefinition',
  getPromptAdditionalAttributes: 'getPromptAdditionalAttributes',
  resolveNodeShape: () => 'circle',
}));

vi.mock('../../../../selectors/name-generator', () => ({
  getNodeIconName: 'getNodeIconName',
}));

vi.mock('../../../../hooks/useStageSelector', () => ({
  useStageSelector: (selector: unknown) => {
    switch (selector) {
      case 'getNodeColorSelector':
        return 'node-color-seq-1';
      case 'getNodeTypeDefinition':
        return nodeTypeDefinition;
      case 'getPromptAdditionalAttributes':
        return {};
      case 'getNodeIconName':
        return 'add-a-person';
      default:
        return undefined;
    }
  },
}));

import { TestProtocolLocalization } from '../../../__tests__/TestProtocolLocalization';
import QuickAddField from '../QuickAddField';

const HINT = 'Press Enter when you are finished.';

const renderField = (ui: ReactElement) =>
  render(ui, { wrapper: TestProtocolLocalization });

function createDeferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const openField = async () => {
  await userEvent.click(screen.getByTestId('quick-add-toggle'));
  return screen.findByTestId('quick-add-input');
};

describe('QuickAddField', () => {
  afterEach(() => {
    cleanup();
  });

  it('stays open when blur is caused by the submit-disabled input', async () => {
    // Simulate a slow submission (e.g. attribute encryption): the form store
    // renders isSubmitting=true, which disables the input mid-submit. WebKit
    // then blurs the focused-but-now-disabled input and dispatches that blur
    // through React. That blur must not close the field.
    const deferred = createDeferred();
    const onSubmit = vi.fn(async () => {
      await deferred.promise;
      return { success: true };
    });

    renderField(
      <Form onSubmit={onSubmit}>
        <QuickAddField
          hint={HINT}
          name="name"
          placeholder="Type a name"
          disabled={false}
        />
      </Form>,
    );

    const input = await openField();
    await userEvent.type(input, 'Alice');
    fireEvent.submit(input.closest('form')!);

    // The submitting render must have committed before the engine-style blur.
    await waitFor(() => expect(input).toBeDisabled());

    // jsdom does not blur a control that becomes disabled, so dispatch the
    // blur WebKit produces in that situation ourselves.
    fireEvent.blur(input);

    deferred.resolve();

    await waitFor(() =>
      expect(screen.getByTestId('quick-add-input')).not.toBeDisabled(),
    );

    // Open, cleared, and ready for the next name.
    expect(screen.getByTestId('quick-add-toggle')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('quick-add-input')).toHaveValue('');
    expect(screen.getByTestId('quick-add-input')).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByTestId('quick-add-toggle')).toHaveAccessibleName(
      'Quick add input',
    );
  });

  it('treats a dotted protocol variable containing a dangerous segment as opaque', async () => {
    const onSubmit = vi.fn(async () => ({ success: true as const }));

    renderField(
      <Form onSubmit={onSubmit}>
        <QuickAddField
          hint={HINT}
          name="safe.__proto__.polluted"
          placeholder="Type a name"
          disabled={false}
        />
      </Form>,
    );

    const input = await openField();
    await userEvent.type(input, 'Alice');
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        'safe.__proto__.polluted': 'Alice',
      });
    });
    expect(Object.hasOwn(Object.prototype, 'polluted')).toBe(false);
  });

  it('resets from the owning form success signal when submitting renders are batched', async () => {
    function Harness() {
      const [successfulSubmissionCount, setSuccessfulSubmissionCount] =
        useState(0);

      return (
        <Form
          onSubmit={() => {
            setSuccessfulSubmissionCount((count) => count + 1);
            return { success: true };
          }}
        >
          <QuickAddField
            hint={HINT}
            name="name"
            placeholder="Type a name"
            disabled={false}
            successfulSubmissionCount={successfulSubmissionCount}
          />
        </Form>
      );
    }

    renderField(<Harness />);

    const input = await openField();
    await userEvent.type(input, 'Alice');
    fireEvent.submit(input.closest('form')!);

    await waitFor(() =>
      expect(screen.getByTestId('quick-add-input')).toHaveValue(''),
    );
    expect(screen.getByTestId('quick-add-toggle')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  // Participants never see a codebook name, so the input is named by the
  // words they are asked to type.
  it('names the input by its placeholder, not the codebook type name', async () => {
    renderField(
      <Form onSubmit={vi.fn(async () => ({ success: true }))}>
        <QuickAddField
          hint={HINT}
          name="name"
          placeholder="Type a name"
          disabled={false}
        />
      </Form>,
    );

    const input = await openField();

    expect(input).toHaveAccessibleName('Type a name');
    expect(input).not.toHaveAccessibleName(/person_internal/);
  });

  // The icon is decoration: a title on it would show as a tooltip, in
  // English whatever the interview's language.
  it('is named in English from its icon, which shows no title', async () => {
    renderField(
      <Form onSubmit={vi.fn(async () => ({ success: true }))}>
        <QuickAddField
          hint={HINT}
          name="name"
          placeholder="Type a name"
          disabled={false}
        />
      </Form>,
    );

    const toggle = screen.getByTestId('quick-add-toggle');
    expect(toggle).toHaveAccessibleName('Add a person');
    expect(toggle).toHaveAttribute('lang', 'en');
    expect(toggle.querySelector('svg title')).toBeNull();

    // Open, it shows the name being typed, which is not English.
    await openField();
    expect(toggle).not.toHaveAttribute('lang');
  });

  it('closes when the user blurs the enabled input', async () => {
    renderField(
      <Form onSubmit={vi.fn(async () => ({ success: true }))}>
        <QuickAddField
          hint={HINT}
          name="name"
          placeholder="Type a name"
          disabled={false}
        />
      </Form>,
    );

    const input = await openField();
    fireEvent.blur(input);

    await waitFor(() =>
      expect(screen.getByTestId('quick-add-toggle')).toHaveAttribute(
        'aria-pressed',
        'false',
      ),
    );
  });
  describe('when the name being added fills the last place', () => {
    // The stage counts the add while it is under way, so the field is
    // disabled from the moment the name is submitted until the add settles.
    // As in QuickNodeForm, the form reports its successful adds. The stage's
    // own updates can reach the field before or after the form reports that
    // the submission is over; in a browser they arrive after it.
    function LastPlace({
      finished,
      outcome,
      stageUpdates,
    }: {
      finished: Promise<void>;
      outcome: 'added' | 'refused';
      stageUpdates: 'before' | 'after';
    }) {
      const [full, setFull] = useState(false);
      const [successes, setSuccesses] = useState(0);
      const update = (apply: () => void) => {
        if (stageUpdates === 'before') apply();
        else setTimeout(apply, 20);
      };
      return (
        <Form
          onSubmit={async () => {
            setFull(true);
            await finished;
            if (outcome === 'refused') {
              update(() => setFull(false));
              return { success: false };
            }
            update(() => setSuccesses((count) => count + 1));
            return { success: true };
          }}
        >
          <QuickAddField
            hint={HINT}
            name="name"
            placeholder="Type a name"
            disabled={full}
            successfulSubmissionCount={successes}
          />
        </Form>
      );
    }

    it.each(['before', 'after'] as const)(
      'keeps the field open, with the name and focus, if the add is refused (stage updated %s the submission ends)',
      async (stageUpdates) => {
        const deferred = createDeferred();
        renderField(
          <LastPlace
            finished={deferred.promise}
            outcome="refused"
            stageUpdates={stageUpdates}
          />,
        );

        const input = await openField();
        await userEvent.type(input, 'Alice');
        fireEvent.submit(input.closest('form')!);
        await waitFor(() => expect(input).toBeDisabled());
        // Browsers take focus from a control that becomes disabled, which
        // jsdom does not.
        const elsewhere = document.body.appendChild(
          document.createElement('button'),
        );
        act(() => elsewhere.focus());
        elsewhere.remove();
        expect(document.activeElement).toBe(document.body);

        deferred.resolve();

        await waitFor(() =>
          expect(screen.getByTestId('quick-add-input')).not.toBeDisabled(),
        );
        expect(screen.getByTestId('quick-add-toggle')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        expect(screen.getByTestId('quick-add-input')).toHaveValue('Alice');
        // The field takes focus back in an effect, which can run after the
        // render that enables it.
        await waitFor(() =>
          expect(screen.getByTestId('quick-add-input')).toHaveFocus(),
        );
      },
    );

    it.each(['before', 'after'] as const)(
      'closes once the add succeeds (stage updated %s the submission ends)',
      async (stageUpdates) => {
        const deferred = createDeferred();
        renderField(
          <LastPlace
            finished={deferred.promise}
            outcome="added"
            stageUpdates={stageUpdates}
          />,
        );

        const input = await openField();
        await userEvent.type(input, 'Alice');
        fireEvent.submit(input.closest('form')!);
        await waitFor(() => expect(input).toBeDisabled());
        expect(screen.getByTestId('quick-add-toggle')).toHaveAttribute(
          'aria-pressed',
          'true',
        );

        deferred.resolve();

        await waitFor(() =>
          expect(screen.getByTestId('quick-add-toggle')).toHaveAttribute(
            'aria-pressed',
            'false',
          ),
        );
      },
    );
  });
});
