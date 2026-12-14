import { AlertTriangle, Check, Database } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useState } from 'react';

import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { COLUMN_LABELS } from '../../../host/src/redcap/dictionaryMerge.ts';
import type { Status, SyncInfo } from './actions.ts';
import {
  type Comparison,
  compare,
  downloadDictionary,
  type SavedProtocol,
} from './compare.ts';
import { parentHost, type ModuleContext } from './parentFrame.ts';
import { statusChip } from './statusChip.ts';

export const time = (at?: string | null) => (at ? at.slice(11, 16) : '');
const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

type RedcapPage = keyof ModuleContext['urls'];

function RedcapLink({ to, children }: { to: RedcapPage; children: ReactNode }) {
  return (
    <a
      href={parentHost().ctx.urls[to]}
      target="_parent"
      className="text-link focusable font-semibold underline"
      onClick={(e) => {
        e.preventDefault();
        window.parent.location.href = parentHost().ctx.urls[to];
      }}
    >
      {children}
    </a>
  );
}

function Names({ names, max = 5 }: { names: readonly string[]; max?: number }) {
  if (names.length === 0) return null;
  return (
    <>
      {' '}
      (
      {names.slice(0, max).map((n, i) => (
        <span key={n}>
          {i > 0 && ', '}
          <code className="text-xs" dir="ltr">
            {n}
          </code>
        </span>
      ))}
      {names.length > max && `, and ${names.length - max} more`})
    </>
  );
}

function Counts({ sync }: { sync: SyncInfo }) {
  const added = sync.added ?? [];
  const changed = (sync.changed ?? []).map((c) => c.field);
  const removed = sync.removed ?? [];
  if (!added.length && !changed.length && !removed.length)
    return <>no fields were added, changed or removed</>;
  return (
    <>
      {added.length > 0 && (
        <span>
          {plural(added.length, 'field added', 'fields added')}
          <Names names={added} />
          {(changed.length > 0 || removed.length > 0) && '; '}
        </span>
      )}
      {changed.length > 0 && (
        <span>
          {plural(changed.length, 'field changed', 'fields changed')}
          <Names names={changed} />
          {removed.length > 0 && '; '}
        </span>
      )}
      {removed.length > 0 && (
        <span>
          {plural(removed.length, 'field removed', 'fields removed')}
          <Names names={removed} />
        </span>
      )}
    </>
  );
}

function Section({
  title,
  children,
  tone,
}: {
  title: string;
  children: ReactNode;
  tone?: 'warning' | 'destructive' | 'success';
}) {
  return (
    <section
      className={cx(
        'flex flex-col gap-1.5 border-t border-current/10 pt-3',
        tone === 'warning' && 'text-warning',
        tone === 'destructive' && 'text-destructive',
      )}
    >
      <h3 className="text-sm font-bold">{title}</h3>
      <div className="text-text flex flex-col gap-1.5 text-sm">{children}</div>
    </section>
  );
}

function StatusText({ s }: { s: Status }) {
  if (s.projectStatus === 0)
    return (
      <p>
        The project is in development. Each change that you save changes
        REDCap&apos;s fields at once, and interviews always use the latest saved
        version of the protocol.
      </p>
    );
  if (s.projectStatus === 1 && s.draftMode === 0)
    return s.pending ? (
      <p>
        The project is in production, and Draft Mode is off. Your changes are
        saved, but REDCap&apos;s fields have not been changed yet. REDCap
        changes the fields of a project in production only through Draft Mode.
      </p>
    ) : (
      <p>
        The project is in production. When a change to the protocol needs new or
        changed fields, the protocol editor makes the change in Draft Mode, and
        it takes effect when REDCap approves it.
      </p>
    );
  if (s.projectStatus === 1 && s.draftMode === 1)
    return s.draftWrites ? (
      <p>
        The project is in production, and Draft Mode is on. The protocol editor
        writes your changes into the draft. When you are ready, submit the draft
        for review on the <RedcapLink to="designer">Online Designer</RedcapLink>{' '}
        page.
      </p>
    ) : (
      <p>
        The project is in production, and Draft Mode is on. On this REDCap
        server, the protocol editor is not allowed to write into drafts.
        Download the data dictionary below, upload it on{' '}
        <RedcapLink to="dictionaryUpload">
          REDCap&apos;s Data Dictionary page
        </RedcapLink>
        , and then submit the draft for review on the{' '}
        <RedcapLink to="designer">Online Designer</RedcapLink> page.
      </p>
    );
  if (s.projectStatus === 1 && s.draftMode === 2)
    return (
      <p>
        The drafted changes have been submitted and are waiting for an
        administrator to review them. REDCap does not allow further changes to
        the fields until the review is finished. Your changes are saved, and the
        protocol editor writes them into a new draft afterwards.
      </p>
    );
  return (
    <p>
      The project is in Analysis/Cleanup status, so its fields cannot be
      changed.
    </p>
  );
}

