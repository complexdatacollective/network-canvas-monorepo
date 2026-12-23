/*
 * REDCap's status in Architect's top bar: a chip with the project's status
 * (Development, Production, Draft Mode, waiting for review) that opens a
 * popover with the details, and the save state beside it. Replaces the
 * separate status bar that the module page used to draw above Architect.
 */
import {
  AlertTriangle,
  Check,
  CircleAlert,
  Cloud,
  CloudOff,
  Database,
  LoaderCircle,
} from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useState } from 'react';

import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { cx } from '~/utils/cva';

import { COLUMN_LABELS } from '../../../host/src/redcap/dictionaryMerge.ts';
import { parentHost } from '../host';
import type { Status, SyncInfo } from '../sync';
import { enterDraftMode, publish } from '../sync';
import { type Comparison, compare, downloadDictionary } from './compare';
import { useSyncState } from './useSyncState';

type Tone = 'success' | 'info' | 'warning' | 'destructive' | 'neutral';

function statusChip(s: Status | null): { label: string; tone: Tone } {
  if (!s) return { label: 'REDCap', tone: 'neutral' };
  if (s.projectStatus === 0) return { label: 'Development', tone: 'success' };
  if (s.projectStatus === 1 && s.draftMode === 1)
    return { label: 'Draft Mode', tone: 'warning' };
  if (s.projectStatus === 1 && s.draftMode === 2)
    return { label: 'Waiting for review', tone: 'warning' };
  if (s.projectStatus === 1) return { label: 'Production', tone: 'info' };
  return { label: 'Analysis/Cleanup', tone: 'neutral' };
}

const time = (at?: string | null) => (at ? at.slice(11, 16) : '');
const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

function goTo(key: keyof ReturnType<typeof parentHost>['ctx']['urls']) {
  window.parent.location.href = parentHost().ctx.urls[key];
}

function Link({
  to,
  children,
}: {
  to: keyof ReturnType<typeof parentHost>['ctx']['urls'];
  children: ReactNode;
}) {
  return (
    <a
      href={parentHost().ctx.urls[to]}
      target="_parent"
      className="text-link focusable font-semibold underline"
      onClick={(e) => {
        e.preventDefault();
        goTo(to);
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

/** The project's status in one or two sentences, and what to do next. */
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
        changed fields, Architect makes the change in Draft Mode, and it takes
        effect when REDCap approves it.
      </p>
    );
  if (s.projectStatus === 1 && s.draftMode === 1)
    return s.draftWrites ? (
      <p>
        The project is in production, and Draft Mode is on. Architect writes
        your changes into the draft. When you are ready, submit the draft for
        review on the <Link to="designer">Online Designer</Link> page.
      </p>
    ) : (
      <p>
        The project is in production, and Draft Mode is on. On this REDCap
        server, Architect is not allowed to write into drafts. Download the data
        dictionary below, upload it on{' '}
        <Link to="dictionaryUpload">REDCap&apos;s Data Dictionary page</Link>,
        and then submit the draft for review on the{' '}
        <Link to="designer">Online Designer</Link> page.
      </p>
    );
  if (s.projectStatus === 1 && s.draftMode === 2)
    return (
      <p>
        The drafted changes have been submitted and are waiting for an
        administrator to review them. REDCap does not allow further changes to
        the fields until the review is finished. Your changes are saved, and
        Architect writes them into a new draft afterwards.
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
  if (!sync) return <p>Architect has not changed REDCap&apos;s fields yet.</p>;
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
              <Link to="modifications">
                REDCap&apos;s summary of the drafted changes
              </Link>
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
            <Link to="setup">Project Setup</Link>, select the &quot;Other
            Functionality&quot; tab, and select &quot;Clear all record &amp;
            page caches&quot;. REDCap then counts the records again.
          </p>
        </div>
      )}
    </Section>
  );
}

function Interviews({ s }: { s: ReturnType<typeof useSyncState> }) {
  const st = s?.status;
  if (!st) return null;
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
      {s.publishNote && (
        <p className="text-destructive">Not published: {s.publishNote}</p>
      )}
      {st.projectStatus !== 0 && st.canPublish && !st.upToDate && (
        <div>
          <Button
            size="sm"
            color="success"
            disabled={s.publishing}
            onClick={() => void publish()}
          >
            {s.publishing ? 'Publishing…' : 'Publish'}
          </Button>
        </div>
      )}
    </Section>
  );
}

