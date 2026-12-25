'use client';

import { Fragment, type ReactNode, useState } from 'react';

import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  type SectionAtRevision,
  useSection,
} from '@codaco/protocol-builder/state/hooks';

import { useProtocol } from '../_shell/ProtocolContext';

const contentOf = ({ revision }: SectionAtRevision) => revision.contentHash;

/**
 * The editor reads a stage once, when it opens. For a person who only reads
 * the stage, it starts again each time another person changes the content. It
 * does not while it keeps changes, because that must not lose them.
 */
export default function KeyedEditor({
  stageId,
  keepsChanges,
  children,
}: Readonly<{ stageId: string; keepsChanges: boolean; children: ReactNode }>) {
  const { status } = useProtocol().lease;
  const content = useSection(sectionId({ kind: 'stage', stageId }), contentOf);
  const [key, setKey] = useState(content);
  if (key !== content && !keepsChanges && status !== 'editing') {
    setKey(content);
  }
  return <Fragment key={key}>{children}</Fragment>;
}
