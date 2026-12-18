import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

/** The drag type of the people in a name generator's list for the prompt. */
export const PROMPT_LIST_NODE = 'EXISTING_NODE';

/** The drag type of the people in a name generator's panels. */
export const PANEL_NODE = 'NEW_NODE';

/**
 * Whether a panel takes a person dragged back to it from the list for the
 * prompt, which takes the person off the prompt.
 *
 * A panel of the existing network takes people who were named on an earlier
 * prompt, and so were shown in it. A panel of external data takes only people
 * from its own data source (whose ids are in `panelNodeIds`, the ids of all
 * its people, shown or not) who were added on this prompt alone: a person
 * named on several prompts came from the panel of the existing network.
 */
export const panelAcceptsNode = (
  dataSource: string,
  panelNodeIds: ReadonlySet<string>,
  node: NcNode,
): boolean => {
  const promptCount = node.promptIDs?.length ?? 0;
  if (dataSource === 'existing') return promptCount > 1;
  return promptCount === 1 && panelNodeIds.has(node[entityPrimaryKeyProperty]);
};
