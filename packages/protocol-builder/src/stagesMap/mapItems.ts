import {
  getIllustrationSettings,
  type IllustrationSettings,
} from '@codaco/interface-images/illustrationSettings';
import type {
  CurrentProtocol,
  Filter,
  FinishOutcome,
  SkipLogic,
} from '@codaco/protocol-validation';

/** Where a path leads from an item: to the item with an id, to the item after
 * it, or to the end of the group or interview that contains it. */
export type MapLink = Readonly<{
  to: string;
  /** The name of an outcome of a decision point. */
  name?: string;
  when?: Filter;
}>;

export type MapStage = Readonly<{
  kind: 'stage';
  id: string;
  type: CurrentProtocol['stages'][number]['type'];
  label: string;
  /** How the picture of the stage should look. */
  picture: IllustrationSettings;
  hasFilter: boolean;
  finish?: FinishOutcome;
  links: readonly MapLink[];
}>;

type Decision = Readonly<{
  kind: 'decision';
  id: string;
  /** One for each outcome. The last one is taken when no other matches. */
  links: readonly MapLink[];
}>;

export type MapSkipLogic = Decision &
  Readonly<{
    /** The stage whose skip logic this is. */
    guards: string;
  }>;

/** A decision point that does not belong to a stage. */
type MapDecisionPoint = Decision &
  Readonly<{ guards?: undefined; label: string }>;

export type MapDecision = MapSkipLogic | MapDecisionPoint;

export type MapGroup = Readonly<{
  kind: 'group';
  id: string;
  label: string;
  items: readonly MapItem[];
  links: readonly MapLink[];
}>;

export type MapItem = MapStage | MapDecision | MapGroup;

export const skipDecisionId = (stageId: string) => `skip:${stageId}`;

type Stages = CurrentProtocol['stages'];

/** Whether the stage shows only a part of the network. A narrative has a filter
 * for each of its presets. */
const hasFilter = (stage: Stages[number]): boolean =>
  stage.type === 'Narrative'
    ? stage.presets.some(({ filter }) => filter !== undefined)
    : 'filter' in stage && stage.filter !== undefined;

/** The position that skip logic leads to, as the interview decides it. */
const skipTarget = (
  { destination }: SkipLogic,
  stages: Stages,
  position: number,
) => {
  const target =
    destination === undefined
      ? -1
      : stages.findIndex((stage, index) =>
          destination.type === 'finish'
            ? index > position && stage.type === 'FinishSession'
            : stage.id === destination.stageId,
        );
  return target > position ? target : position + 1;
};

const skipDecision = (
  skipLogic: SkipLogic,
  stages: Stages,
  position: number,
  stageId: string,
): MapSkipLogic => {
  const target = stages[skipTarget(skipLogic, stages, position)];
  const skip =
    target === undefined
      ? 'end'
      : target.skipLogic === undefined
        ? target.id
        : skipDecisionId(target.id);
  const when = skipLogic.filter;
  return {
    kind: 'decision',
    id: skipDecisionId(stageId),
    guards: stageId,
    links:
      skipLogic.action === 'SKIP'
        ? [{ to: skip, when }, { to: 'next' }]
        : [{ to: skip }, { to: 'next', when }],
  };
};

/**
 * What the map draws, in the order of the interview. Nothing else on the page
 * reads the list of stages, so another structure of the protocol changes only
 * this function.
 */
export const mapItems = ({
  stages,
  codebook,
}: Pick<CurrentProtocol, 'stages' | 'codebook'>): MapItem[] =>
  stages.flatMap((stage, position): MapItem[] => {
    const isFinish = stage.type === 'FinishSession';
    const item: MapStage = {
      kind: 'stage',
      id: stage.id,
      type: stage.type,
      label: stage.label,
      picture: getIllustrationSettings(stage, { codebook, stages }),
      hasFilter: hasFilter(stage),
      ...(isFinish && { finish: stage.outcome }),
      links: isFinish ? [] : [{ to: 'next' }],
    };
    return stage.skipLogic === undefined
      ? [item]
      : [skipDecision(stage.skipLogic, stages, position, stage.id), item];
  });

/** The items and the contents of their groups, in the order of the interview. */
export const allItems = (items: readonly MapItem[]): MapItem[] =>
  items.flatMap((item) =>
    item.kind === 'group' ? [item, ...allItems(item.items)] : [item],
  );

/** The stages among the items, in the order of the interview. */
export const stagesOf = (items: readonly MapItem[]): MapStage[] =>
  allItems(items).filter((item) => item.kind === 'stage');

/** The item that a link of the item at this position leads to. There is none
 * where the link leads to the end of the items. */
export const targetOf = (
  items: readonly MapItem[],
  position: number,
  { to }: MapLink,
): MapItem | undefined =>
  to === 'next' ? items[position + 1] : items.find(({ id }) => id === to);

/** Whether a path is the one that is taken when no rules apply. */
export const isOtherwise = (decision: MapDecision, link: MapLink) =>
  decision.guards === undefined
    ? link === decision.links.at(-1)
    : link.when === undefined;
