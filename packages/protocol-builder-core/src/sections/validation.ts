import { z } from 'zod';

// Per-section only. Cross-section invariants belong to the assembled document,
// which validateDraft and the publish gate check with the canonical validator.
import {
  CURRENT_SCHEMA_VERSION,
  CurrentProtocolSchema,
  EdgeDefinitionSchema,
  EgoDefinitionSchema,
  ExperimentsSchema,
  InterviewDefinitionSchema,
  LayoutDefinitionSchema,
  NodeDefinitionSchema,
  assetSchema,
  isEntityTypeId,
  isVariableId,
  type ProtocolObjectId,
  stageSchema,
  withEnclosingObjectIds,
} from '@codaco/protocol-validation';

import type { SectionDoc } from './apply.ts';
import { parseSectionId } from './taxonomy.ts';

/** @public */
export const SettingsSectionSchema = z.strictObject({
  name: CurrentProtocolSchema.shape.name,
  description: z.string().optional(),
  localization: CurrentProtocolSchema.shape.localization,
  experiments: ExperimentsSchema.optional(),
  interfaceText: CurrentProtocolSchema.shape.interfaceText,
  lastModified: z.string().datetime().optional(),
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
});

/** @public */
export const StageOrderSectionSchema = z.strictObject({
  stages: z
    .array(z.string().min(1))
    .refine((stages) => new Set(stages).size === stages.length, {
      message: 'stage order lists the same stage twice',
    }),
});

const AssetsSectionSchema = z.record(z.string(), assetSchema);

export type SectionIssue = {
  path: (string | number)[];
  message: string;
  /**
   * The id of the nearest object inside the section that holds the failing
   * value and has an id of its own (see `protocolObjectId`), so a host can
   * point at that object.
   */
  objectId?: ProtocolObjectId;
};

export type SectionValidationResult =
  | { success: true }
  | { success: false; issues: SectionIssue[] };

function schemaFor(id: string): z.ZodType {
  const ref = parseSectionId(id);
  switch (ref.kind) {
    case 'settings':
      return SettingsSectionSchema;
    case 'stageOrder':
      return StageOrderSectionSchema;
    case 'stage':
      return stageSchema;
    case 'codebookNode':
      return NodeDefinitionSchema;
    case 'codebookEdge':
      return EdgeDefinitionSchema;
    case 'codebookEgo':
      return EgoDefinitionSchema;
    case 'codebookInterview':
      return InterviewDefinitionSchema;
    case 'codebookLayout':
      return LayoutDefinitionSchema;
    case 'assets':
      return AssetsSectionSchema;
    default: {
      const unhandled: never = ref;
      throw new Error('Unhandled section kind', { cause: unhandled });
    }
  }
}

/**
 * A section schema's refusal of `doc` as section issues, each with the id of
 * the marked object it falls inside (see `withEnclosingObjectIds`).
 */
export function toSectionIssues(
  schema: z.ZodType,
  doc: unknown,
  issues: readonly z.core.$ZodIssue[],
): SectionIssue[] {
  return withEnclosingObjectIds(
    schema,
    doc,
    issues.map((issue): SectionIssue => ({
      path: issue.path.map((part) =>
        typeof part === 'symbol' ? String(part) : part,
      ),
      message: issue.message,
    })),
  );
}

export function validateSection(
  id: string,
  doc: SectionDoc,
): SectionValidationResult {
  const schema = schemaFor(id);
  const result = schema.safeParse(doc);
  if (result.success) return { success: true };
  return {
    success: false,
    issues: toSectionIssues(schema, doc, result.error.issues),
  };
}

/**
 * Everything wrong with a section document on its own: its schema, and for a
 * stage the id it carries. What a host reports when it refuses a write.
 */
export function sectionShapeIssues(
  id: string,
  doc: SectionDoc,
): SectionIssue[] {
  const result = validateSection(id, doc);
  const issues = result.success ? [] : [...result.issues];
  const ref = parseSectionId(id);
  if (ref.kind === 'stage') {
    const identity = validateStageSectionIdentity(ref.stageId, doc);
    if (!identity.success) issues.push(...identity.issues);
  }
  if (ref.kind === 'codebookNode' || ref.kind === 'codebookEdge') {
    const identity = validateEntityTypeSectionIdentity(ref.typeId);
    if (!identity.success) issues.push(...identity.issues);
  }
  if (ref.kind === 'codebookLayout') {
    const identity = validateLayoutSectionIdentity(ref.layoutId);
    if (!identity.success) issues.push(...identity.issues);
  }
  return issues;
}

function validateStageSectionIdentity(
  stageId: string,
  doc: SectionDoc,
): SectionValidationResult {
  if (doc.id !== stageId) {
    return {
      success: false,
      issues: [
        {
          path: ['id'],
          message: `stage document id ${String(doc.id)} does not match section id ${stageId}`,
        },
      ],
    };
  }
  return { success: true };
}

function validateEntityTypeSectionIdentity(
  typeId: string,
): SectionValidationResult {
  if (isEntityTypeId(typeId)) return { success: true };
  return {
    success: false,
    issues: [
      {
        path: [],
        message: `node or edge type id ${typeId} is not a UUID`,
      },
    ],
  };
}

function validateLayoutSectionIdentity(
  layoutId: string,
): SectionValidationResult {
  if (isVariableId(layoutId)) return { success: true };
  return {
    success: false,
    issues: [{ path: [], message: `layout id ${layoutId} is not a UUID` }],
  };
}
