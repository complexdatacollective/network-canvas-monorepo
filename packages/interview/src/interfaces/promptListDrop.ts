import { has } from 'es-toolkit/compat';

import type { NcNode } from '@codaco/shared-consts';

import type { DropSound } from '../sounds/InteractionSounds';

/**
 * Whether a person dropped on a prompt's list of people is already in the
 * network: a node from the network carries the prompts it was named on
 * (`promptIDs`), and dropping it adds it to this prompt. Anything else (a
 * person from a roster or another external data source, dragged from a name
 * generator's panel or from the roster) is not yet in the network, and
 * dropping it adds a new node.
 */
export const isNetworkNode = (node: NcNode): boolean => has(node, 'promptIDs');

/**
 * The sound of a drop on a prompt's list of people, by what the drop does:
 * `create-node` when it adds a new node to the network, the sound of adding
 * a person, and `toggle-on` when it adds people already in the network to
 * this prompt. A drag carries people from one place, so the first person
 * decides.
 */
export const promptListDropSound = (nodes: readonly NcNode[]): DropSound =>
  nodes[0] && isNetworkNode(nodes[0]) ? 'toggle-on' : 'create-node';