function LastChange({ s }: { s: Status }) {
  const sync = s.sync;
  if (!sync)
    return <p>The protocol editor has not changed REDCap&apos;s fields yet.</p>;
  const at = time(sync.at);
  const rights =
    sync.rightsSet && sync.rightsSet.length > 0 ? (
      <p>
        Users and roles were given the same rights to the new instruments
        <Names names={sync.rightsSet} /> as they have to the &quot;
        {s.hostInstrument}&quot; instrument.
      </p>
    ) : null;
  switch (sync.outcome) {
    case 'applied':
      return (
        <>
          <p>
            At {at}, REDCap&apos;s fields were changed in {sync.ms} ms:{' '}
            <Counts sync={sync} />.
          </p>
          {rights}
        </>
      );
    case 'drafted':
      return sync.byResearcher ? (
        <p>
          At {at}, the draft matched the protocol (the data dictionary was
          uploaded on REDCap&apos;s Data Dictionary page).
        </p>
      ) : (
        <>
          <p>
            At {at}, the changes were written into the draft in {sync.ms} ms:{' '}
            <Counts sync={sync} />.{' '}
            {s.draftMode === 0 && s.fieldProblems.length === 0
              ? 'REDCap has approved the draft, so these fields are now live.'
              : 'They take effect when REDCap approves the draft.'}
          </p>
          {s.draftMode === 1 && (
            <p>
              <RedcapLink to="modifications">
                REDCap&apos;s summary of the drafted changes
              </RedcapLink>
            </p>
          )}
          {rights}
        </>
      );
    case 'held':
      return (
        <p>
          Waiting for Draft Mode: <Counts sync={sync} />.
        </p>
      );
    case 'manual':
      return (
        <p>
          Waiting for the data dictionary to be uploaded into the draft:{' '}
          <Counts sync={sync} />.
        </p>
      );
    case 'refused':
      return (
        <p>
          Waiting until the review is finished: <Counts sync={sync} />.
        </p>
      );
    case 'error':
    default:
      return (
        <p className="text-destructive">
          REDCap&apos;s fields could not be changed: {sync.error}
        </p>
      );
  }
}

function DiffSummary({
  diff,
  match,
}: {
  diff: Comparison['live'];
  match: string;
}) {
  if (diff.unchanged)
    return (
      <p className="flex items-center gap-1.5">
        <Check className="text-success size-4 shrink-0" aria-hidden />
        {match}
      </p>
    );
  return (
    <ul className="list-disc ps-5">
      {diff.newForms.length > 0 && (
        <li>
          {plural(diff.newForms.length, 'new instrument', 'new instruments')}
          <Names names={diff.newForms} />
        </li>
      )}
      {diff.newFields.length > 0 && (
        <li>
          {plural(diff.newFields.length, 'new field', 'new fields')}
          <Names names={diff.newFields.map((f) => f.field_name)} />
        </li>
      )}
      {diff.changedFields.map((c) => (
        <li key={c.field}>
          <code className="text-xs" dir="ltr">
            {c.field}
          </code>{' '}
          changes:{' '}
          {c.columns.map((col) => COLUMN_LABELS[col] ?? col).join(', ')}.
          {c.critical.length > 0 && (
            <span className="text-destructive font-semibold">
              {' '}
              Critical: {c.critical.join(' ')}
            </span>
          )}
          {c.notes.length > 0 && <span> {c.notes.join(' ')}</span>}
        </li>
      ))}
      {diff.deletedFields.length > 0 && (
        <li>
          {plural(diff.deletedFields.length, 'deleted field', 'deleted fields')}
          <Names names={diff.deletedFields.map((d) => d.field)} />
          {diff.deletedFields.some((d) => d.hasData) &&
            '. Some of them have data.'}
        </li>
      )}
    </ul>
  );
}

