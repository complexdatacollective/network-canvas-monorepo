import { useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type {
  CurrentProtocol,
  Filter,
  FinishOutcome,
} from '@codaco/protocol-validation';

import { interfaceDisplayName } from '../interfaces/interfaceNames.ts';
import { describeCondition } from './describeCondition.ts';
import {
  allItems,
  isOtherwise,
  type MapDecision,
  type MapGroup,
  type MapItem,
  type MapLink,
  type MapStage,
  skipDecisionId,
  stagesOf,
  targetOf,
} from './mapItems.ts';
import type { MapText as MeasuredText } from './mapMetrics.ts';
import type { MapPlace } from './places.ts';
import { stageName } from './stageName.ts';

const messages = defineMessages({
  skipLogic: {
    id: 'protocolBuilder.stagesMap.skipLogic',
    defaultMessage: 'Skip logic',
    description:
      'Shown on the map of the stages of a protocol, at the point before a stage where the path divides because the stage has skip logic.',
  },
  hasFilter: {
    id: 'protocolBuilder.stagesMap.hasFilter',
    defaultMessage: 'Has filter',
    description:
      'Tooltip of a small icon on a stage on the map of the stages, shown when the stage has a filter, so that it shows only a part of the network.',
  },
  completed: {
    id: 'protocolBuilder.stagesMap.completed',
    defaultMessage: 'Completed',
    description:
      'Shown on the map for a stage that ends the interview: the interview is recorded as completed.',
  },
  ineligible: {
    id: 'protocolBuilder.stagesMap.ineligible',
    defaultMessage: 'Ineligible',
    description:
      'Shown on the map for a stage that ends the interview: the participant is recorded as not eligible for the study.',
  },
  terminated: {
    id: 'protocolBuilder.stagesMap.terminated',
    defaultMessage: 'Ended early',
    description:
      'Shown on the map for a stage that ends the interview: the interview is recorded as ended early.',
  },
  skip: {
    id: 'protocolBuilder.stagesMap.skip',
    defaultMessage: 'Skip',
    description:
      'Label on the map, on the path that the interview takes when the rules of the skip logic apply and the stage is skipped. Keep it very short.',
  },
  show: {
    id: 'protocolBuilder.stagesMap.show',
    defaultMessage: 'Show',
    description:
      'Label on the map, on the path that the interview takes when the rules of the skip logic apply and the stage is shown. Keep it very short.',
  },
  otherwise: {
    id: 'protocolBuilder.stagesMap.otherwise',
    defaultMessage: 'Otherwise',
    description:
      'Label on the map, on the path that the interview takes when the rules of the skip logic do not apply. Keep it very short.',
  },
  skipsWhen: {
    id: 'protocolBuilder.stagesMap.skipsWhen',
    defaultMessage: 'Skips to “{stage}” when {condition}.',
    description:
      'Describes a path on the map of the stages. stage is the name of the stage that the path leads to. condition is one or more rules, such as “Age is less than 18”.',
  },
  endsWhen: {
    id: 'protocolBuilder.stagesMap.endsWhen',
    defaultMessage: 'Skips to the end of the interview when {condition}.',
    description:
      'Describes a path on the map of the stages that has no stage after it. condition is one or more rules, such as “Age is less than 18”.',
  },
  otherwiseSkips: {
    id: 'protocolBuilder.stagesMap.otherwiseSkips',
    defaultMessage: 'Otherwise, skips to “{stage}”.',
    description:
      'Describes the path on the map of the stages that is taken when the rules of the skip logic do not apply. stage is the name of the stage that the path leads to.',
  },
  otherwiseEnds: {
    id: 'protocolBuilder.stagesMap.otherwiseEnds',
    defaultMessage: 'Otherwise, skips to the end of the interview.',
    description:
      'Describes the path on the map of the stages that is taken when the rules of the skip logic do not apply and there is no stage after it.',
  },
  showsWhen: {
    id: 'protocolBuilder.stagesMap.showsWhen',
    defaultMessage: 'Continues to “{stage}” when {condition}.',
    description:
      'Describes a path on the map of the stages. stage is the name of the next stage. condition is one or more rules, such as “Age is less than 18”.',
  },
  otherwiseContinues: {
    id: 'protocolBuilder.stagesMap.otherwiseContinues',
    defaultMessage: 'Otherwise, continues to “{stage}”.',
    description:
      'Describes the path on the map of the stages that is taken when the rules of the skip logic do not apply. stage is the name of the next stage.',
  },
  leadsTo: {
    id: 'protocolBuilder.stagesMap.leadsTo',
    defaultMessage: '“{path}” leads to “{destination}”.',
    description:
      'Describes a path that leaves a decision point on the map of the stages. path is the name of the path, such as “Under 18”. destination is the name of the stage, group or decision point that the path leads to.',
  },
  leadsToGroupEnd: {
    id: 'protocolBuilder.stagesMap.leadsToGroupEnd',
    defaultMessage: '“{path}” leads to the end of the group “{group}”.',
    description:
      'Describes a path that leaves a decision point on the map of the stages. path is the name of the path, such as “Under 18”. group is the name of the group of stages that contains the decision point.',
  },
  leadsToEnd: {
    id: 'protocolBuilder.stagesMap.leadsToEnd',
    defaultMessage: '“{path}” leads to the end of the interview.',
    description:
      'Describes a path that leaves a decision point on the map of the stages. path is the name of the path, such as “Under 18”.',
  },
  otherwiseGroupEnd: {
    id: 'protocolBuilder.stagesMap.otherwiseGroupEnd',
    defaultMessage: 'Otherwise, continues to the end of the group “{group}”.',
    description:
      'Describes the path that is taken from a decision point on the map of the stages when no other path applies. group is the name of the group of stages that contains the decision point.',
  },
  stageCount: {
    id: 'protocolBuilder.stagesMap.stageCount',
    defaultMessage: '{count, plural, one {# stage} other {# stages}}',
    description:
      'Shown on the map of the stages beside the name of a group. count is the number of stages in the group.',
  },
  before: {
    id: 'protocolBuilder.stagesMap.before',
    defaultMessage: 'Before “{next}”',
    description:
      'A place in the order of the stages, shown while a stage is moved. next is the name of the first stage.',
  },
  between: {
    id: 'protocolBuilder.stagesMap.between',
    defaultMessage: 'Between “{previous}” and “{next}”',
    description:
      'A place in the order of the stages, shown while a stage is moved. previous and next are the names of the stages on each side.',
  },
  after: {
    id: 'protocolBuilder.stagesMap.after',
    defaultMessage: 'After “{previous}”',
    description:
      'A place in the order of the stages, shown while a stage is moved. previous is the name of the last stage.',
  },
  unchanged: {
    id: 'protocolBuilder.stagesMap.unchanged',
    defaultMessage: 'The stage is here now.',
    description:
      'Shown while a stage is moved, at the place that it was moved from.',
  },
  skipOrder: {
    id: 'protocolBuilder.stagesMap.skipOrder',
    defaultMessage:
      '“{destination}” has to stay after “{source}”, because “{source}” skips to it.',
    description:
      'Reason why a stage cannot be moved to a place. source is the name of a stage with skip logic, and destination is the name of the stage that the skip logic leads to.',
  },
  finishOrder: {
    id: 'protocolBuilder.stagesMap.finishOrder',
    defaultMessage:
      'The stages that end the interview have to stay together after all other stages.',
    description: 'Reason why a stage cannot be moved to a place.',
  },
});

const outcomes = {
  completed: messages.completed,
  ineligible: messages.ineligible,
  terminated: messages.terminated,
} satisfies Record<FinishOutcome, unknown>;

export type MapText = MeasuredText &
  Readonly<{
    nameOfStage: (stageId: string) => string;
    labelOf: (item: MapItem) => string;
    /** Whether an item has a filter, and the paths that lead to and from it when
     * there are several. Null when there is nothing to say. */
    descriptionOf: (item: MapItem) => string | null;
    describePath: (decision: MapDecision, link: MapLink) => string;
    hasFilter: string;
    /** A place, or the reason why the stage that is moved cannot go there. */
    describePlace: (place: MapPlace, stageId: string) => string;
  }>;

/** Everything that the map of a protocol says about its items. */
export const useMapText = (
  protocol: CurrentProtocol,
  items: readonly MapItem[],
): MapText => {
  const intl = useAppIntl();
  return useMemo(() => {
    const stages = stagesOf(items);
    const byId = new Map(allItems(items).map((item) => [item.id, item]));
    const groups = [...byId.values()].filter((item) => item.kind === 'group');
    const labels = new Map(stages.map(({ id, label }) => [id, label]));

    const nameOfStage = (stageId: string) =>
      stageName(labels.get(stageId) ?? '', intl);

    const condition = (filter: Filter, stageId: string) =>
      describeCondition(filter, stageId, protocol, intl);

    /** The stage that a path leads to: a decision point is part of a stage. */
    const destinationOf = ({ to }: MapLink) => {
      const item = byId.get(to);
      if (item === undefined) return null;
      return item.kind === 'decision' && item.guards !== undefined
        ? nameOfStage(item.guards)
        : nameOf(item);
    };

    const describeOutcome = (decision: MapDecision, link: MapLink) => {
      const group = groups.find((one) => one.items.includes(decision));
      const siblings = group?.items ?? items;
      const target = targetOf(siblings, siblings.indexOf(decision), link);
      if (target !== undefined) {
        const destination = nameOf(target);
        return isOtherwise(decision, link)
          ? intl.formatMessage(messages.otherwiseContinues, {
              stage: destination,
            })
          : intl.formatMessage(messages.leadsTo, {
              path: link.name,
              destination,
            });
      }
      if (group !== undefined) {
        return isOtherwise(decision, link)
          ? intl.formatMessage(messages.otherwiseGroupEnd, {
              group: group.label,
            })
          : intl.formatMessage(messages.leadsToGroupEnd, {
              path: link.name,
              group: group.label,
            });
      }
      return isOtherwise(decision, link)
        ? intl.formatMessage(messages.otherwiseEnds)
        : intl.formatMessage(messages.leadsToEnd, { path: link.name });
    };

    const describePath = (decision: MapDecision, link: MapLink) => {
      if (decision.guards === undefined) return describeOutcome(decision, link);
      const isDefault = link === decision.links.at(-1);
      const next = nameOfStage(decision.guards);
      if (isDefault) {
        return link.when === undefined
          ? intl.formatMessage(messages.otherwiseContinues, { stage: next })
          : intl.formatMessage(messages.showsWhen, {
              stage: next,
              condition: condition(link.when, decision.guards),
            });
      }
      const stage = destinationOf(link);
      if (link.when === undefined) {
        return stage === null
          ? intl.formatMessage(messages.otherwiseEnds)
          : intl.formatMessage(messages.otherwiseSkips, { stage });
      }
      return stage === null
        ? intl.formatMessage(messages.endsWhen, {
            condition: condition(link.when, decision.guards),
          })
        : intl.formatMessage(messages.skipsWhen, {
            stage,
            condition: condition(link.when, decision.guards),
          });
    };

    const nameOf = (item: MapItem) => {
      switch (item.kind) {
        case 'stage':
          return nameOfStage(item.id);
        case 'decision':
          return item.guards === undefined
            ? item.label
            : intl.formatMessage(messages.skipLogic);
        case 'group':
        default:
          return item.label;
      }
    };

    const typeOf = ({ type }: MapStage) =>
      interfaceDisplayName(type, intl) ?? type;

    const describePlace = ({ beforeId, reason }: MapPlace, stageId: string) => {
      switch (reason?.kind) {
        case 'unchanged':
          return intl.formatMessage(messages.unchanged);
        case 'skipOrder':
          return intl.formatMessage(messages.skipOrder, {
            source: nameOfStage(reason.source),
            destination: nameOfStage(reason.destination),
          });
        case 'finishOrder':
          return intl.formatMessage(messages.finishOrder);
        case undefined:
        default: {
          const others = stages.filter(({ id }) => id !== stageId);
          const at =
            beforeId === null
              ? others.length
              : others.findIndex(({ id }) => id === beforeId);
          const previous = others[at - 1];
          const next = others[at];
          if (previous === undefined) {
            return intl.formatMessage(messages.before, {
              next: nameOfStage(next?.id ?? ''),
            });
          }
          return next === undefined
            ? intl.formatMessage(messages.after, {
                previous: nameOfStage(previous.id),
              })
            : intl.formatMessage(messages.between, {
                previous: nameOfStage(previous.id),
                next: nameOfStage(next.id),
              });
        }
      }
    };

    return {
      lang: protocol.localization.defaultLocale,
      nameOf,
      nameOfStage,
      kindOf: (stage) =>
        stage.finish === undefined
          ? typeOf(stage)
          : intl.formatMessage(outcomes[stage.finish]),
      countOf: (group: MapGroup) =>
        intl.formatMessage(messages.stageCount, {
          count: stagesOf(group.items).length,
        }),
      pathNameOf: (decision, link) => {
        if (isOtherwise(decision, link)) {
          return intl.formatMessage(messages.otherwise);
        }
        if (link.name !== undefined) return link.name;
        return intl.formatMessage(
          link === decision.links.at(-1) ? messages.show : messages.skip,
        );
      },
      labelOf: (item) => {
        if (item.kind === 'decision') {
          return item.guards === undefined
            ? `${item.label}, decision point`
            : `Skip logic of “${nameOfStage(item.guards)}”`;
        }
        if (item.kind === 'group') return item.label;
        const name = nameOfStage(item.id);
        const type = typeOf(item);
        return item.finish === undefined
          ? `${name}, ${type}`
          : `${name}, ${type}, ${intl.formatMessage(outcomes[item.finish])}`;
      },
      descriptionOf: (item) => {
        if (item.kind === 'decision') {
          return item.links.map((link) => describePath(item, link)).join(' ');
        }
        const filter =
          item.kind === 'stage' && item.hasFilter ? 'Has a filter.' : null;
        const links = byId.get(skipDecisionId(item.id))?.links ?? [];
        const rule = links.find(({ when }) => when !== undefined);
        if (rule?.when === undefined) return filter;
        const isShown = rule === links.at(-1);
        const reading = condition(rule.when, item.id);
        const skipLogic = isShown
          ? `Shown only when ${reading}.`
          : `Skipped when ${reading}.`;
        return filter === null ? skipLogic : `${skipLogic} ${filter}`;
      },
      describePath,
      hasFilter: intl.formatMessage(messages.hasFilter),
      describePlace,
    };
  }, [protocol, items, intl]);
};
