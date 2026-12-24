import { describe, expect, it } from 'vitest';

import { withoutSuppliedWording } from '@codaco/interview/supplied-wording';
import {
  type CurrentProtocol,
  CurrentProtocolSchema,
  collectAssetReferences,
  collectProtocolObjectIds,
  STAGE_LABEL_MAX_LENGTH,
} from '@codaco/protocol-validation';

import { developmentProtocol } from '../../__tests__/developmentProtocol.ts';
import { testId } from '../../__tests__/testId.ts';
import { applyProtocolOperation } from '../applyProtocolOperation.ts';
import type { ProtocolOperation } from '../types.ts';

const REVISION = 'revision-1';
const COPY_ID = testId('copy');

const protocol = withoutSuppliedWording(developmentProtocol());

const apply = (operation: ProtocolOperation, to: CurrentProtocol = protocol) =>
  applyProtocolOperation(to, operation, { revision: REVISION });

const changed = (
  operation: ProtocolOperation,
  to: CurrentProtocol = protocol,
): CurrentProtocol => {
  const result = apply(operation, to);
  if (result.status !== 'changed') {
    throw new Error(`Not changed: ${JSON.stringify(result).slice(0, 300)}`);
  }
  return result.protocol;
};

const stageAt = (of: CurrentProtocol, index: number) => {
  const stage = of.stages.at(index);
  if (stage === undefined) throw new Error(`No stage ${index}`);
  return stage;
};

const stageOfType = (of: CurrentProtocol, type: string) => {
  const stage = of.stages.find((candidate) => candidate.type === type);
  if (stage === undefined) throw new Error(`No ${type} stage`);
  return stage;
};

const ids = (of: CurrentProtocol) => of.stages.map(({ id }) => id);

const information = stageOfType(protocol, 'Information');
const contentPath = [
  'stages',
  protocol.stages.indexOf(information),
  'content',
] as const;

const withStudyContext: ProtocolOperation = {
  type: 'setReviewStudyContext',
  studyContext: {
    synopsis: 'A study',
    population: 'Adults',
    administration: 'face_to_face',
    researchQuestions: ['Who supports whom?'],
  },
};

const withReplacement = (): CurrentProtocol => ({
  ...protocol,
  assetManifest: {
    ...protocol.assetManifest,
    replacement: {
      id: 'replacement',
      type: 'image',
      name: 'duck-2.png',
      source: 'duck-2.png',
    },
  },
});

/** One request of every type, each of which changes the protocol. */
const EVERY_OPERATION: Readonly<
  Record<ProtocolOperation['type'], ProtocolOperation>
> = {
  addLocales: { type: 'addLocales', locales: ['fr'] },
  removeLocale: { type: 'removeLocale', locale: 'es' },
  changeLocale: { type: 'changeLocale', from: 'es', to: 'es-MX' },
  setDefaultLocale: { type: 'setDefaultLocale', locale: 'es' },
  setFallbackLocale: { type: 'setFallbackLocale', locale: 'en' },
  setLocalizedStrings: {
    type: 'setLocalizedStrings',
    updates: [{ path: contentPath, value: { en: 'Changed' } }],
  },
  setDetails: { type: 'setDetails', name: 'Another name' },
  enableProtocolReview: { type: 'enableProtocolReview' },
  disableProtocolReview: { type: 'disableProtocolReview' },
  setReviewStudyContext: withStudyContext,
  moveStage: {
    type: 'moveStage',
    stageId: information.id,
    beforeStageId: stageAt(protocol, 0).id,
  },
  duplicateStage: {
    type: 'duplicateStage',
    stageId: information.id,
    newStageId: COPY_ID,
    label: 'Copy',
  },
  removeResource: { type: 'removeResource', resourceId: 'rubberduck' },
  replaceResource: {
    type: 'replaceResource',
    resourceId: 'rubberduck',
    replacementId: 'replacement',
  },
  replaceProtocol: {
    type: 'replaceProtocol',
    base: REVISION,
    protocol: { ...protocol, name: 'Fixed' },
  },
};

const PREPARED: Partial<Record<ProtocolOperation['type'], CurrentProtocol>> = {
  setFallbackLocale: {
    ...protocol,
    localization: { ...protocol.localization, defaultLocale: 'yua' },
  },
  disableProtocolReview: { ...protocol, experiments: { protocolReview: {} } },
  replaceResource: withReplacement(),
};

describe('every operation', () => {
  it.each(Object.values(EVERY_OPERATION))(
    'leaves the protocol it is given as it was: $type',
    (operation) => {
      const given = PREPARED[operation.type] ?? protocol;
      const before = structuredClone(given);
      const result = apply(operation, given);
      expect(result.status).toBe('changed');
      expect(given).toEqual(before);
    },
  );
});

