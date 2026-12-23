import { configureStore } from '@reduxjs/toolkit';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo } from 'react';
import { Provider } from 'react-redux';
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { testId } from '../__tests__/testIds';
import { ContractProvider } from '../contract/context';
import { TestProtocolLocalization } from '../interfaces/__tests__/TestProtocolLocalization';
import { updatePrompt } from '../store/modules/session';
import PromptCard from './PromptCard';
import { usePrompts } from './Prompts/usePrompts';

type PromptCardStoryArgs = {
  /** The text of each prompt on the screen, in order. */
  prompts: string[];
  minimisable: boolean;
};

const noopFinish = () => Promise.resolve();
const noopAsset = () => Promise.resolve('');

function PromptButtons() {
  const { promptForward, promptBackward, isFirstPrompt, isLastPrompt } =
    usePrompts();
  return (
    <div className="absolute inset-s-4 bottom-4 flex gap-4">
      <Button onClick={promptBackward} disabled={isFirstPrompt}>
        Previous prompt
      </Button>
      <Button onClick={promptForward} disabled={isLastPrompt}>
        Next prompt
      </Button>
    </div>
  );
}

function PromptCardStory({ prompts, minimisable }: PromptCardStoryArgs) {
  const store = useMemo(() => {
    const protocol = {
      id: 'story-protocol',
      codebook: { node: {}, edge: {}, ego: {} },
      stages: [
        {
          id: testId('stage-1'),
          type: 'Sociogram',
          label: 'Sociogram',
          prompts: prompts.map((text, index) => ({
            id: testId(`prompt-${index + 1}`),
            text: { en: text },
          })),
        },
      ],
      assets: [],
    };
    const session = {
      id: 'story-session',
      promptIndex: 0,
      network: {
        nodes: [],
        edges: [],
        ego: { [entityAttributesProperty]: {} },
      },
    };
    return configureStore({
      reducer: {
        protocol: (state: typeof protocol = protocol) => state,
        session: (state: typeof session = session, action) =>
          updatePrompt.match(action)
            ? { ...state, promptIndex: action.payload }
            : state,
        ui: (state: object = {}) => state,
      },
    });
  }, [prompts]);

  return (
    <ContractProvider
      onFinish={noopFinish}
      onRequestAsset={noopAsset}
      flags={{ isDevelopment: true }}
    >
      <Provider store={store}>
        <TestProtocolLocalization>
          <div className="bg-background relative h-dvh w-full overflow-hidden">
            <PromptCard minimisable={minimisable} />
            {prompts.length > 1 && <PromptButtons />}
          </div>
        </TestProtocolLocalization>
      </Provider>
    </ContractProvider>
  );
}

const meta: Meta<PromptCardStoryArgs> = {
  title: 'Components/PromptCard',
  render: (args) => <PromptCardStory {...args} />,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The prompt on a canvas, in a card that floats over it. The card can be dragged, and glides on when it is let go. The button on its corner minimises it to a round button, which can be dragged in the same way and restores the card when it is pressed.',
      },
    },
  },
  args: {
    prompts: [
      'Let’s map out your family. Who is in it?',
      'Which of these people have been diagnosed with a heart condition?',
      'Who do you talk to about your health?',
    ],
    minimisable: true,
  },
};

export default meta;
type Story = StoryObj<PromptCardStoryArgs>;

/** Several prompts, with a pip for each. Moving to another prompt restores a minimised card. */
export const SeveralPrompts: Story = {};

/** With one prompt there are no pips. */
export const SinglePrompt: Story = {
  args: { prompts: ['Let’s map out your family. Who is in it?'] },
};

/** A prompt on a single line, which is level with the button, keeps clear of it. */
export const ShortPrompt: Story = {
  args: { prompts: ['Let’s map out your family'] },
};

/** A long prompt has the card's whole width, since the button takes no room from it. */
export const LongPrompt: Story = {
  args: {
    prompts: [
      'Think about everyone who has helped you with your health in the past six months, including family, friends and professionals. Place the people you feel closest to near the centre.',
      'Now connect the people who know each other.',
    ],
  },
};

/** On a stage whose task is in the card, it cannot be minimised. */
export const NotMinimisable: Story = {
  args: { minimisable: false },
};

const nextFrame = () =>
  new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });

/**
 * Dragging the round button moves it without restoring the card. Pressing it,
 * with the pointer or the keyboard, restores the card.
 */
export const DraggedWhileMinimised: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Hide instructions' }),
    );
    const show = await canvas.findByRole('button', {
      name: 'Show instructions',
    });
    await waitFor(() => expect(show).toHaveFocus());
    await waitFor(() =>
      expect(canvas.queryByRole('button', { name: 'Hide instructions' })).toBe(
        null,
      ),
    );

    const before = show.getBoundingClientRect();
    const x = before.left + before.width / 2;
    const y = before.top + before.height / 2;
    const at = (moved: number) => ({
      clientX: x - moved,
      clientY: y + moved,
      button: 0,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
    });
    await fireEvent.pointerDown(show, at(0));
    for (const moved of [20, 60, 120]) {
      await fireEvent.pointerMove(show, at(moved));
      await nextFrame();
    }
    await fireEvent.pointerUp(show, at(120));
    await fireEvent.click(show, { ...at(120), detail: 1 });

    await waitFor(() =>
      expect(show.getBoundingClientRect().top).toBeGreaterThan(before.top + 50),
    );
    await expect(
      canvas.getByRole('button', { name: 'Show instructions' }),
    ).toBe(show);

    await userEvent.keyboard('{Enter}');
    await expect(
      await canvas.findByRole('button', { name: 'Hide instructions' }),
    ).toHaveAttribute('aria-expanded', 'true');
  },
};
