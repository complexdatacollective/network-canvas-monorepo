// What editing, publishing and the clean-up of stored files have to leave
// true, judged from readings of a deployment: its protocol versions, its
// interviews, the files that its rows name, and the objects in its storage.
//
// Pure and free of Playwright and Docker, so each oracle is exercised on
// synthetic readings in
// `scripts/release-test/fresco-release-test-lane-contracts.test.mjs` and shown
// failing there on readings that break the behaviour it guards. The lane
// (editing-lane.mjs) takes the readings.
//
// A reading is `{ versions: [{ id, lineageId, versionNumber, name, hash,
// schemaVersion, liveSince, stages, codebook }], interviews: [{ id,
// protocolId, currentStep, network, stageMetadata }], usedKeys: [key],
// dueKeys: [key], storedKeys: [key] }`. A version that was stored before
// versions existed reads as version 1 of its own lineage. `usedKeys` are the
// files of the resources and the original files that a row names, `dueKeys` the
// files whose time to be deleted has passed, and `storedKeys` the objects in
// the bucket. Every JSON value is as Postgres prints its jsonb, which has one
// order of keys, so equal values have equal text.

const text = (value) => JSON.stringify(value ?? null);

/** What a published version is. Only `liveSince` may change afterwards. */
const VERSION_FIELDS = [
  'lineageId',
  'versionNumber',
  'name',
  'hash',
  'schemaVersion',
  'stages',
  'codebook',
];

const INTERVIEW_FIELDS = [
  'protocolId',
  'currentStep',
  'network',
  'stageMetadata',
];

const changedFields = (fields, was, now) =>
  fields.filter((field) => text(was[field]) !== text(now[field]));

/** The version of a lineage that new interviews use. */
export const liveVersion = (reading, lineageId) =>
  reading.versions
    .filter((version) => version.lineageId === lineageId)
    .toSorted((a, b) => (a.liveSince < b.liveSince ? 1 : -1))[0];

/**
 * Between the two readings, one version was published: `version` of
 * `lineageId`. It is live, and it differs from the version before it. Every
 * version that existed before is stored exactly as it was, and so is every
 * interview, still on the version that it started with.
 */
export function publishedVersionProblems(
  before,
  after,
  { lineageId, version },
) {
  const problems = [];
  const afterById = new Map(after.versions.map((v) => [v.id, v]));
  for (const was of before.versions) {
    const who = `version ${was.versionNumber} of "${was.name}"`;
    const now = afterById.get(was.id);
    if (!now) problems.push(`${who} is no longer stored`);
    else
      for (const field of changedFields(VERSION_FIELDS, was, now))
        problems.push(
          `${who}: its ${field} changed when a draft was published`,
        );
  }

  const beforeIds = new Set(before.versions.map(({ id }) => id));
  const added = after.versions.filter(({ id }) => !beforeIds.has(id));
  const published = added.find(
    (v) => v.lineageId === lineageId && v.versionNumber === version,
  );
  if (!published)
    problems.push(`version ${version} of ${lineageId} was not stored`);
  else {
    if (liveVersion(after, lineageId).id !== published.id)
      problems.push(`version ${version} of ${lineageId} is not live`);
    const previous = before.versions.find(
      (v) => v.lineageId === lineageId && v.versionNumber === version - 1,
    );
    if (version > 1 && !previous)
      problems.push(`version ${version - 1} of ${lineageId} never existed`);
    if (previous && text(previous.stages) === text(published.stages))
      problems.push(
        `version ${version} of ${lineageId} has the stages of version ${version - 1}, so the edit was lost`,
      );
  }
  for (const other of added)
    if (other !== published)
      problems.push(
        `version ${other.versionNumber} of "${other.name}" was stored as well`,
      );

  const interviewsAfter = new Map(after.interviews.map((i) => [i.id, i]));
  for (const was of before.interviews) {
    const now = interviewsAfter.get(was.id);
    if (!now) problems.push(`interview ${was.id} is no longer stored`);
    else
      for (const field of changedFields(INTERVIEW_FIELDS, was, now))
        problems.push(
          `interview ${was.id}: its ${field} changed when a draft was published`,
        );
  }
  return problems;
}

/** The interview is recorded against this version of this protocol. */
export function interviewVersionProblems(
  reading,
  { interviewId, lineageId, version },
) {
  const interview = reading.interviews.find(({ id }) => id === interviewId);
  if (!interview) return [`interview ${interviewId} is not stored`];
  const used = reading.versions.find(({ id }) => id === interview.protocolId);
  if (!used)
    return [
      `interview ${interviewId} names the protocol ${interview.protocolId}, which is not stored`,
    ];
  return used.lineageId === lineageId && used.versionNumber === version
    ? []
    : [
        `interview ${interviewId} is on version ${used.versionNumber} of ${used.lineageId}; expected version ${version} of ${lineageId}`,
      ];
}

/** Every file that a row names is in storage, and at least one row names one. */
export function missingFileProblems(reading) {
  const stored = new Set(reading.storedKeys);
  if (reading.usedKeys.length === 0)
    return ['no protocol or draft uses a file, so nothing was tested'];
  return reading.usedKeys
    .filter((key) => !stored.has(key))
    .map((key) => `the file ${key} is in use and is not in storage`);
}

/**
 * What the start-up clean-up did between the two readings: it deleted the file
 * `unused` and its row, and no other object. `used` is a file that something
 * uses although a row says that it is due, so a clean-up that trusted the row
 * alone would delete it. Both have to have been there and due beforehand, or
 * the clean-up was not tested.
 */
export function sweepProblems(before, after, { unused, used }) {
  const problems = [];
  for (const [key, what] of [
    [unused, 'the unused file'],
    [used, 'the file in use'],
  ]) {
    if (!before.storedKeys.includes(key))
      problems.push(`${what} ${key} was not in storage before the start`);
    if (!before.dueKeys.includes(key))
      problems.push(`${what} ${key} was not due before the start`);
  }
  if (before.usedKeys.includes(unused))
    problems.push(`${unused} was in use before the start`);
  if (!before.usedKeys.includes(used))
    problems.push(`${used} was not in use before the start`);

  if (after.storedKeys.includes(unused))
    problems.push(`the unused file ${unused} is still in storage`);
  if (after.dueKeys.includes(unused))
    problems.push(`the unused file ${unused} is still listed as due`);
  const kept = new Set(after.storedKeys);
  for (const key of before.storedKeys)
    if (key !== unused && !kept.has(key))
      problems.push(
        `${before.usedKeys.includes(key) ? 'a file in use' : 'a file that was not due'} was deleted: ${key}`,
      );
  if (text(before.usedKeys.toSorted()) !== text(after.usedKeys.toSorted()))
    problems.push('the files that the protocols and drafts name changed');
  return [...problems, ...missingFileProblems(after)];
}