describe('an operation that changes nothing', () => {
  it.each<ProtocolOperation>([
    { type: 'addLocales', locales: [] },
    { type: 'setDefaultLocale', locale: 'en' },
    { type: 'setDetails' },
    { type: 'setDetails', name: protocol.name },
    { type: 'disableProtocolReview' },
    { type: 'setLocalizedStrings', updates: [] },
    {
      type: 'moveStage',
      stageId: information.id,
      beforeStageId: information.id,
    },
    {
      type: 'moveStage',
      stageId: ids(protocol).at(-1) ?? '',
      beforeStageId: null,
    },
    {
      type: 'replaceResource',
      resourceId: 'rubberduck',
      replacementId: 'rubberduck',
    },
    {
      type: 'replaceProtocol',
      base: REVISION,
      protocol: structuredClone(protocol),
    },
  ])('gives back the same object: $type', (operation) => {
    const result = apply(operation);
    expect(result.status).toBe('unchanged');
    if (result.status === 'unchanged') expect(result.protocol).toBe(protocol);
  });
});

describe('languages', () => {
  it('refuses to remove the default language', () => {
    expect(apply({ type: 'removeLocale', locale: 'en' })).toEqual({
      status: 'refused',
      refusal: { kind: 'language', reason: 'default-locale' },
    });
  });

  it('removes the language for errors that is no longer wanted', () => {
    const given = PREPARED.setFallbackLocale;
    const set = changed({ type: 'setFallbackLocale', locale: 'en' }, given);
    expect(set.localization.fallbackLocale).toBe('en');
    const removed = changed({ type: 'setFallbackLocale', locale: null }, set);
    expect(removed.localization).not.toHaveProperty('fallbackLocale');
  });
});

describe('setLocalizedStrings', () => {
  it('writes one string and nothing else', () => {
    const next = changed(EVERY_OPERATION.setLocalizedStrings);
    // The condition that only the replaced text named goes with it.
    const { conditions: _named, ...rest } = information;
    expect(stageOfType(next, 'Information')).toEqual({
      ...rest,
      content: { en: 'Changed' },
    });
    expect({ ...next, stages: [] }).toEqual({ ...protocol, stages: [] });
  });

  it('refuses to remove a string that the protocol needs', () => {
    expect(
      apply({ type: 'setLocalizedStrings', updates: [{ path: contentPath }] }),
    ).toEqual({
      status: 'refused',
      refusal: { kind: 'language', reason: 'would-empty' },
    });
  });

  it('removes a string that may be absent, by an update with no value', () => {
    const formIndex = protocol.stages.findIndex(
      ({ type }) => type === 'EgoForm',
    );
    const form = protocol.stages[formIndex];
    if (form?.type !== 'EgoForm') throw new Error('No form');
    const withHint = {
      ...protocol,
      stages: protocol.stages.with(formIndex, {
        ...form,
        form: {
          ...form.form,
          fields: form.form.fields.map((field) => ({
            ...field,
            hint: { en: 'A hint' },
          })),
        },
      }),
    };
    const next = changed(
      {
        type: 'setLocalizedStrings',
        updates: [{ path: ['stages', formIndex, 'form', 'fields', 0, 'hint'] }],
      },
      withHint,
    );
    const stage = next.stages[formIndex];
    if (stage?.type !== 'EgoForm') throw new Error('No form');
    expect(stage.form.fields[0]).not.toHaveProperty('hint');
    expect(stage.form.fields[1]).toHaveProperty('hint');
  });

  it('refuses a path that names no string', () => {
    expect(
      apply({
        type: 'setLocalizedStrings',
        updates: [{ path: ['name'], value: { en: 'x' } }],
      }),
    ).toEqual({
      status: 'refused',
      refusal: { kind: 'language', reason: 'not-localized-string' },
    });
  });
});

describe('setDetails', () => {
  it('changes only what it is given', () => {
    const next = changed({ type: 'setDetails', description: 'New' });
    expect(next).toEqual({ ...protocol, description: 'New' });
  });

  it.each([
    [{ name: '   ' }, 'name'],
    [{ name: 'a\u0000b' }, 'name'],
    [{ description: 'a\u0000b' }, 'description'],
  ])('refuses %j', (details, field) => {
    expect(apply({ type: 'setDetails', ...details })).toEqual({
      status: 'refused',
      refusal: { kind: 'invalidDetails', field },
    });
  });

  it('accepts an empty description', () => {
    expect(changed({ type: 'setDetails', description: '' }).description).toBe(
      '',
    );
  });
});

