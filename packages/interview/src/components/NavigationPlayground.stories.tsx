import type { Meta, StoryObj } from '@storybook/react-vite';
import { isValidElement, useMemo } from 'react';
import { SuperJSON } from 'superjson';

import type { SyntheticInterview } from '@codaco/protocol-utilities';

import type { NavigationOrientation } from '../Shell';
import { buildEncryptedNameInterview } from '../storybook-support/encryptedNameInterview';
import StoryInterviewShell from '../storybook-support/StoryInterviewShell';

type StageBuilder = {
  build: () => SyntheticInterview;
  currentStep: number;
};

// Each interface's capture story already builds a realistic interview for it,
// rendered as `<CaptureStory build={build} currentStep={n} />`. The playground
// reads those props, so every interface with such a story is offered here.
type CaptureModule = { Capture?: { render?: unknown } };
const captureModules = import.meta.glob<CaptureModule>(
  '../interfaces/*/*.capture.stories.tsx',
  { eager: true },
);

const STAGE_BUILDERS: Record<string, StageBuilder> = {
  'NameGenerator (protected names)': {
    build: buildEncryptedNameInterview,
    currentStep: 1,
  },
};
for (const [path, module] of Object.entries(captureModules)) {
  const render = module.Capture?.render;
  if (typeof render !== 'function') continue;
  const element = (render as () => unknown)();
  if (!isValidElement<{ build?: unknown; currentStep?: unknown }>(element)) {
    continue;
  }
  const { build, currentStep } = element.props;
  if (typeof build !== 'function') continue;
  const name = path.split('/').at(-1)?.replace('.capture.stories.tsx', '');
  if (!name) continue;
  STAGE_BUILDERS[name] = {
    build: build as () => SyntheticInterview,
    currentStep: typeof currentStep === 'number' ? currentStep : 1,
  };
}
const STAGE_NAMES = Object.keys(STAGE_BUILDERS).toSorted();

const SEVERAL_LANGUAGES = {
  defaultLocale: 'en',
  locales: ['en', 'es', 'fr', 'ar'],
};

type PlaygroundArgs = {
  stage: string;
  orientation: 'auto' | NavigationOrientation;
  exit: boolean;
  textSize: boolean;
  languages: boolean;
  stageNavigation: boolean;
  reviewMode: boolean;
};

const Playground = (args: PlaygroundArgs) => {
  const builder = STAGE_BUILDERS[args.stage] ?? STAGE_BUILDERS['NameGenerator'];
  const rawPayload = useMemo(() => {
    if (!builder) return null;
    const si = builder.build();
    if (args.languages) si.setLocalization(SEVERAL_LANGUAGES);
    return SuperJSON.stringify(
      si.getInterviewPayload({ currentStep: builder.currentStep }),
    );
  }, [builder, args.languages]);

  if (!rawPayload) return null;

  return (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell
        key={JSON.stringify(args)}
        rawPayload={rawPayload}
        navigationOrientation={
          args.orientation === 'auto' ? undefined : args.orientation
        }
        allowStageNavigation={args.stageNavigation}
        allowUserScaling={args.textSize}
        reviewMode={args.reviewMode}
        onExit={
          args.exit
            ? () => {
                console.log('Exited the interview.');
              }
            : undefined
        }
      />
    </div>
  );
};

/**
 * Try the navigation with any interface and any combination of its optional
 * buttons. Use the viewport and direction toolbars to see it on other
 * screens and in a right-to-left language.
 */
const meta: Meta<PlaygroundArgs> = {
  title: 'Components/Navigation Playground',
  parameters: {
    layout: 'fullscreen',
    chromatic: { disableSnapshot: true },
  },
  args: {
    stage: 'NameGenerator',
    orientation: 'auto',
    exit: true,
    textSize: true,
    languages: false,
    stageNavigation: true,
    reviewMode: false,
  },
  argTypes: {
    stage: {
      name: 'Stage type',
      control: { type: 'select' },
      options: STAGE_NAMES,
      description:
        'The interface on screen. "Protected names" adds the passphrase button.',
    },
    orientation: {
      name: 'Orientation',
      control: { type: 'inline-radio' },
      options: ['auto', 'vertical', 'horizontal'],
      description:
        'Auto follows the viewport: a side rail on wide screens, a bottom bar on tall ones.',
    },
    exit: { name: 'Exit button' },
    textSize: { name: 'Text size button' },
    languages: {
      name: 'Language button',
      description: 'Gives the protocol four languages.',
    },
    stageNavigation: {
      name: 'Stages button',
      description: 'Opens the list of screens.',
    },
    reviewMode: { name: 'Review mode' },
  },
  render: (args) => <Playground {...args} />,
};

export default meta;

export const NavigationPlayground: StoryObj<PlaygroundArgs> = {
  name: 'Playground',
};
