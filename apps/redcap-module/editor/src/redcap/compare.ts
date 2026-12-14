import type { CurrentProtocol } from '@codaco/protocol-validation';

/*
 * REDCap's fields compared with the saved protocol, and REDCap's decision on
 * a Draft Mode submission predicted, with the same code and rules that the
 * removed Data dictionary page used (host/src/redcap/dictionaryMerge.ts).
 */
import {
  type DictionaryRow,
  dictionaryToCsv,
} from '../../../host/src/redcap/dictionary.ts';
import {
  type Approval,
  autoApproval,
  AUTO_PROD_CHANGES_RULES,
  type DictionaryDiff,
  diffDictionary,
  type FieldFacts,
  mergeDictionary,
  moduleDictionary,
} from '../../../host/src/redcap/dictionaryMerge.ts';
import { storageDesign } from '../../../host/src/redcap/selectedDesign.ts';
import type { Names } from './names.ts';
import { call } from './parentFrame.ts';

type CompareContext = {
  status: number;
  draftMode: number;
  live: DictionaryRow[];
  draft: DictionaryRow[] | null;
  withData: string[];
  withAnyRow: string[];
  storedValues: Record<string, string[]>;
  recordCount: number;
  redcapRecordCount: number;
  repeatingForms: Record<string, string>;
  policy: {
    autoProdChanges: string;
    checkIdentifiers: boolean;
    identifierKeywords: string[];
  };
};

export type Comparison = {
  /** REDCap's live fields against the protocol's. */
  live: DictionaryDiff;
  /** The draft against the protocol's fields (Draft Mode only). */
  draft: DictionaryDiff | null;
  /**
   * Production: what REDCap will decide when the draft (as it is, or as
   * the editor will write it) is submitted for review.
   */
  submission: {
    diff: DictionaryDiff;
    approval: Approval;
    /** The decision with the real record count, when REDCap's is out of date. */
    approvalWithRecordCount: Approval;
    recordCount: number;
    redcapRecordCount: number;
    rule: string;
  } | null;
  /** The whole next data dictionary (the draft's in Draft Mode), as CSV. */
  csv: string;
};

export type SavedProtocol = {
  protocol: CurrentProtocol | null;
  names: Names;
  projectFields: ReadonlySet<string>;
  host: string;
};

export async function compare(saved: SavedProtocol): Promise<Comparison> {
  const ctx = await call<CompareContext>('architect-compare');
  const { protocol, names, host, projectFields } = saved;
  if (!protocol) throw new Error('Nothing has been saved yet.');
  const generated = moduleDictionary(
    storageDesign,
    { ...protocol, name: protocol.name },
    host,
    names,
    projectFields,
  );
  const facts: FieldFacts = {
    withData: new Set(ctx.withData),
    withAnyRow: new Set(ctx.withAnyRow),
    storedValues: new Map(
      Object.entries(ctx.storedValues).map(([k, v]) => [k, new Set(v)]),
    ),
    recordCount: ctx.recordCount,
    redcapRecordCount: ctx.redcapRecordCount,
  };
  const nextLive = mergeDictionary(ctx.live, generated.rows, host);
  const nextDraft = ctx.draft
    ? mergeDictionary(ctx.draft, generated.rows, host)
    : null;
  const inProduction = ctx.status === 1;
  let submission: Comparison['submission'] = null;
  if (inProduction) {
    // REDCap judges a submission against the live dictionary.
    const next = nextDraft ?? nextLive;
    const diff = diffDictionary(ctx.live, next, facts);
    const real = { ...facts, redcapRecordCount: ctx.recordCount };
    submission = {
      diff,
      approval: autoApproval(diff, facts, ctx.policy),
      approvalWithRecordCount: autoApproval(
        diffDictionary(ctx.live, next, real),
        real,
        ctx.policy,
      ),
      recordCount: ctx.recordCount,
      redcapRecordCount: ctx.redcapRecordCount,
      rule: AUTO_PROD_CHANGES_RULES[ctx.policy.autoProdChanges] ?? '',
    };
  }
  return {
    live: diffDictionary(ctx.live, nextLive, facts),
    draft:
      ctx.draft && nextDraft
        ? diffDictionary(ctx.draft, nextDraft, facts)
        : null,
    submission,
    csv: dictionaryToCsv(nextDraft ?? nextLive),
  };
}

export async function downloadDictionary(saved: SavedProtocol, title: string) {
  const { csv } = await compare(saved);
  const date = new Date().toISOString().slice(0, 10);
  const name = `${title.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')}_DataDictionary_${date}.csv`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