function Details() {
  const s = useSyncState();
  const st = s?.status ?? null;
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
        const c = await compare();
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
  }, [key]);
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
                onClick={() => void run(enterDraftMode)}
              >
                Enter Draft Mode and write the changes
              </Button>
            ) : (
              <p>
                On this REDCap server, Architect is not allowed to write into
                drafts. Enter Draft Mode on the{' '}
                <Link to="designer">Online Designer</Link> page, then download
                the data dictionary here and upload it on{' '}
                <Link to="dictionaryUpload">
                  REDCap&apos;s Data Dictionary page
                </Link>
                .
              </p>
            )}
          </div>
        )}
        {actionError && <p className="text-destructive">{actionError}</p>}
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
            it on the <Link to="designer">Online Designer</Link> page, or choose
            another instrument in the module&apos;s settings. (A REDCap that
            supports the @CREATE-RECORD-ON-OPEN action tag saves the record when
            the survey opens; this warning then goes away.)
          </p>
        </Section>
      )}
      <Section title="Last change to REDCap's fields">
        <LastChange s={st} />
      </Section>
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
            <Names names={st.repeatingMissing} />. Architect makes them
            repeating when they exist among the live fields.
          </p>
        )}
      </Section>
      {/* Once the draft is submitted, REDCap has decided. */}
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
                void run(() => downloadDictionary(parentHost().ctx.title))
              }
            >
              Download the data dictionary (CSV)
            </Button>
            <Link to="dictionaryUpload">
              Open REDCap&apos;s Data Dictionary page
            </Link>
          </div>
        </Section>
      )}
      <Interviews s={s} />
      <Section title="In REDCap">
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          <Link to="designer">Online Designer</Link>
          <Link to="codebook">Codebook</Link>
          <Link to="userRights">User Rights</Link>
          <Link to="home">Project home</Link>
        </p>
      </Section>
    </div>
  );
}

/** The save state, beside the status chip. */
/** "Uploading X: 8.0 of 12.0 MB…" as "66%". */
function uploadPercent(note: string) {
  const m = /([\d.]+) of ([\d.]+)/.exec(note);
  if (!m) return '';
  const done = Number(m[1]);
  const total = Number(m[2]);
  return total > 0 ? `${Math.min(99, Math.floor((done / total) * 100))}%` : '';
}

function SaveState() {
  const s = useSyncState();
  if (!s) return null;
  let icon = <Cloud className="size-4 shrink-0" aria-hidden />;
  let label = 'Saved';
  let title = s.status?.saved
    ? `Saved to REDCap at ${time(s.status.saved.at)} (revision ${s.revision})`
    : 'Saved to REDCap';
  if (s.conflict) {
    icon = <CloudOff className="size-4 shrink-0" aria-hidden />;
    label = 'Out of date';
    title =
      'The protocol was saved in another window. Reload the page to continue.';
  } else if (s.error) {
    icon = <CircleAlert className="size-4 shrink-0" aria-hidden />;
    label = 'Not saved';
    title = `Not saved: ${s.error}`;
  } else if (s.saving || s.queued) {
    icon = (
      <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden />
    );
    label = s.uploadNote ? 'Uploading…' : 'Saving…';
    title = s.uploadNote || 'Saving to REDCap';
  } else if (!s.status?.saved) {
    label = 'Not saved yet';
  }
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cx(
              'inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold',
              (s.error || s.conflict) && 'text-warning',
            )}
            role="status"
            aria-live="polite"
            data-nc="saved"
            data-label={label}
          />
        }
      >
        {icon}
        {/* A large upload takes a while: its progress stays in view, as a
            percentage (the tabs leave little room); the tooltip has the rest. */}
        {s.uploadNote ? (
          <span
            className="text-xs tabular-nums"
            data-nc="upload-note"
            data-note={s.uploadNote}
          >
            {uploadPercent(s.uploadNote)}
            <span className="sr-only">{s.uploadNote}</span>
          </span>
        ) : (
          <span className="sr-only">
            {s.error || s.conflict ? title : label}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent>{title}</TooltipContent>
    </Tooltip>
  );
}

/** Whether the project needs the researcher's attention. */
function needsAttention(st: Status) {
  return (
    st.hostFirst ||
    (st.projectStatus === 1 && st.pending) ||
    st.sync?.outcome === 'error' ||
    (st.projectStatus === 0 && !st.canPublish && st.publishBlocked !== null)
  );
}

export default function RedcapStatus() {
  const s = useSyncState();
  const st = s?.status ?? null;
  const chip = statusChip(st);
  const attention = st ? needsAttention(st) : false;
  return (
    <div className="flex shrink-0 items-center gap-2">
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
          <Details />
        </PopoverContent>
      </Popover>
      <SaveState />
    </div>
  );
}