describe('protocol review', () => {
  it('stores the study details, and removes them with the experiment', () => {
    const { experiments: _none, ...given } = protocol;
    const on = changed({ type: 'enableProtocolReview' }, given);
    expect(on.experiments).toEqual({ protocolReview: {} });
    const set = changed(withStudyContext, on);
    expect(set.experiments?.protocolReview).toEqual({
      studyContext: {
        synopsis: 'A study',
        population: 'Adults',
        administration: 'face_to_face',
        researchQuestions: ['Who supports whom?'],
      },
    });
    expect(changed({ type: 'disableProtocolReview' }, set)).toEqual(given);
  });
});

describe('moveStage', () => {
  it('puts the stage directly before the one named', () => {
    const [first, second, third] = ids(protocol);
    if (!first || !second || !third) throw new Error('Too few stages');
    const next = changed({
      type: 'moveStage',
      stageId: third,
      beforeStageId: second,
    });
    expect(ids(next).slice(0, 3)).toEqual([first, third, second]);
    expect(ids(next).slice(3)).toEqual(ids(protocol).slice(3));
  });

  it('refuses a move past the end of the interview, and names the stage that would follow the finish stage', () => {
    expect(
      apply({
        type: 'moveStage',
        stageId: information.id,
        beforeStageId: null,
      }),
    ).toEqual({
      status: 'refused',
      refusal: {
        kind: 'stageMoveBlocked',
        stageIds: [information.id],
      },
    });
  });

  it('refuses a move that would send skip logic backwards, and names the stage that skips', () => {
    const [first, second, third] = protocol.stages;
    if (!first || second?.type !== 'Anonymisation' || !third) {
      throw new Error('Not the stages expected');
    }
    const skipLogic = protocol.stages.find(
      (stage) => stage.skipLogic !== undefined,
    )?.skipLogic;
    if (!skipLogic) throw new Error('No skip logic');
    const skipping: CurrentProtocol = {
      ...protocol,
      stages: protocol.stages.with(1, {
        ...second,
        skipLogic: {
          ...skipLogic,
          destination: { type: 'stage', stageId: third.id },
        },
      }),
    };
    expect(
      apply(
        { type: 'moveStage', stageId: third.id, beforeStageId: first.id },
        skipping,
      ),
    ).toEqual({
      status: 'refused',
      refusal: { kind: 'stageMoveBlocked', stageIds: [second.id] },
    });
  });

  it('refuses a stage that is not there', () => {
    expect(
      apply({
        type: 'moveStage',
        stageId: information.id,
        beforeStageId: 'gone',
      }),
    ).toEqual({
      status: 'refused',
      refusal: { kind: 'stageNotFound', stageId: 'gone' },
    });
  });
});

describe('duplicateStage', () => {
  const duplicate = (stageId: string): ProtocolOperation => ({
    type: 'duplicateStage',
    stageId,
    newStageId: COPY_ID,
    label: 'A copy',
  });

  it.each(protocol.stages.filter(({ type }) => type !== 'FamilyPedigree'))(
    'makes a valid protocol that repeats no id: $type $label',
    (stage) => {
      const next = changed(duplicate(stage.id));
      const at = ids(protocol).indexOf(stage.id);
      const copy = stageAt(next, at + 1);
      expect(copy).toMatchObject({
        id: COPY_ID,
        type: stage.type,
        label: 'A copy',
      });
      const found = collectProtocolObjectIds(next).map(({ id }) => id);
      const before = collectProtocolObjectIds(protocol).map(({ id }) => id);
      expect(new Set(found).size - new Set(before).size).toBe(
        found.length - before.length,
      );
      expect(
        CurrentProtocolSchema.safeParse(next).error?.issues,
      ).toBeUndefined();
    },
  );

  it('gives the same copy to the same request', () => {
    expect(changed(duplicate(information.id))).toEqual(
      changed(duplicate(information.id)),
    );
  });

  it.each(['', '   ', 'Two\nlines', 'x'.repeat(STAGE_LABEL_MAX_LENGTH + 1)])(
    'refuses a name that a stage cannot have: %j',
    (label) => {
      expect(
        apply({
          type: 'duplicateStage',
          stageId: information.id,
          newStageId: COPY_ID,
          label,
        }),
      ).toEqual({
        status: 'refused',
        refusal: { kind: 'invalidStageLabel' },
      });
    },
  );

  it('changes nothing when the copy is already there', () => {
    const next = changed(duplicate(information.id));
    expect(apply(duplicate(information.id), next)).toEqual({
      status: 'unchanged',
      protocol: next,
    });
  });

  it('refuses a stage that is not there', () => {
    expect(apply(duplicate('gone'))).toEqual({
      status: 'refused',
      refusal: { kind: 'stageNotFound', stageId: 'gone' },
    });
  });
});

