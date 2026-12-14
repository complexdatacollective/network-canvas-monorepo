import { useEffect, useState } from 'react';

import { getValue } from '@codaco/fresco-ui/form/utils/objectPath';
import isUnanswered from '@codaco/fresco-ui/form/validation/utils/isUnanswered';
import type { ProtocolReading } from '@codaco/protocol-builder/state/protocolContext';
import {
  CurrentProtocolSchema,
  type ProtocolObjectId,
  validateProtocol,
  withEnclosingObjectIds,
} from '@codaco/protocol-validation';
import { assembleProtocolSections } from '@codaco/studio-sync/protocol-document';

export type ValidationIssue =
  | Readonly<{
      kind: 'schema';
      path: readonly (string | number)[];
      code: string;
      message: string;
      absent: boolean;
      objectId?: ProtocolObjectId;
    }>
  | Readonly<{
      kind: 'release';
      path: readonly (string | number)[];
      message: string;
      objectId?: ProtocolObjectId;
    }>
  | Readonly<{ kind: 'unassembled'; path: readonly [] }>;

export type ProtocolValidation =
  | Readonly<{
      status: 'pending' | 'unreadable' | 'valid';
      issues: readonly [];
    }>
  | Readonly<{ status: 'invalid'; issues: readonly ValidationIssue[] }>;

const PENDING: ProtocolValidation = { status: 'pending', issues: [] };
const UNREADABLE: ProtocolValidation = { status: 'unreadable', issues: [] };

export async function checkProtocol(
  protocol: Record<string, unknown>,
): Promise<ProtocolValidation> {
  const result = await CurrentProtocolSchema.safeParseAsync(protocol);
  if (result.success) {
    const release = await validateProtocol(protocol);
    if (release.success) return { status: 'valid', issues: [] };
    return {
      status: 'invalid',
      issues: withEnclosingObjectIds(
        CurrentProtocolSchema,
        protocol,
        release.error.issues.map((issue) => ({
          kind: 'release' as const,
          path: issue.path,
          message: issue.message,
        })),
      ),
    };
  }
  return {
    status: 'invalid',
    issues: withEnclosingObjectIds(
      CurrentProtocolSchema,
      protocol,
      result.error.issues.map((issue) => {
        const path = issue.path.map((segment) =>
          typeof segment === 'symbol' ? String(segment) : segment,
        );
        return {
          kind: 'schema' as const,
          path,
          code: issue.code,
          message: issue.message,
          absent: path.length > 0 && isUnanswered(getValue(protocol, path)),
        };
      }),
    ),
  };
}

export function useProtocolValidation(
  reading: ProtocolReading,
): ProtocolValidation {
  const [checked, setChecked] = useState<
    { reading: ProtocolReading; validation: ProtocolValidation } | undefined
  >();

  useEffect(() => {
    if (reading.status !== 'read') return undefined;
    let active = true;
    const settle = (validation: ProtocolValidation) => {
      if (active) setChecked({ reading, validation });
    };
    void (async () => {
      try {
        settle(await checkProtocol(assembleProtocolSections(reading.sections)));
      } catch {
        settle({
          status: 'invalid',
          issues: [{ kind: 'unassembled', path: [] }],
        });
      }
    })();
    return () => {
      active = false;
    };
  }, [reading]);

  if (reading.status === 'unreadable') return UNREADABLE;
  if (reading.status !== 'read' || checked?.reading !== reading) return PENDING;
  return checked.validation;
}