function Prediction({ c }: { c: NonNullable<Comparison['submission']> }) {
  if (c.diff.unchanged) return null;
  const { approval, approvalWithRecordCount: real } = c;
  const outOfDate = c.recordCount !== c.redcapRecordCount;
  const differs = approval.automatic !== real.automatic;
  return (
    <Section
      title="When the draft is submitted"
      tone={approval.automatic && real.automatic ? 'success' : 'warning'}
    >
      <p
        className="font-semibold"
        data-nc="approval"
        data-automatic={String(approval.automatic)}
      >
        {approval.automatic
          ? 'REDCap will approve these changes automatically.'
          : 'An administrator will have to approve these changes before REDCap applies them.'}
      </p>
      {approval.reasons.length > 0 && (
        <ul className="list-disc ps-5">
          {approval.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
      <p className="text-xs opacity-80">
        The rule on this REDCap server: {c.rule}
      </p>
      {outOfDate && (
        <div
          className={cx(
            'rounded border p-2',
            differs ? 'border-destructive' : 'border-warning',
          )}
          data-nc="record-count"
        >
          <p className="font-semibold">
            REDCap&apos;s stored record count for this project is{' '}
            {c.redcapRecordCount}, but the project has{' '}
            {plural(c.recordCount, 'record', 'records')}.
          </p>
          <p>
            REDCap uses its stored count when it decides whether to approve
            changes automatically.{' '}
            {differs
              ? approval.automatic
                ? 'With the stored count, REDCap will approve these changes automatically, although they need an administrator for a project that has records.'
                : 'With the stored count, REDCap will send these changes to an administrator, although it would approve them automatically with the correct count.'
              : 'For these changes, the count does not affect the decision.'}
          </p>
          <p>
            To correct the count before you submit the changes, open{' '}
            <RedcapLink to="setup">Project Setup</RedcapLink>, select the
            &quot;Other Functionality&quot; tab, and select &quot;Clear all
            record &amp; page caches&quot;. REDCap then counts the records
            again.
          </p>
        </div>
      )}
    </Section>
  );
}

function Interviews({
  st,
  publishing,
  publishNote,
  onPublish,
}: {
  st: Status;
  publishing: boolean;
  publishNote: string;
  onPublish: () => void;
}) {
  const pub = st.published;
  return (
    <Section title="Interviews">
      <p>
        {pub
          ? `Interviews use version ${pub.version}, published at ${time(pub.at)}${pub.auto ? ' automatically' : ''}.`
          : 'No version has been published for interviews yet.'}{' '}
        {pub && !st.upToDate && 'The latest changes are not published yet.'}
      </p>
      {!st.canPublish && st.publishBlocked && (
        <p className="text-warning">{st.publishBlocked}</p>
      )}
      {st.publishError && st.publishError.revision === st.revision && (
        <p className="text-destructive">
          Publishing failed: {st.publishError.error}
        </p>
      )}
      {publishNote && (
        <p className="text-destructive">Not published: {publishNote}</p>
      )}
      {st.projectStatus !== 0 && st.canPublish && !st.upToDate && (
        <div>
          <Button
            size="sm"
            color="success"
            disabled={publishing}
            onClick={onPublish}
          >
            {publishing ? 'Publishing…' : 'Publish'}
          </Button>
        </div>
      )}
    </Section>
  );
}

const fieldProblems = (st: Status) =>
  st.fieldProblems.length > 0 &&
  st.saved !== null &&
  !st.pending &&
  (st.projectStatus === 0 || st.draftMode === 0);

export type StatusDetailsProps = Readonly<{
  status: Status | null;
  saved: () => SavedProtocol;
  publishing: boolean;
  publishNote: string;
  onPublish: () => void;
  onEnterDraftMode: () => Promise<void>;
}>;

function Details({
  status: st,
  saved,
  publishing,
  publishNote,
  onPublish,
  onEnterDraftMode,
}: StatusDetailsProps) {
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [compareError, setCompareError] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const key = st
    ? `${st.revision}|${st.projectStatus}|${st.draftMode}|${st.sync?.at ?? ''}|${st.pending}`
    : '';
  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    const load = async () => {
      try {
        const c = await compare(saved());
        if (cancelled) return;
        setComparison(c);
        setCompareError('');
      } catch (error) {
        if (!cancelled)
          setCompareError(
            error instanceof Error ? error.message : String(error),
          );
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [key, saved]);
  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setActionError('');
    try {
      await action();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }, []);
  if (!st) return <p>Loading…</p>;
  const production = st.projectStatus === 1;
  const manual = production && st.draftMode === 1 && !st.draftWrites;
  return (
    <div className="flex flex-col gap-3" data-nc="redcap-details">
      <div className="flex flex-col gap-2 text-sm">
        <StatusText s={st} />
        {production && st.draftMode === 0 && st.pending && (
          <div>
            {st.draftWrites ? (
              <Button
                size="sm"
                color="warning"
                disabled={busy}
                data-nc-action="enter-draft"
                onClick={() => void run(onEnterDraftMode)}
              >
                Enter Draft Mode and write the changes
              </Button>
            ) : (
              <p>
                On this REDCap server, the protocol editor is not allowed to
                write into drafts. Enter Draft Mode on the{' '}
                <RedcapLink to="designer">Online Designer</RedcapLink> page,
                then download the data dictionary here and upload it on{' '}
                <RedcapLink to="dictionaryUpload">
                  REDCap&apos;s Data Dictionary page
                </RedcapLink>
                .
              </p>
            )}
          </div>
        )}
        {actionError && (
          <p className="text-destructive" role="alert">
            {actionError}
          </p>
        )}
      </div>
      {st.hostFirst && (
        <Section
          title="The interview is on the first instrument"
          tone="destructive"
        >
          <p>
            The interview is on &quot;{st.hostInstrument}&quot;, the first
            instrument of the project. A public survey link opens the first
            instrument before REDCap has saved the record, and the interview
            cannot start without a saved record. Move another instrument before
            it on the <RedcapLink to="designer">Online Designer</RedcapLink>{' '}
            page, or choose another instrument in the module&apos;s settings.
          </p>
        </Section>
      )}
      <Section title="Last change to REDCap's fields">
        <LastChange s={st} />
      </Section>
      {fieldProblems(st) && (
        <Section
          title="REDCap's live fields do not match the protocol"
          tone="warning"
        >
          <ul className="list-disc ps-5" data-nc="field-problems">
            {st.fieldProblems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="REDCap's fields and the protocol">
        {compareError && (
          <p className="text-destructive">
            The comparison could not be made: {compareError}
          </p>
        )}
        {!comparison && !compareError && <p>Comparing…</p>}
        {comparison && (
          <>
            <p className="font-semibold">Live fields</p>
            <DiffSummary
              diff={comparison.live}
              match="REDCap's live fields match the protocol."
            />
            {comparison.draft && (
              <>
                <p className="font-semibold">The draft</p>
                <DiffSummary
                  diff={comparison.draft}
                  match="The draft matches the protocol."
                />
              </>
            )}
          </>
        )}
        {st.repeatingMissing.length > 0 && (
          <p className="text-warning">
            These instruments are not repeating yet:
            <Names names={st.repeatingMissing} />. The protocol editor makes
            them repeating when they exist among the live fields.
          </p>
        )}
      </Section>
      {comparison?.submission && st.draftMode !== 2 && (
        <Prediction c={comparison.submission} />
      )}
      {(manual || (production && !st.draftWrites)) && (
        <Section title="Data dictionary">
          <p>
            The project&apos;s data dictionary with the protocol&apos;s fields
            {st.draftMode === 1 ? ', based on the draft' : ''}. Upload it on
            REDCap&apos;s Data Dictionary page while Draft Mode is on.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              data-nc-action="download-dictionary"
              disabled={busy}
              onClick={() =>
                void run(() =>
                  downloadDictionary(saved(), parentHost().ctx.title),
                )
              }
            >
              Download the data dictionary (CSV)
            </Button>
            <RedcapLink to="dictionaryUpload">
              Open REDCap&apos;s Data Dictionary page
            </RedcapLink>
          </div>
        </Section>
      )}
      <Interviews
        st={st}
        publishing={publishing}
        publishNote={publishNote}
        onPublish={onPublish}
      />
      <Section title="In REDCap">
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          <RedcapLink to="designer">Online Designer</RedcapLink>
          <RedcapLink to="codebook">Codebook</RedcapLink>
          <RedcapLink to="userRights">User Rights</RedcapLink>
          <RedcapLink to="setup">Project Setup</RedcapLink>
          <RedcapLink to="home">Project home</RedcapLink>
        </p>
      </Section>
    </div>
  );
}

function needsAttention(st: Status) {
  return (
    st.hostFirst ||
    (st.projectStatus === 1 && st.pending) ||
    st.sync?.outcome === 'error' ||
    fieldProblems(st) ||
    (st.projectStatus === 0 && !st.canPublish && st.publishBlocked !== null)
  );
}

export default function StatusDetails(props: StatusDetailsProps) {
  const st = props.status;
  const chip = statusChip(st);
  const attention = st ? needsAttention(st) : false;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="focusable cursor-pointer rounded-full"
          data-nc="redcap-status"
          data-state-label={chip.label}
          aria-label={`REDCap: ${chip.label}${attention ? ', needs attention' : ''}. Show the details`}
        >
          <Badge
            tone={chip.tone}
            size="md"
            className="gap-1.5 whitespace-nowrap"
          >
            {attention ? (
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
            ) : (
              <Database className="size-3.5 shrink-0" aria-hidden />
            )}
            {chip.label}
          </Badge>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        className="flex max-h-[75vh] w-[34rem] max-w-[calc(100vw-2rem)] flex-col gap-3 overflow-y-auto"
      >
        <PopoverTitle className="text-base font-bold">
          {`REDCap: ${chip.label}`}
        </PopoverTitle>
        <Details {...props} />
      </PopoverContent>
    </Popover>
  );
}
