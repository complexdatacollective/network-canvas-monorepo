import {
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import development from '@codaco/protocols/development';

/** A protocol with a stage of every type and a codebook of some size. */
export const developmentProtocol: CurrentProtocol =
  CurrentProtocolSchema.parse(development);

const idNamed = (
  record: Readonly<Record<string, { name: string }>> | undefined,
  name: string,
): string => {
  const entry = Object.entries(record ?? {}).find(
    ([, { name: found }]) => found === name,
  );
  if (entry === undefined) throw new Error(`Nothing is called “${name}”.`);
  return entry[0];
};

export const typeId = (entity: 'node' | 'edge', name: string): string =>
  idNamed(developmentProtocol.codebook[entity], name);

export const personAttributeId = (name: string): string =>
  idNamed(
    developmentProtocol.codebook.node?.[typeId('node', 'person')]?.variables,
    name,
  );

const SHOWN_ONLY_LAYOUT_ID = '5b0c1d2e-3f40-4a51-8b62-7c83d94e0f15';

/** A layout that no stage places nodes in. */
export const SHOWN_ONLY_LAYOUT = {
  id: SHOWN_ONLY_LAYOUT_ID,
  name: 'shownOnlyLayout',
};

/**
 * The development protocol with the presets of its Narrative showing
 * closenessLayout, but for the last, which shows `SHOWN_ONLY_LAYOUT`.
 */
export const protocolShowingUnplacedLayout = (): CurrentProtocol => {
  const protocol = structuredClone(developmentProtocol);
  const narrative = protocol.stages.find(({ type }) => type === 'Narrative');
  if (narrative?.type !== 'Narrative') throw new Error('No Narrative.');
  const closeness = idNamed(protocol.codebook.layouts, 'closenessLayout');
  for (const preset of narrative.presets) preset.layout = closeness;
  const last = narrative.presets.at(-1);
  if (last === undefined) throw new Error('The Narrative has no presets.');
  last.layout = SHOWN_ONLY_LAYOUT.id;
  protocol.codebook.layouts = {
    ...protocol.codebook.layouts,
    [SHOWN_ONLY_LAYOUT.id]: { name: SHOWN_ONLY_LAYOUT.name },
  };
  return protocol;
};
