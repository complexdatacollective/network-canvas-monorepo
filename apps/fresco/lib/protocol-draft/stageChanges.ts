import { z } from 'zod/mini';

/** A change to one stage that participants see after an upgrade to schema 9. */
export type StageChange =
  /** The introduction becomes an Information stage before the stage. */
  | { kind: 'introduction'; stage: string }
  /** The stage becomes one stage for each layout that its prompts use. */
  | { kind: 'layouts'; stage: string; count: number }
  /** The interface of the stage was redesigned. */
  | { kind: 'familyPedigree'; stage: string };

const legacyStage = z.object({ type: z.string(), label: z.string() });
const withIntroduction = z.object({ introductionPanel: z.looseObject({}) });
const withLayouts = z.object({
  prompts: z.array(
    z.object({
      layout: z.optional(z.object({ layoutVariable: z.optional(z.string()) })),
    }),
  ),
});

/** Consecutive prompts with the same layout stay together in one stage. */
const layoutCount = (stage: unknown) => {
  const prompts = withLayouts.safeParse(stage).data?.prompts ?? [];
  // A prompt that names no layout stays with the prompt before it.
  const layouts = prompts.flatMap(({ layout }) => layout?.layoutVariable ?? []);
  return layouts.filter((layout, index) => layout !== layouts[index - 1])
    .length;
};

const changesOf = (stage: unknown): StageChange[] => {
  const { type, label } = legacyStage.parse(stage);
  const changes: StageChange[] = [];
  // An Ego Form keeps its introduction, at the top of its form.
  if (type !== 'EgoForm' && withIntroduction.safeParse(stage).success) {
    changes.push({ kind: 'introduction', stage: label });
  }
  if (type === 'FamilyPedigree') {
    changes.push({ kind: 'familyPedigree', stage: label });
  }
  const count = type === 'Sociogram' ? layoutCount(stage) : 0;
  if (count > 1) changes.push({ kind: 'layouts', stage: label, count });
  return changes;
};

/**
 * The changes that the migration makes to the stages of this protocol, for a
 * person to read. The notes of the migration describe the others.
 */
export const stageChanges = ({
  schemaVersion,
  stages,
}: Readonly<{
  schemaVersion: number;
  stages: readonly unknown[];
}>): StageChange[] => (schemaVersion === 8 ? stages.flatMap(changesOf) : []);
