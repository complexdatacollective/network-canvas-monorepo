import { uniqBy } from 'es-toolkit';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { describeProtocolProblems } from '@codaco/protocol-builder/issues/describeProtocolProblems';
import {
  type CurrentProtocol,
  getLocaleMetadata,
  type ProtocolValidationIssue,
} from '@codaco/protocol-validation';
import { publishProtocol, reviewPublication } from '~/actions/protocolVersions';
import type { ShapeChange } from '~/lib/protocol/shapeChanges';

import type { ProtocolEditingClient } from './client';
import { compareProtocols } from './compareProtocols';
import { noAnswer } from './noAnswer';
import type { FrescoPlace, Issue, PublishReview } from './viewModels';

const messages = defineMessages({
  missingFile: {
    id: 'fresco.publisher.missingFile',
    defaultMessage:
      'The file of the resource “{name}” is missing. Replace it with a new file.',
    description:
      'Problem that prevents the publication of a protocol. name is the name of an image, a video, a sound, a map layer or a data file in the protocol.',
  },
  dataChangesUnknown: {
    id: 'fresco.publisher.dataChangesUnknown',
    defaultMessage:
      'Fresco could not read the version that new interviews use now. New interviews might not collect some of the data that this version collects.',
    description:
      'Warning that is shown before a protocol is published, in place of the list of the data that new interviews will no longer collect. The comparison between the draft and the version that is used now was not possible.',
  },
  typeRemoved: {
    id: 'fresco.publisher.typeRemoved',
    defaultMessage:
      '{entity, select, node {New interviews will not include the node type “{type}”.} other {New interviews will not include the edge type “{type}”.}}',
    description:
      'Shown before a protocol is published. A node type or an edge type of the version that is used now is not in the draft. type is its name.',
  },
  attributeRemoved: {
    id: 'fresco.publisher.attributeRemoved',
    defaultMessage:
      '{entity, select, node {New interviews will not include the attribute “{attribute}” of the node type “{type}”.} edge {New interviews will not include the attribute “{attribute}” of the edge type “{type}”.} interview {New interviews will not include the attribute “{attribute}” of the interview.} other {New interviews will not include the attribute “{attribute}” of ego.}}',
    description:
      'Shown before a protocol is published. An attribute of the version that is used now is not in the draft. attribute is its name, and type is the name of the node type or edge type that it belongs to. Ego is the participant. An attribute of the interview describes the whole interview, and its value is calculated from the answers.',
  },
  attributeTypeChanged: {
    id: 'fresco.publisher.attributeTypeChanged',
    defaultMessage:
      '{entity, select, node {The attribute “{attribute}” of the node type “{type}” will have a different attribute type in new interviews.} edge {The attribute “{attribute}” of the edge type “{type}” will have a different attribute type in new interviews.} interview {The attribute “{attribute}” of the interview will have a different attribute type in new interviews.} other {The attribute “{attribute}” of ego will have a different attribute type in new interviews.}}',
    description:
      'Shown before a protocol is published. An attribute has another type, for example number in place of text, in the draft than in the version that is used now. attribute is its name, and type is the name of the node type or edge type that it belongs to. Ego is the participant. An attribute of the interview describes the whole interview, and its value is calculated from the answers.',
  },
  optionRemoved: {
    id: 'fresco.publisher.optionRemoved',
    defaultMessage:
      '{entity, select, node {The attribute “{attribute}” of the node type “{type}” will not have the option “{value}” in new interviews.} edge {The attribute “{attribute}” of the edge type “{type}” will not have the option “{value}” in new interviews.} interview {The attribute “{attribute}” of the interview will not have the option “{value}” in new interviews.} other {The attribute “{attribute}” of ego will not have the option “{value}” in new interviews.}}',
    description:
      'Shown before a protocol is published. An option of an attribute in the version that is used now is not in the draft. value is the stored value of the option, attribute is the name of the attribute, and type is the name of the node type or edge type that it belongs to. Ego is the participant. An attribute of the interview describes the whole interview, and its value is calculated from the answers.',
  },
  layoutRemoved: {
    id: 'fresco.publisher.layoutRemoved',
    defaultMessage:
      'New interviews will not collect the positions of nodes in the layout “{layout}”.',
    description:
      'Shown before a protocol is published. A layout of the version that is used now is not in the draft. A layout stores the positions of nodes on a canvas, and layout is its name.',
  },
});

const describeDataChange = (change: ShapeChange, intl: IntlShape) => {
  if (change.kind === 'layoutRemoved') {
    return intl.formatMessage(messages.layoutRemoved, {
      layout: change.layoutName,
    });
  }
  return intl.formatMessage(messages[change.kind], {
    entity: change.entity,
    type: 'typeName' in change ? change.typeName : '',
    attribute: change.kind === 'typeRemoved' ? '' : change.attributeName,
    value: change.kind === 'optionRemoved' ? String(change.value) : '',
  });
};

