'use client';

import { Fragment, type ReactNode, useState } from 'react';

import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { useOpenStageStore } from '@codaco/protocol-builder/stagePage/openStageStore';
import {
  type SectionAtRevision,
  useSection,
} from '@codaco/protocol-builder/state/hooks';

import { useProtocol } from '../_shell/ProtocolContext';

const contentOf = ({ revision }: SectionAtRevision) => revision.contentHash;

/**
 * The editor reads a stage once, when it opens. A person who only reads the
 * stage has to see what another person changes in it, so the editor starts
 * again each time the content of the stage changes. It does not while it has
 * changes of its own, because losing the right to edit must not lose them.
 */
export default function KeyedEditor({
  stageId,
  children,
}: Readonly<{ stageId: string; children: ReactNode }>) {
  const openStage = useOpenStageStore();
  const { lease, readOnly } = useProtocol();
  const content = useSection(sectionId({ kind: 'stage', stageId }), contentOf);
  const isReader = readOnly && lease.status !== 'connecting';
  const [wasReader, setWasReader] = useState(isReader);
  const [keepsChanges, setKeepsChanges] = useState(false);
  if (isReader !== wasReader) {
    setWasReader(isReader);
    setKeepsChanges(isReader && openStage.getSnapshot().dirty);
  }
  const key =
    isReader && !keepsChanges ? `${content}:${lease.status}` : 'editing';
  return <Fragment key={key}>{children}</Fragment>;
}
