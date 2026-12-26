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
  finish?: FinishOutcome;
  links: readonly MapLink[];
}>;

export type MapDecision = Readonly<{
  kind: 'decision';
  id: string;
  /** The stage whose skip logic this is. */
  guards: string;
  /** One for each outcome. The last one is taken when no other matches. */
  links: readonly MapLink[];
}>;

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
): MapDecision => {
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
      ...(isFinish && { finish: stage.outcome }),
      links: isFinish ? [] : [{ to: 'next' }],
    };
    return stage.skipLogic === undefined
      ? [item]
      : [skipDecision(stage.skipLogic, stages, position, stage.id), item];
  });

/** The stages among the items, in the order of the interview. */
export const stagesOf = (items: readonly MapItem[]): MapStage[] =>
  items.flatMap((item) => {
    if (item.kind === 'stage') return [item];
    return item.kind === 'group' ? stagesOf(item.items) : [];
  });
