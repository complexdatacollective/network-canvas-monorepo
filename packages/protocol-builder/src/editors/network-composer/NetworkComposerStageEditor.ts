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
 * says instead is what those actions are allowed to be: the node and
 * connection sections describe what can be added and drawn.
 *
 * No stage filter: the schema gives this interface none, because the network
 * is built here rather than drawn from one built earlier.
 *
 * No subject section either: the stage's node types are its node entries'
 * types, chosen in the node section. The sections run in this order: the
 * layout section first, with the canvas decisions that hold whatever types
 * the participant adds (positions, automatic layout, groups); then the node
 * and connection sections; then the background and the rest.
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