describe('resources', () => {
  it('removes one resource', () => {
    const next = changed(EVERY_OPERATION.removeResource);
    expect(Object.keys(next.assetManifest ?? {})).toEqual(
      Object.keys(protocol.assetManifest ?? {}).filter(
        (id) => id !== 'rubberduck',
      ),
    );
  });

  it('refuses a resource that is not there', () => {
    expect(apply({ type: 'removeResource', resourceId: 'toString' })).toEqual({
      status: 'refused',
      refusal: { kind: 'resourceNotFound', resourceId: 'toString' },
    });
    expect(
      apply({
        type: 'replaceResource',
        resourceId: 'rubberduck',
        replacementId: 'gone',
      }),
    ).toEqual({
      status: 'refused',
      refusal: { kind: 'resourceNotFound', resourceId: 'gone' },
    });
  });

  it.each(
    Object.entries(protocol.assetManifest ?? {}).map(([id, asset]) => ({
      id,
      asset,
    })),
  )('replaces every reference to $id and nothing else', ({ id, asset }) => {
    const replacementId = "o'neill (new).png";
    const given: CurrentProtocol = {
      ...protocol,
      assetManifest: {
        ...protocol.assetManifest,
        [replacementId]: { ...asset, id: replacementId },
      },
    };
    const uses = collectAssetReferences(given);
    const result = apply(
      { type: 'replaceResource', resourceId: id, replacementId },
      given,
    );
    if (!uses.some(({ assetId }) => assetId === id)) {
      expect(result.status).toBe('unchanged');
      return;
    }
    if (result.status !== 'changed') throw new Error(result.status);
    expect(collectAssetReferences(result.protocol)).toEqual(
      uses.map((use) =>
        use.assetId === id ? { ...use, assetId: replacementId } : use,
      ),
    );
    // Put back, it is the protocol that was given.
    const back = changed(
      {
        type: 'replaceResource',
        resourceId: replacementId,
        replacementId: id,
      },
      result.protocol,
    );
    expect(back).toEqual(given);
  });

  it.each([
    'asset&#x3A;rubberduck',
    'asset&#058;rubberduck',
    'ass&#101;t:rubberduck',
    'asset:rubber&#100;uck',
  ])('leaves no reference to the file that is written as %s', (address) => {
    const given: CurrentProtocol = {
      ...withReplacement(),
      stages: protocol.stages.map((stage) =>
        stage.type === 'Information'
          ? { ...stage, content: { en: `![Duck](${address}?size=small)` } }
          : stage,
      ),
    };
    const usesOf = (of: CurrentProtocol, id: string) =>
      collectAssetReferences(of).filter(({ assetId }) => assetId === id);
    const uses = usesOf(given, 'rubberduck');
    expect(uses).not.toEqual([]);
    const next = changed(EVERY_OPERATION.replaceResource, given);
    expect(usesOf(next, 'rubberduck')).toEqual([]);
    expect(usesOf(next, 'replacement')).toHaveLength(uses.length);
  });

  it('leaves alone text that only mentions the address of a file', () => {
    const content = {
      en: '![Duck](asset:rubberduck?size=small)\n\nasset:rubberduck and ![Other](asset:rubberducks)',
    };
    const at = protocol.stages.indexOf(information);
    const given: CurrentProtocol = {
      ...withReplacement(),
      stages: protocol.stages.map((stage, index) =>
        index === at && stage.type === 'Information'
          ? { ...stage, content }
          : stage,
      ),
    };
    const next = changed(EVERY_OPERATION.replaceResource, given);
    const stage = next.stages[at];
    expect(stage?.type === 'Information' && stage.content).toEqual({
      en: '![Duck](asset:replacement?size=small)\n\nasset:rubberduck and ![Other](asset:rubberducks)',
    });
  });

  it('refuses to replace an image with a data file', () => {
    expect(
      apply({
        type: 'replaceResource',
        resourceId: 'rubberduck',
        replacementId: 'HIVServices',
      }),
    ).toEqual({
      status: 'refused',
      refusal: {
        kind: 'resourceTypeMismatch',
        expected: 'image',
        found: 'network',
      },
    });
  });
});

describe('replaceProtocol', () => {
  it('is stale when the protocol has changed since', () => {
    expect(
      apply({
        type: 'replaceProtocol',
        base: 'revision-0',
        protocol: { ...protocol, name: 'Fixed' },
      }),
    ).toEqual({ status: 'refused', refusal: { kind: 'stale' } });
  });
});
