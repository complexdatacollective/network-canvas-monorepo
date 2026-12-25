import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import {
  conditionCases,
  type SectionCase,
} from '../../localization/messageDocument.ts';
import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import { casesByRules, PERSON_SCOPE } from '../../testing/logicStories.tsx';
import { TextEnvironment } from '../../testing/textEnvironment.tsx';
import { LogicCaption } from './LogicCaption.tsx';

const { state, conditions } = casesByRules(3);
const CASES: readonly SectionCase[] = conditionCases(state.conditionVersions);

/** The caption of each case of a conditional section, one under the other. */
function Harness({ width }: Readonly<{ width: number }>) {
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <TextEnvironment scope={PERSON_SCOPE} initialConditions={conditions}>
        <div
          className="flex max-w-full flex-col items-start gap-3 p-4"
          style={{ width: `${width}rem` }}
        >
          {CASES.map((sectionCase, index) => (
            <div key={sectionCase.key} data-caption="">
              <LogicCaption
                blockMeta={{ kind: 'conditions' }}
                sectionCase={sectionCase}
                index={index}
              />
            </div>
          ))}
        </div>
      </TextEnvironment>
    </ProtocolLocalizationProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Caption of a case',
  component: Harness,
  parameters: {
    docs: {
      description: {
        component:
          'The caption over the content of one case of a conditional section, which says in full when the case applies.',
      },
    },
  },
  args: { width: 36 },
  tags: ['autodocs'],
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Each case names its rules, and the last is for everything else. */
export const CasesByRules: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      Array.from(
        canvasElement.querySelectorAll('[data-caption]'),
        (caption) => caption.textContent,
      ),
    ).toEqual([
      'If employment is Part time',
      'Else if not employment is Part time',
      'Else if employment is Part time',
      'Otherwise',
    ]);
  },
};
