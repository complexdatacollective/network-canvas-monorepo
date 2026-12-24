import { useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { interfaceDisplayName } from '@codaco/protocol-builder/interfaces/interfaceNames';
import { describeRule } from '@codaco/protocol-builder/rules/ruleDescription';
import type {
  CurrentProtocol,
  Filter,
  FinishOutcome,
} from '@codaco/protocol-validation';
import {
  type MapDecision,
  type MapItem,
  type MapLink,
  type MapStage,
  stagesOf,
} from '~/lib/protocol-editing/map/mapItems';
import type { MapPlace } from '~/lib/protocol-editing/map/places';

import type { MapText as MeasuredText } from './mapMetrics';

const messages = defineMessages({
  unnamed: {
    id: 'fresco.StagesMap.unnamed',
    defaultMessage: 'Stage without a name',
    description:
      'Shown on the map of the stages of a protocol for a stage that has no name.',
  },
  skipLogic: {
    id: 'fresco.StagesMap.skipLogic',
    defaultMessage: 'Skip logic',
    description:
      'Shown on the map of the stages of a protocol, at the point before a stage where the path divides because the stage has skip logic.',
  },
  skipLogicOf: {
    id: 'fresco.StagesMap.skipLogicOf',
    defaultMessage: 'Skip logic of “{stage}”',
    description:
      'Accessible name of the point on the map of the stages where the path divides because a stage has skip logic. stage is the name of the stage.',
  },
  stage: {
    id: 'fresco.StagesMap.stage',
    defaultMessage: '{name}, {type}',
    description:
      'Accessible name of a stage on the map of the stages of a protocol. name is the name of the stage, and type is the name of its interface, such as “Sociogram”.',
  },
  finishStage: {
    id: 'fresco.StagesMap.finishStage',
    defaultMessage: '{name}, {type}, {outcome}',
    description:
      'Accessible name of a stage that ends the interview, on the map of the stages of a protocol. name is the name of the stage, type is the name of its interface, and outcome is how the interview is recorded: “Completed”, “Ineligible” or “Ended early”.',
  },
  completed: {
    id: 'fresco.StagesMap.completed',
    defaultMessage: 'Completed',
    description:
      'Shown on the map for a stage that ends the interview: the interview is recorded as completed.',
  },
  ineligible: {
    id: 'fresco.StagesMap.ineligible',
    defaultMessage: 'Ineligible',
    description:
      'Shown on the map for a stage that ends the interview: the participant is recorded as not eligible for the study.',
  },
  terminated: {
    id: 'fresco.StagesMap.terminated',
    defaultMessage: 'Ended early',
    description:
      'Shown on the map for a stage that ends the interview: the interview is recorded as ended early.',
  },
  skip: {
    id: 'fresco.StagesMap.skip',
    defaultMessage: 'Skip',
    description:
      'Label on the map, on the path that the interview takes when the rules of the skip logic apply and the stage is skipped. Keep it very short.',
  },
  show: {
    id: 'fresco.StagesMap.show',
    defaultMessage: 'Show',
    description:
      'Label on the map, on the path that the interview takes when the rules of the skip logic apply and the stage is shown. Keep it very short.',
  },
  otherwise: {
    id: 'fresco.StagesMap.otherwise',
    defaultMessage: 'Otherwise',
    description:
      'Label on the map, on the path that the interview takes when the rules of the skip logic do not apply. Keep it very short.',
  },
  skipsWhen: {
    id: 'fresco.StagesMap.skipsWhen',
    defaultMessage: 'Skips to “{stage}” when {condition}.',
    description:
      'Describes a path on the map of the stages. stage is the name of the stage that the path leads to. condition is one or more rules, such as “Age is less than 18”.',
  },
  endsWhen: {
    id: 'fresco.StagesMap.endsWhen',
    defaultMessage: 'Skips to the end of the interview when {condition}.',
    description:
      'Describes a path on the map of the stages that has no stage after it. condition is one or more rules, such as “Age is less than 18”.',
  },
  otherwiseSkips: {
    id: 'fresco.StagesMap.otherwiseSkips',
    defaultMessage: 'Otherwise, skips to “{stage}”.',
    description:
      'Describes the path on the map of the stages that is taken when the rules of the skip logic do not apply. stage is the name of the stage that the path leads to.',
  },
  otherwiseEnds: {
    id: 'fresco.StagesMap.otherwiseEnds',
    defaultMessage: 'Otherwise, skips to the end of the interview.',
    description:
      'Describes the path on the map of the stages that is taken when the rules of the skip logic do not apply and there is no stage after it.',
  },
  showsWhen: {
    id: 'fresco.StagesMap.showsWhen',
    defaultMessage: 'Continues to “{stage}” when {condition}.',
    description:
      'Describes a path on the map of the stages. stage is the name of the next stage. condition is one or more rules, such as “Age is less than 18”.',
  },
  otherwiseContinues: {
    id: 'fresco.StagesMap.otherwiseContinues',
    defaultMessage: 'Otherwise, continues to “{stage}”.',
    description:
      'Describes the path on the map of the stages that is taken when the rules of the skip logic do not apply. stage is the name of the next stage.',
  },
  skippedWhen: {
    id: 'fresco.StagesMap.skippedWhen',
    defaultMessage: 'Skipped when {condition}.',
    description:
      'Description of a stage with skip logic on the map of the stages, for people who use a screen reader. condition is one or more rules, such as “Age is less than 18”.',
  },
  shownWhen: {
    id: 'fresco.StagesMap.shownWhen',
    defaultMessage: 'Shown only when {condition}.',
    description:
      'Description of a stage with skip logic on the map of the stages, for people who use a screen reader. condition is one or more rules, such as “Age is less than 18”.',
  },
  before: {
    id: 'fresco.StagesMap.before',
    defaultMessage: 'Before “{next}”',
    description:
      'A place in the order of the stages, shown while a stage is moved. next is the name of the first stage.',
  },
  between: {
    id: 'fresco.StagesMap.between',
    defaultMessage: 'Between “{previous}” and “{next}”',
    description:
      'A place in the order of the stages, shown while a stage is moved. previous and next are the names of the stages on each side.',
  },
  after: {
    id: 'fresco.StagesMap.after',
    defaultMessage: 'After “{previous}”',
    description:
      'A place in the order of the stages, shown while a stage is moved. previous is the name of the last stage.',
  },
  unchanged: {
    id: 'fresco.StagesMap.unchanged',
    defaultMessage: 'The stage is here now.',
    description:
      'Shown while a stage is moved, at the place that it was moved from.',
  },
  skipOrder: {
    id: 'fresco.StagesMap.skipOrder',
    defaultMessage:
      '“{destination}” has to stay after “{source}”, because “{source}” skips to it.',
    description:
      'Reason why a stage cannot be moved to a place. source is the name of a stage with skip logic, and destination is the name of the stage that the skip logic leads to.',
  },
  finishOrder: {
    id: 'fresco.StagesMap.finishOrder',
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
    /** The paths that lead to and from an item, or null when it has one. */
    descriptionOf: (item: MapItem) => string | null;
    describePath: (decision: MapDecision, link: MapLink) => string;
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
    const { codebook, localization } = protocol;
    const stages = stagesOf(items);
    const byId = new Map(items.map((item) => [item.id, item]));
    const decisions = new Map(
      items.flatMap((item) =>
        item.kind === 'decision' && item.guards !== undefined
          ? [[item.guards, item] as const]
          : [],
      ),
    );
    const labels = new Map(stages.map(({ id, label }) => [id, label]));

    const nameOfStage = (stageId: string) =>
      labels.get(stageId) || intl.formatMessage(messages.unnamed);

    const condition = ({ rules, join }: Filter) =>
      intl.formatList(
        rules
          .map(
            (rule) => describeRule({ rule, codebook, intl, localization }).text,
          )
          .filter((sentence) => sentence !== ''),
        { type: join === 'OR' ? 'disjunction' : 'conjunction' },
      );

    /** The stage that a path leads to: a decision point is part of a stage. */
    const destinationOf = ({ to }: MapLink) => {
      const item = byId.get(to);
      if (item === undefined) return null;
      return nameOfStage(
        item.kind === 'decision' ? (item.guards ?? item.id) : item.id,
      );
    };

    const describePath = (decision: MapDecision, link: MapLink) => {
      const isDefault = link === decision.links.at(-1);
      const next = nameOfStage(decision.guards ?? '');
      if (isDefault) {
        return link.when === undefined
          ? intl.formatMessage(messages.otherwiseContinues, { stage: next })
          : intl.formatMessage(messages.showsWhen, {
              stage: next,
              condition: condition(link.when),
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
            condition: condition(link.when),
          })
        : intl.formatMessage(messages.skipsWhen, {
            stage,
            condition: condition(link.when),
          });
    };

    const nameOf = (item: MapItem) => {
      switch (item.kind) {
        case 'stage':
          return nameOfStage(item.id);
        case 'decision':
          return intl.formatMessage(messages.skipLogic);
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
      lang: localization.defaultLocale,
      nameOf,
      nameOfStage,
      kindOf: (stage) =>
        stage.finish === undefined
          ? typeOf(stage)
          : intl.formatMessage(outcomes[stage.finish]),
      pathNameOf: (decision, link) => {
        if (link.when === undefined) {
          return intl.formatMessage(messages.otherwise);
        }
        return intl.formatMessage(
          link === decision.links.at(-1) ? messages.show : messages.skip,
        );
      },
      labelOf: (item) => {
        if (item.kind === 'decision') {
          return intl.formatMessage(messages.skipLogicOf, {
            stage: nameOfStage(item.guards ?? ''),
          });
        }
        if (item.kind === 'group') return item.label;
        const name = nameOfStage(item.id);
        const type = typeOf(item);
        return item.finish === undefined
          ? intl.formatMessage(messages.stage, { name, type })
          : intl.formatMessage(messages.finishStage, {
              name,
              type,
              outcome: intl.formatMessage(outcomes[item.finish]),
            });
      },
      descriptionOf: (item) => {
        if (item.kind === 'decision') {
          return item.links.map((link) => describePath(item, link)).join(' ');
        }
        const rule = decisions
          .get(item.id)
          ?.links.find(({ when }) => when !== undefined);
        if (rule?.when === undefined) return null;
        const isShown = rule === decisions.get(item.id)?.links.at(-1);
        return intl.formatMessage(
          isShown ? messages.shownWhen : messages.skippedWhen,
          { condition: condition(rule.when) },
        );
      },
      describePath,
      describePlace,
    };
  }, [protocol, items, intl]);
};