/** The page where the person can correct what is wrong at `path`. */
const placeOfIssue = (
  [area, index]: ProtocolValidationIssue['path'],
  { stages }: CurrentProtocol,
): FrescoPlace => {
  switch (area) {
    case 'stages': {
      const stage = stages[Number(index)];
      return stage === undefined
        ? { page: 'stages' }
        : { page: 'stage', stageId: stage.id };
    }
    case 'codebook':
      return { page: 'codebook' };
    case 'assetManifest':
      return { page: 'resources' };
    case 'localization':
    case 'interfaceText':
      return { page: 'languages' };
    case undefined:
    default:
      return { page: 'details' };
  }
};

/** The problems that the validator found, in the words of the editor. */
const describeInvalid = (
  issues: readonly ProtocolValidationIssue[],
  protocol: CurrentProtocol,
  intl: IntlShape,
): Issue[] => {
  const languageName = (locale: string) =>
    getLocaleMetadata(locale, intl.locale).label;
  const described = issues.flatMap((issue) =>
    describeProtocolProblems(
      protocol,
      [issue],
      intl,
      languageName,
      'Fresco',
      false,
    ).flatMap(({ name, problems }) =>
      problems.map(({ steps, sentence, inEnglish }): Issue => ({
        id: `${issue.code}:${issue.path.join('.')}`,
        severity: 'blocks-publishing',
        location: [name, ...steps],
        message: sentence,
        inEnglish,
        place: placeOfIssue(issue.path, protocol),
      })),
    ),
  );
  // The validator can report one problem several times.
  return uniqBy(described, ({ location, message, place }) =>
    JSON.stringify([place, location, message]),
  );
};

type PublisherOptions = Readonly<{
  lineageId: string;
  tabId: () => Promise<string>;
  fence: () => bigint | null;
  protocol: () => CurrentProtocol;
  /** A published version, or null when it has an older schema. */
  readVersion: ProtocolEditingClient['versions']['read'];
  intl: () => IntlShape;
  reportError: (error: unknown, context: string) => void;
}>;

export function createPublisher({
  lineageId,
  tabId,
  fence,
  protocol,
  readVersion,
  intl,
  reportError,
}: PublisherOptions): ProtocolEditingClient['publish'] {
  const failed = (error: unknown, context: string) => {
    reportError(error, context);
    return { data: null, error: noAnswer(intl()) } as const;
  };

  // The server recognises a repeated request whoever has the lease, so that a
  // lost answer can be asked for after the lease is lost too.
  let sent: Readonly<{ requestId: string; fence: bigint }> | null = null;

  return {
    review: async () => {
      try {
        const review = await reviewPublication(lineageId);
        if (review === null) throw new Error('The protocol has no draft');
        const { live, based } = review;
        const before = live && (await readVersion(live.versionId));
        if (before !== null && before.error !== null) return before;
        const from = before && before.data;
        const invalid = describeInvalid(review.issues, protocol(), intl());
        const missing = review.missingFiles.map(({ assetId, name }): Issue => ({
          id: `missingFile:${assetId}`,
          severity: 'blocks-publishing',
          message: intl().formatMessage(messages.missingFile, { name }),
          place: { page: 'resources', resourceId: assetId },
        }));
        const data: PublishReview = {
          sequence: Number(review.sequence),
          nextVersion: review.nextVersion,
          liveVersion: live?.versionNumber ?? null,
          unchanged: review.unchanged,
          issues: [...invalid, ...missing],
          changes:
            live === null
              ? []
              : from &&
                compareProtocols({ from, to: protocol(), intl: intl() }),
          dataChanges: review.dataChanges?.map((change) =>
            describeDataChange(change, intl()),
          ) ?? [intl().formatMessage(messages.dataChangesUnknown)],
          basedOnOlderThanLive:
            review.basedOnOlderThanLive && based !== null && live !== null
              ? { based: based.versionNumber, live: live.versionNumber }
              : null,
          staying: review.staying,
        };
        return { data, error: null };
      } catch (error) {
        return failed(error, 'reviewPublication');
      }
    },
    confirm: async ({ reviewedSequence, note, requestId }) => {
      const lease =
        fence() ?? (sent?.requestId === requestId ? sent.fence : null);
      if (lease === null) return { data: null, error: 'not-editor' };
      sent = { requestId, fence: lease };
      try {
        const outcome = await publishProtocol({
          lineageId,
          tabId: await tabId(),
          fence: lease,
          requestId,
          reviewedSequence: BigInt(reviewedSequence),
          note,
        });
        switch (outcome.status) {
          case 'published':
          case 'repeated':
            return {
              data: { versionNumber: outcome.versionNumber },
              error: null,
            };
          case 'leaseLost':
            return { data: null, error: 'not-editor' };
          // The review would have shown the last three, so it is out of date.
          case 'invalid':
          case 'missingFiles':
          case 'unchanged':
          case 'changed':
            return { data: null, error: 'draft-changed' };
          case 'noDraft':
          case 'requestIdTaken':
          default:
            return failed(new Error(outcome.status), 'publishProtocol');
        }
      } catch (error) {
        return failed(error, 'publishProtocol');
      }
    },
  };
}
