// Properties of the apply engine and the reference checks, over hundreds of
// generated documents, command batches and stage lists.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  applyCommand,
  applyCommands,
  ApplyError,
  canonicalize,
  type Command,
  contentHash,
  type SectionDoc,
} from '../apply.ts';
import { assembledProtocol, layoutReferences } from '../references.ts';
import { sectionId } from '../taxonomy.ts';

const jsonValue = fc.jsonValue({ maxDepth: 3 });
const key = fc.constantFrom('label', 'note', 'prompts', 'items', 'meta');
const command: fc.Arbitrary<Command> = fc.oneof(
  fc.record({ op: fc.constant('set' as const), key, value: jsonValue }),
  fc.record({ op: fc.constant('unset' as const), key }),
  fc.record({
    op: fc.constant('insertItem' as const),
    key: fc.constantFrom('prompts', 'items'),
    index: fc.nat({ max: 5 }),
    item: jsonValue,
  }),
  fc.record({
    op: fc.constant('removeItem' as const),
    key: fc.constantFrom('prompts', 'items'),
    index: fc.nat({ max: 5 }),
  }),
  fc.record({
    op: fc.constant('moveItem' as const),
    key: fc.constantFrom('prompts', 'items'),
    from: fc.nat({ max: 5 }),
    to: fc.nat({ max: 5 }),
  }),
);

const baseDoc: fc.Arbitrary<SectionDoc> = fc.record({
  label: fc.string(),
  prompts: fc.array(jsonValue, { maxLength: 4 }),
  items: fc.array(jsonValue, { maxLength: 4 }),
});

/** Apply a batch, treating out-of-range list ops as skipped (client would
 * never generate them against its own state; here we filter as we go). */
function applyLenient(
  doc: SectionDoc,
  commands: Command[],
): { doc: SectionDoc; applied: Command[] } {
  const applied: Command[] = [];
  for (const c of commands) {
    try {
      doc = applyCommand(doc, c);
      applied.push(c);
    } catch (err) {
      if (!(err instanceof ApplyError)) throw err;
    }
  }
  return { doc, applied };
}

const LAYOUT = crypto.randomUUID();
const OTHER_LAYOUT = crypto.randomUUID();
const PERSON = crypto.randomUUID();

/** A stage that stores or shows positions in one layout, or in none. */
const layoutStage = (
  kind: 'Sociogram' | 'NetworkComposer' | 'Narrative',
  layout: string,
): SectionDoc => {
  const base = {
    id: crypto.randomUUID(),
    label: { en: kind },
  };
  if (kind === 'NetworkComposer') {
    // A Network Composer names its node types in its node entries.
    return {
      ...base,
      type: kind,
      nodes: [
        {
          id: crypto.randomUUID(),
          subject: { entity: 'node', type: PERSON },
          label: { en: 'Add a person' },
          quickAdd: crypto.randomUUID(),
        },
      ],
      background: { concentricCircles: 4 },
      layout,
    };
  }
  const withSubject = {
    ...base,
    subject: { entity: 'node', types: [PERSON] },
  };
  if (kind === 'Narrative') {
    return {
      ...withSubject,
      type: kind,
      presets: [{ id: crypto.randomUUID(), label: { en: 'Seats' }, layout }],
    };
  }
  return { ...withSubject, type: kind, layout };
};

describe('layout deletion properties (pure)', () => {
  it('refuses deleting a layout a stage references', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            kind: fc.constantFrom(
              'Sociogram' as const,
              'NetworkComposer' as const,
              'Narrative' as const,
            ),
            namesIt: fc.boolean(),
          }),
          { minLength: 1, maxLength: 6 },
        ),
        (stages) => {
          const built = stages.map(({ kind, namesIt }) =>
            layoutStage(kind, namesIt ? LAYOUT : OTHER_LAYOUT),
          );
          const documents: Record<string, SectionDoc> = {
            [sectionId({ kind: 'settings' })]: {},
            [sectionId({ kind: 'stageOrder' })]: {
              stages: built.map(({ id }) => id),
            },
            [sectionId({ kind: 'codebookNode', typeId: PERSON })]: {
              name: 'Person',
              color: 'node-color-seq-1',
              shape: { default: 'circle' },
            },
            ...Object.fromEntries(
              built.map((stage) => [
                sectionId({ kind: 'stage', stageId: String(stage.id) }),
                stage,
              ]),
            ),
          };

          const refusing = layoutReferences(
            assembledProtocol(documents),
            LAYOUT,
          ).stages.map((reference) => reference.sectionId);

          expect(refusing.toSorted()).toEqual(
            built
              .filter((_, at) => stages[at]?.namesIt === true)
              .map(({ id }) =>
                sectionId({ kind: 'stage', stageId: String(id) }),
              )
              .toSorted(),
          );
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe('apply engine properties (pure, 300 cases each)', () => {
  it('is deterministic: same commands, same hash', () => {
    fc.assert(
      fc.property(
        baseDoc,
        fc.array(command, { maxLength: 20 }),
        (doc, cmds) => {
          const { doc: a, applied } = applyLenient(doc, cmds);
          const b = applyCommands(doc, applied);
          expect(contentHash(a)).toBe(contentHash(b));
        },
      ),
      { numRuns: 300 },
    );
  });

  it('never mutates its input document', () => {
    fc.assert(
      fc.property(
        baseDoc,
        fc.array(command, { maxLength: 10 }),
        (doc, cmds) => {
          const before = canonicalize(doc);
          applyLenient(doc, cmds);
          expect(canonicalize(doc)).toBe(before);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('hashes are insensitive to object key order', () => {
    fc.assert(
      fc.property(baseDoc, (doc) => {
        const reversed = Object.fromEntries(Object.entries(doc).toReversed());
        expect(contentHash(reversed)).toBe(contentHash(doc));
      }),
      { numRuns: 300 },
    );
  });
});
