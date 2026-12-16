import { composeStories } from '@storybook/react-vite';
import { describe, expect, it } from 'vitest';

import { assembleProtocolSections } from '@codaco/protocol-builder-core/sections/protocol-document';
import { validateProtocol } from '@codaco/protocol-validation';

import { storyProtocolSections } from '../../../testing/StageEditorStoryHost.tsx';
import * as stories from '../SociogramStageEditor.stories.tsx';

/**
 * Every Sociogram story opens a protocol that the schema accepts.
 *
 * A story that renders a prompt the schema refuses shows the researcher a
 * summary they can never reach, and a reader takes it as the editor's
 * behaviour. The protocol is the one the story's host serves
 * (`storyProtocolSections`), so a story that replaces a codebook type is also
 * judged by the other stages that use that type.
 */
describe('the protocols that the Sociogram stories open', () => {
  it.each(Object.entries(composeStories(stories)))(
    '%s is a valid protocol',
    async (_name, { args }) => {
      const { stageId } = args;
      if (stageId === undefined) throw new Error('The story opens no stage.');
      const result = await validateProtocol(
        assembleProtocolSections(storyProtocolSections({ ...args, stageId })),
      );

      expect(
        result.success
          ? []
          : result.error.issues.map(
              ({ path, message }) => `${path.join('.')}: ${message}`,
            ),
      ).toEqual([]);
    },
  );
});
