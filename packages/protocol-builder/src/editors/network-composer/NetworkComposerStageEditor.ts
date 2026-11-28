import { background } from '../../sections/background/background.tsx';
import { interviewerGuidance } from '../../sections/interviewer-guidance/interviewerGuidance.tsx';
import { skipLogic } from '../../sections/skip-logic/skipLogic.tsx';
import { sharedWording } from '../../sections/supplied-wording/sharedWording.tsx';
import { defineStageEditor } from '../defineStageEditor.tsx';
import { composerConnections } from './sections/composerConnections.tsx';
import { composerLayout } from './sections/composerLayout.tsx';
import { composerNodes } from './sections/composerNodes.tsx';

/**
 * The canvas a participant BUILDS their network on.
 *
 * Every other canvas interface is given a network and asks the participant to
 * do something with it; here they add the people, group them, and draw the
 * connections between them, so there are no prompts at all. What the stage
 * says instead is what those actions are allowed to be — which is why the two
 * sections that describe them come first, and the decisions about the canvas
 * they are performed on come after.
 *
 * No stage filter: the schema gives this interface none, because the network
 * is built here rather than drawn from one built earlier.
 *
 * No subject section either: the stage's node types are its node entries'
 * types, chosen in the node section. The canvas decisions that hold whatever
 * types the participant adds (positions, automatic layout, groups) come
 * first, in the layout section.
 */
export const networkComposerStageEditor = defineStageEditor('NetworkComposer', [
  composerLayout(),
  composerNodes(),
  composerConnections(),
  sharedWording('NetworkComposer'),
  background(),
  skipLogic(),
  interviewerGuidance(),
]);
